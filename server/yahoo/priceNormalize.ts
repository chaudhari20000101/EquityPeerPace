import type { PriceDataSource, WeeklyPricePoint } from '../../src/types/financial.ts';
import { parsePriceHistoryCsvWithNormalizer } from './priceCsvParser.ts';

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

export interface ParsedPriceCsvResult {
  weeklyPrices: WeeklyPricePoint[];
  latestPrice: number;
  rawRowCount: number;
  dateRangeLabel: string;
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

export function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseRetryAfterMs(headerVal: string | null, fallbackMs: number): number {
  if (!headerVal) return fallbackMs;
  const asSeconds = Number.parseFloat(headerVal.trim());
  if (Number.isFinite(asSeconds) && asSeconds > 0) {
    return Math.min(8000, Math.max(1000, Math.round(asSeconds * 1000)));
  }
  return fallbackMs;
}

export function getRangeYears(range: '1y' | '3y' | '5y' | '10y'): number {
  if (range === '1y') return 1;
  if (range === '3y') return 3;
  if (range === '10y') return 10;
  return 5;
}

/**
 * Parses a user-uploaded historical price CSV file (Yahoo Finance, NSE India,
 * TradingView, Investing.com, or generic Date,Close CSV) and resamples daily/weekly
 * closes onto EquityPeerPace's canonical IST week-Friday grid.
 */
export function parsePriceHistoryCsv(
  csvText: string,
  fileName = 'prices.csv',
): ParsedPriceCsvResult {
  return parsePriceHistoryCsvWithNormalizer(csvText, fileName, toCanonicalWeekFriday);
}
