import type { WeeklyPricePoint } from '../src/types/financial.ts';
import { sanitizeTicker } from './screenerParser.ts';
import {
  fetchGrowwWeeklyPrices,
  fetchMoneycontrolWeeklyPrices,
} from './yahoo/fallbackFeeds.ts';
import {
  parsePriceHistoryCsv,
  parseRetryAfterMs,
  sleepMs,
  toCanonicalWeekFriday,
  type ParsedPriceCsvResult,
  type YahooWeeklyResult,
} from './yahoo/priceNormalize.ts';

export {
  fetchGrowwWeeklyPrices,
  fetchMoneycontrolWeeklyPrices,
  parsePriceHistoryCsv,
  toCanonicalWeekFriday,
  type ParsedPriceCsvResult,
  type YahooWeeklyResult,
};

const YAHOO_MAX_RETRIES = 2;
const YAHOO_FALLBACK_PAUSE_MS = 350;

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
