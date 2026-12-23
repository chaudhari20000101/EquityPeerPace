import type { WeeklyPricePoint } from '../../src/types/financial.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import {
  getRangeYears,
  parseRetryAfterMs,
  sleepMs,
  toCanonicalWeekFriday,
  type YahooWeeklyResult,
} from './priceNormalize.ts';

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
