import type { PriceDataSource, WeeklyPricePoint } from '../src/types/financial.ts';
import { sanitizeTicker } from './screenerParser.ts';

export interface YahooWeeklyResult {
  yahooSymbol: string;
  companyName: string | null;
  latestPrice: number | null;
  dayChangePct: number | null;
  currency: string;
  weeklyPrices: WeeklyPricePoint[];
  priceSource: Exclude<PriceDataSource, 'unavailable'>;
  fallbackNote?: string;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function formatUtcDateKey(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Normalizes a Yahoo Finance NSE/BSE weekly timestamp into its IST (+05:30) trading week Friday
 * (since Yahoo emits Indian weekly bars at Monday 00:00 IST = Sunday 18:30 UTC).
 * For an in-progress current week whose Friday is still in the future, caps the date to
 * `maxDateMs` (latest trading date in IST, never after today) so future dates never appear.
 */
export function toCanonicalWeekFriday(
  unixSeconds: number,
  maxAllowedUnixSeconds?: number,
): { date: string; timestamp: number } {
  const istShifted = new Date(unixSeconds * 1000 + IST_OFFSET_MS);
  const istDay = istShifted.getUTCDay(); // 0=Sun, 1=Mon, ..., 5=Fri, 6=Sat
  const diffToFriday = istDay === 0 ? -2 : istDay === 6 ? -1 : 5 - istDay;

  let canonicalMs = Date.UTC(
    istShifted.getUTCFullYear(),
    istShifted.getUTCMonth(),
    istShifted.getUTCDate() + diffToFriday,
  );

  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const todayIstMidnightMs = Date.UTC(
    nowIst.getUTCFullYear(),
    nowIst.getUTCMonth(),
    nowIst.getUTCDate(),
  );

  let capMidnightMs = todayIstMidnightMs;
  if (typeof maxAllowedUnixSeconds === 'number' && Number.isFinite(maxAllowedUnixSeconds)) {
    const capIst = new Date(maxAllowedUnixSeconds * 1000 + IST_OFFSET_MS);
    const marketMidnightMs = Date.UTC(
      capIst.getUTCFullYear(),
      capIst.getUTCMonth(),
      capIst.getUTCDate(),
    );
    capMidnightMs = Math.min(todayIstMidnightMs, marketMidnightMs);
  }

  if (canonicalMs > capMidnightMs) {
    canonicalMs = capMidnightMs;
  }

  return {
    date: formatUtcDateKey(canonicalMs),
    timestamp: canonicalMs,
  };
}

const YAHOO_MAX_RETRIES = 2;
const YAHOO_FALLBACK_PAUSE_MS = 350;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerVal: string | null, fallbackMs: number): number {
  if (!headerVal) return fallbackMs;
  const asSeconds = Number.parseFloat(headerVal.trim());
  if (Number.isFinite(asSeconds) && asSeconds > 0) {
    return Math.min(8000, Math.max(1000, Math.round(asSeconds * 1000)));
  }
  return fallbackMs;
}

/**
 * Fetches live split-adjusted weekly closing prices from Yahoo Finance with polite
 * 429/503 exponential backoff. Tries NSE (.NS) first, falling back to BSE (.BO).
 */
export async function fetchYahooWeeklyPrices(
  rawTicker: string,
  range: '1y' | '3y' | '5y' | '10y' = '5y',
): Promise<YahooWeeklyResult> {
  const ticker = sanitizeTicker(rawTicker);
  if (!ticker) {
    throw new Error(`Invalid ticker symbol: "${rawTicker}"`);
  }

  const allowedRanges = new Set(['1y', '3y', '5y', '10y']);
  const safeRange = allowedRanges.has(range) ? range : '5y';

  const suffixes = ['.NS', '.BO'];
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let lastError: Error | null = null;

  for (let sIdx = 0; sIdx < suffixes.length; sIdx++) {
    const suffix = suffixes[sIdx];
    const symbol = `${ticker}${suffix}`;
    if (sIdx > 0) {
      await sleepMs(YAHOO_FALLBACK_PAUSE_MS);
    }

    for (let hIdx = 0; hIdx < hosts.length; hIdx++) {
      const host = hosts[hIdx];
      if (hIdx > 0) {
        await sleepMs(250);
      }

      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
        symbol,
      )}?range=${safeRange}&interval=1wk&events=splits`;

      for (let retry = 0; retry <= YAHOO_MAX_RETRIES; retry++) {
        try {
          const res = await fetch(url, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
              Accept: 'application/json',
            },
            signal: AbortSignal.timeout(10000),
          });

          if (res.status === 429 || res.status === 503) {
            if (retry < YAHOO_MAX_RETRIES) {
              const baseBackoff = 1500 * Math.pow(2, retry) + Math.floor(Math.random() * 350);
              const waitMs = parseRetryAfterMs(res.headers.get('retry-after'), baseBackoff);
              await sleepMs(waitMs);
              continue;
            }
            lastError = new Error(`Yahoo Finance rate-limited (HTTP ${res.status}) for ${symbol}`);
            break;
          }

          if (!res.ok) {
            lastError = new Error(`Yahoo Finance HTTP ${res.status} for ${symbol}`);
            break;
          }

          const payload = (await res.json()) as {
            chart?: {
              result?: Array<{
                meta?: {
                  symbol?: string;
                  longName?: string;
                  shortName?: string;
                  currency?: string;
                  regularMarketTime?: number;
                  regularMarketPrice?: number;
                  regularMarketChangePercent?: number;
                  chartPreviousClose?: number;
                };
                timestamp?: number[];
                indicators?: {
                  quote?: Array<{
                    close?: Array<number | null>;
                  }>;
                };
              }>;
              error?: { description?: string };
            };
          };

          const result = payload?.chart?.result?.[0];
          if (!result || !result.timestamp?.length) {
            lastError = new Error(
              payload?.chart?.error?.description || `No price history returned for ${symbol}`,
            );
            break;
          }

          const meta = result.meta ?? {};
          const timestamps = result.timestamp;
          // Yahoo Finance quote.close is split-adjusted (without dividend adjustments)
          const closes = result.indicators?.quote?.[0]?.close ?? [];
          const dedupedByWeek = new Map<string, WeeklyPricePoint>();

          for (let i = 0; i < timestamps.length; i++) {
            const ts = timestamps[i];
            const closeVal = closes[i];
            if (
              typeof ts !== 'number' ||
              typeof closeVal !== 'number' ||
              !Number.isFinite(closeVal) ||
              closeVal <= 0
            ) {
              continue;
            }
            const canonical = toCanonicalWeekFriday(ts, meta.regularMarketTime);
            // Keep latest price within the same canonical week (merges current partial week open + close)
            dedupedByWeek.set(canonical.date, {
              date: canonical.date,
              timestamp: canonical.timestamp,
              close: Math.round(closeVal * 100) / 100,
            });
          }

          const weeklyPrices = Array.from(dedupedByWeek.values()).sort(
            (a, b) => a.timestamp - b.timestamp,
          );

          if (weeklyPrices.length === 0) {
            lastError = new Error(`Empty split-adjusted price series for ${symbol}`);
            break;
          }

          const latestPrice =
            typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
              ? Math.round(meta.regularMarketPrice * 100) / 100
              : weeklyPrices[weeklyPrices.length - 1].close;

          const dayChangePct =
            typeof meta.regularMarketChangePercent === 'number' &&
            Number.isFinite(meta.regularMarketChangePercent)
              ? Math.round(meta.regularMarketChangePercent * 100) / 100
              : null;

          return {
            yahooSymbol: meta.symbol || symbol,
            companyName: meta.longName || meta.shortName || null,
            latestPrice,
            dayChangePct,
            currency: meta.currency || 'INR',
            weeklyPrices,
            priceSource: 'yahoo',
          };
        } catch (err) {
          if (retry < YAHOO_MAX_RETRIES) {
            await sleepMs(1200 * (retry + 1));
            continue;
          }
          lastError = err instanceof Error ? err : new Error(String(err));
          break;
        }
      }
    }
  }

  throw lastError ?? new Error(`Failed to fetch Yahoo Finance weekly prices for ${ticker}`);
}

function getRangeYears(range: '1y' | '3y' | '5y' | '10y'): number {
  if (range === '1y') return 1;
  if (range === '3y') return 3;
  if (range === '10y') return 10;
  return 5;
}

/**
 * Backup Provider 1: Moneycontrol Indian Market TechCharts (TradingView UDF 1W candles).
 * Provides split-adjusted weekly INR closes for NSE stocks with zero API keys and no Screener.in calls.
 */
export async function fetchMoneycontrolWeeklyPrices(
  rawTicker: string,
  range: '1y' | '3y' | '5y' | '10y' = '5y',
): Promise<YahooWeeklyResult> {
  const ticker = sanitizeTicker(rawTicker);
  if (!ticker) {
    throw new Error(`Invalid ticker symbol: "${rawTicker}"`);
  }

  const years = getRangeYears(range);
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - Math.ceil(years * 365.25 * 86400);
  const countback = Math.ceil(years * 53) + 4;
  const url = `https://priceapi.moneycontrol.com/techCharts/indianMarket/stock/history?symbol=${encodeURIComponent(
    ticker,
  )}&resolution=1W&from=${fromSec}&to=${nowSec}&countback=${countback}&currencyCode=INR`;

  let lastError: Error | null = null;

  for (let retry = 0; retry <= 1; retry++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(9000),
      });

      if (res.status === 429 || res.status === 503) {
        if (retry < 1) {
          await sleepMs(parseRetryAfterMs(res.headers.get('retry-after'), 1600));
          continue;
        }
        lastError = new Error(`Moneycontrol rate-limited (HTTP ${res.status}) for ${ticker}`);
        break;
      }

      if (!res.ok) {
        lastError = new Error(`Moneycontrol HTTP ${res.status} for ${ticker}`);
        break;
      }

      const payload = (await res.json()) as {
        s?: string;
        t?: number[];
        c?: number[];
      };

      if (payload?.s !== 'ok' || !Array.isArray(payload.t) || !Array.isArray(payload.c)) {
        lastError = new Error(`Moneycontrol returned no weekly data for ${ticker}`);
        break;
      }

      const minAllowedMs = (fromSec - 10 * 86400) * 1000;
      const dedupedByWeek = new Map<string, WeeklyPricePoint>();

      for (let i = 0; i < payload.t.length; i++) {
        const ts = payload.t[i];
        const closeVal = payload.c[i];
        if (
          typeof ts !== 'number' ||
          typeof closeVal !== 'number' ||
          !Number.isFinite(closeVal) ||
          closeVal <= 0
        ) {
          continue;
        }
        const canonical = toCanonicalWeekFriday(ts, nowSec);
        if (canonical.timestamp < minAllowedMs) continue;
        dedupedByWeek.set(canonical.date, {
          date: canonical.date,
          timestamp: canonical.timestamp,
          close: Math.round(closeVal * 100) / 100,
        });
      }

      const weeklyPrices = Array.from(dedupedByWeek.values()).sort(
        (a, b) => a.timestamp - b.timestamp,
      );

      if (weeklyPrices.length === 0) {
        lastError = new Error(`Empty Moneycontrol weekly series for ${ticker}`);
        break;
      }

      const latestPrice = weeklyPrices[weeklyPrices.length - 1].close;

      return {
        yahooSymbol: `${ticker}.NS`,
        companyName: null,
        latestPrice,
        dayChangePct: null,
        currency: 'INR',
        weeklyPrices,
        priceSource: 'moneycontrol',
      };
    } catch (err) {
      if (retry < 1) {
        await sleepMs(1000);
        continue;
      }
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError ?? new Error(`Failed to fetch Moneycontrol weekly prices for ${ticker}`);
}

/**
 * Backup Provider 2: Groww Charting Service (NSE -> BSE delayed weekly candles).
 * Independent Indian market price feed requiring no API keys and zero Screener.in calls.
 */
export async function fetchGrowwWeeklyPrices(
  rawTicker: string,
  range: '1y' | '3y' | '5y' | '10y' = '5y',
): Promise<YahooWeeklyResult> {
  const ticker = sanitizeTicker(rawTicker);
  if (!ticker) {
    throw new Error(`Invalid ticker symbol: "${rawTicker}"`);
  }

  const growwRange = range === '10y' ? 'all' : range;
  const years = getRangeYears(range);
  const nowSec = Math.floor(Date.now() / 1000);
  const minAllowedMs = (nowSec - Math.ceil(years * 365.25 * 86400) - 10 * 86400) * 1000;
  const exchanges: Array<'NSE' | 'BSE'> = ['NSE', 'BSE'];
  let lastError: Error | null = null;

  for (let exIdx = 0; exIdx < exchanges.length; exIdx++) {
    const exchange = exchanges[exIdx];
    if (exIdx > 0) await sleepMs(300);

    const url = `https://groww.in/v1/api/charting_service/v2/chart/delayed/exchange/${exchange}/segment/CASH/${encodeURIComponent(
      ticker,
    )}/${growwRange}?intervalInDays=7&minimal=true`;

    for (let retry = 0; retry <= 1; retry++) {
      try {
        const res = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(9000),
        });

        if (res.status === 429 || res.status === 503) {
          if (retry < 1) {
            await sleepMs(parseRetryAfterMs(res.headers.get('retry-after'), 1600));
            continue;
          }
          lastError = new Error(`Groww rate-limited (HTTP ${res.status}) for ${ticker}`);
          break;
        }

        if (!res.ok) {
          lastError = new Error(`Groww ${exchange} HTTP ${res.status} for ${ticker}`);
          break;
        }

        const payload = (await res.json()) as {
          candles?: Array<[number, number]>;
        };

        if (!Array.isArray(payload?.candles) || payload.candles.length === 0) {
          lastError = new Error(`Groww ${exchange} returned no candles for ${ticker}`);
          break;
        }

        const dedupedByWeek = new Map<string, WeeklyPricePoint>();

        for (const candle of payload.candles) {
          if (!Array.isArray(candle) || candle.length < 2) continue;
          const ts = candle[0];
          const closeVal = candle[1];
          if (
            typeof ts !== 'number' ||
            typeof closeVal !== 'number' ||
            !Number.isFinite(closeVal) ||
            closeVal <= 0
          ) {
            continue;
          }
          const canonical = toCanonicalWeekFriday(ts, nowSec);
          if (canonical.timestamp < minAllowedMs) continue;
          dedupedByWeek.set(canonical.date, {
            date: canonical.date,
            timestamp: canonical.timestamp,
            close: Math.round(closeVal * 100) / 100,
          });
        }

        const weeklyPrices = Array.from(dedupedByWeek.values()).sort(
          (a, b) => a.timestamp - b.timestamp,
        );

        if (weeklyPrices.length === 0) {
          lastError = new Error(`Empty Groww weekly series for ${ticker}`);
          break;
        }

        return {
          yahooSymbol: `${ticker}.${exchange === 'NSE' ? 'NS' : 'BO'}`,
          companyName: null,
          latestPrice: weeklyPrices[weeklyPrices.length - 1].close,
          dayChangePct: null,
          currency: 'INR',
          weeklyPrices,
          priceSource: 'groww',
        };
      } catch (err) {
        if (retry < 1) {
          await sleepMs(1000);
          continue;
        }
        lastError = err instanceof Error ? err : new Error(String(err));
      }
    }
  }

  throw lastError ?? new Error(`Failed to fetch Groww weekly prices for ${ticker}`);
}

/**
 * Unified 3-provider weekly price resolver (zero Screener.in price requests):
 * 1. Yahoo Finance (.NS -> .BO)
 * 2. Moneycontrol Indian Market TechCharts (1W INR)
 * 3. Groww Charting Service (NSE -> BSE 1W)
 */
export async function fetchWeeklyPricesWithFallback(
  rawTicker: string,
  range: '1y' | '3y' | '5y' | '10y' = '5y',
): Promise<YahooWeeklyResult> {
  const errors: string[] = [];

  try {
    return await fetchYahooWeeklyPrices(rawTicker, range);
  } catch (err) {
    errors.push(`Yahoo: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    const mc = await fetchMoneycontrolWeeklyPrices(rawTicker, range);
    return {
      ...mc,
      fallbackNote: 'Yahoo Finance unavailable; weekly prices loaded from Moneycontrol backup.',
    };
  } catch (err) {
    errors.push(`Moneycontrol: ${err instanceof Error ? err.message : String(err)}`);
  }

  try {
    const groww = await fetchGrowwWeeklyPrices(rawTicker, range);
    return {
      ...groww,
      fallbackNote:
        'Yahoo Finance and Moneycontrol unavailable; weekly prices loaded from Groww backup.',
    };
  } catch (err) {
    errors.push(`Groww: ${err instanceof Error ? err.message : String(err)}`);
  }

  throw new Error(
    `All live price feeds failed (${errors.join(' | ')}). Upload a historical price CSV file instead.`,
  );
}

const MAX_PRICE_CSV_BYTES = 2 * 1024 * 1024; // 2 MB cap per uploaded price CSV

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function parseCsvDateToUnixSeconds(raw: string): number | null {
  const trimmed = raw.replace(/^["']|["']$/g, '').trim();
  if (!trimmed) return null;

  // Unix timestamp (seconds or milliseconds)
  if (/^\d{10,13}$/.test(trimmed)) {
    const n = Number.parseInt(trimmed, 10);
    if (Number.isFinite(n)) {
      return trimmed.length >= 13 ? Math.floor(n / 1000) : n;
    }
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number.parseInt(isoMatch[1], 10);
    const m = Number.parseInt(isoMatch[2], 10) - 1;
    const d = Number.parseInt(isoMatch[3], 10);
    if (y >= 1980 && y <= 2100 && m >= 0 && m <= 11 && d >= 1 && d <= 31) {
      // Noon IST (~06:30 UTC) avoids timezone boundary shifts
      return Math.floor(Date.UTC(y, m, d, 6, 30, 0) / 1000);
    }
  }

  // DD-MMM-YYYY or DD MMM YYYY or DD-MMM-YY (NSE India CSV format)
  const dmyText = trimmed.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})$/);
  if (dmyText) {
    const d = Number.parseInt(dmyText[1], 10);
    const m = MONTH_NAME_MAP[dmyText[2].toLowerCase()];
    let y = Number.parseInt(dmyText[3], 10);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    if (m !== undefined && y >= 1980 && y <= 2100 && d >= 1 && d <= 31) {
      return Math.floor(Date.UTC(y, m, d, 6, 30, 0) / 1000);
    }
  }

  // MMM DD, YYYY (Investing.com / US format)
  const mdyText = trimmed.match(/^([A-Za-z]{3,9})[\s-]+(\d{1,2}),?\s+(\d{4})$/);
  if (mdyText) {
    const m = MONTH_NAME_MAP[mdyText[1].toLowerCase()];
    const d = Number.parseInt(mdyText[2], 10);
    const y = Number.parseInt(mdyText[3], 10);
    if (m !== undefined && y >= 1980 && y <= 2100 && d >= 1 && d <= 31) {
      return Math.floor(Date.UTC(y, m, d, 6, 30, 0) / 1000);
    }
  }

  // Numeric DD/MM/YYYY or MM/DD/YYYY (default DD/MM/YYYY for Indian CSVs unless second part > 12)
  const slashMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (slashMatch) {
    const p1 = Number.parseInt(slashMatch[1], 10);
    const p2 = Number.parseInt(slashMatch[2], 10);
    const y = Number.parseInt(slashMatch[3], 10);
    if (y >= 1980 && y <= 2100) {
      let d = p1;
      let m = p2 - 1;
      if (p2 > 12 && p1 <= 12) {
        m = p1 - 1;
        d = p2;
      }
      if (m >= 0 && m <= 11 && d >= 1 && d <= 31) {
        return Math.floor(Date.UTC(y, m, d, 6, 30, 0) / 1000);
      }
    }
  }

  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) {
    return Math.floor(parsed / 1000);
  }
  return null;
}

function parseCsvPriceNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^["']|["']$/g, '')
    .replace(/₹|Rs\.?|INR|\s+/gi, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned.toLowerCase() === 'null' || cleaned.toLowerCase() === 'n/a') {
    return null;
  }
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

export interface ParsedPriceCsvResult {
  weeklyPrices: WeeklyPricePoint[];
  latestPrice: number;
  rawRowCount: number;
  dateRangeLabel: string;
}

/**
 * Parses a user-uploaded historical price CSV file (Yahoo Finance, NSE India,
 * TradingView, Investing.com, or generic Date,Close CSV) and resamples daily/weekly
 * closes onto PeerLens's canonical IST week-Friday grid.
 */
export function parsePriceHistoryCsv(
  csvText: string,
  fileName = 'prices.csv',
): ParsedPriceCsvResult {
  if (typeof csvText !== 'string' || !csvText.trim()) {
    throw new Error(`Uploaded file "${fileName}" is empty.`);
  }
  if (Buffer.byteLength(csvText, 'utf8') > MAX_PRICE_CSV_BYTES) {
    throw new Error(`Uploaded file "${fileName}" exceeds the 2 MB size limit.`);
  }

  const stripped = csvText.replace(/^\uFEFF/, '');
  const lines = stripped
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error(
      `"${fileName}" must contain at least a header (or 2+ rows) of Date and Close price values.`,
    );
  }

  const firstCells = splitCsvLine(lines[0]).map((c) => c.toLowerCase().replace(/\s+/g, ' ').trim());
  const firstLooksLikeData =
    parseCsvDateToUnixSeconds(firstCells[0]) !== null &&
    firstCells.length >= 2 &&
    parseCsvPriceNumber(firstCells[1]) !== null;

  let dateColIdx = 0;
  let priceColIdx = 1;
  let startRow = 0;

  if (!firstLooksLikeData) {
    startRow = 1;
    const foundDate = firstCells.findIndex((h) =>
      /^(date|time|timestamp|period|trade\s*date|series\s*date)$/.test(h) || h.includes('date'),
    );
    if (foundDate >= 0) dateColIdx = foundDate;

    // Prefer Adjusted Close, then exact Close / Close Price, then Price / LTP / Last
    const adjCloseIdx = firstCells.findIndex(
      (h) => h === 'adj close' || h === 'adj_close' || h === 'adjusted close' || h === 'adj. close',
    );
    const exactCloseIdx = firstCells.findIndex(
      (h) => h === 'close' || h === 'close price' || h === 'closing price',
    );
    const altCloseIdx = firstCells.findIndex(
      (h) => h === 'price' || h === 'ltp' || h === 'last',
    );

    if (adjCloseIdx >= 0) {
      priceColIdx = adjCloseIdx;
    } else if (exactCloseIdx >= 0) {
      priceColIdx = exactCloseIdx;
    } else if (altCloseIdx >= 0) {
      priceColIdx = altCloseIdx;
    } else {
      const fuzzyPrice = firstCells.findIndex(
        (h, idx) => idx !== dateColIdx && (h.includes('close') || h.includes('price')),
      );
      priceColIdx = fuzzyPrice >= 0 ? fuzzyPrice : dateColIdx === 0 ? 1 : 0;
    }
  }

  const rawPoints: Array<{ unixSec: number; close: number }> = [];

  for (let i = startRow; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    if (cells.length <= Math.max(dateColIdx, priceColIdx)) continue;
    const unixSec = parseCsvDateToUnixSeconds(cells[dateColIdx]);
    const close = parseCsvPriceNumber(cells[priceColIdx]);
    if (unixSec !== null && close !== null) {
      rawPoints.push({ unixSec, close });
    }
  }

  if (rawPoints.length < 2) {
    throw new Error(
      `Could not parse at least 2 valid Date and Close price rows from "${fileName}". Expected columns like Date, Close (or Adj Close).`,
    );
  }

  // Sort chronologically first so daily-to-weekly resampling always keeps each trading week's final close
  rawPoints.sort((a, b) => a.unixSec - b.unixSec);
  const latestUnixSec = rawPoints[rawPoints.length - 1].unixSec;
  const dedupedByWeek = new Map<string, WeeklyPricePoint>();

  for (const pt of rawPoints) {
    const canonical = toCanonicalWeekFriday(pt.unixSec, latestUnixSec);
    dedupedByWeek.set(canonical.date, {
      date: canonical.date,
      timestamp: canonical.timestamp,
      close: pt.close,
    });
  }

  const weeklyPrices = Array.from(dedupedByWeek.values()).sort(
    (a, b) => a.timestamp - b.timestamp,
  );

  if (weeklyPrices.length < 2) {
    throw new Error(
      `"${fileName}" only spans a single week after normalization. Provide at least 2 weeks of price history.`,
    );
  }

  const firstDate = weeklyPrices[0].date;
  const lastDate = weeklyPrices[weeklyPrices.length - 1].date;

  return {
    weeklyPrices,
    latestPrice: weeklyPrices[weeklyPrices.length - 1].close,
    rawRowCount: rawPoints.length,
    dateRangeLabel: `${firstDate} to ${lastDate}`,
  };
}
