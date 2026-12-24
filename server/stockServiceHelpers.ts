import type {
  CompanyPeerData,
  PriceDataSource,
  ScreenerData,
} from '../src/types/financial.ts';
import type { YahooWeeklyResult } from './yahoo/priceNormalize.ts';

export const REFETCH_COOLDOWN_MS = 12_000; // Deduplicates accidental double-clicks / bursts

export function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isWithinCooldown(
  isoTimestamp: string | null | undefined,
  nowMs: number,
  cooldownMs = REFETCH_COOLDOWN_MS,
): boolean {
  if (!isoTimestamp) return false;
  const parsed = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsed)) return false;
  return nowMs - parsed < cooldownMs;
}

export function formatPriceSourceLabel(
  priceSource: Exclude<PriceDataSource, 'unavailable'>,
): string {
  if (priceSource === 'moneycontrol') return 'Moneycontrol backup';
  if (priceSource === 'groww') return 'Groww backup';
  return 'Yahoo Finance';
}

export function buildStoredPeerPayload(
  cleanTicker: string,
  screener: ScreenerData,
  prices: YahooWeeklyResult,
  existing: CompanyPeerData | null,
  nowIso: string,
): CompanyPeerData {
  const companyName = screener.companyName || prices.companyName || cleanTicker;
  const latestPrice = prices.latestPrice ?? screener.topRatios.currentPrice;
  const priceSourceLabel = formatPriceSourceLabel(prices.priceSource);
  const hasPrices = prices.weeklyPrices.length > 0;

  return {
    ticker: cleanTicker,
    yahooSymbol: prices.yahooSymbol,
    companyName,
    latestPrice,
    dayChangePct: prices.dayChangePct,
    currency: prices.currency,
    weeklyPrices: prices.weeklyPrices,
    screener,
    fetchedAt: nowIso,
    fundamentalsFetchedAt: nowIso,
    pricesFetchedAt: hasPrices ? nowIso : existing?.pricesFetchedAt ?? null,
    dataSource: 'live',
    priceHistoryStatus: hasPrices ? 'live' : 'unavailable',
    priceSource: hasPrices ? prices.priceSource : 'unavailable',
    ...(prices.priceSource !== 'yahoo'
      ? { sourceNote: `Live Screener fundamentals · Weekly prices via ${priceSourceLabel}` }
      : {}),
  };
}

export function buildPreservedPricePeerPayload(
  cleanTicker: string,
  screener: ScreenerData,
  existing: CompanyPeerData | null,
  nowIso: string,
): { payload: CompanyPeerData; warning: string } {
  const preservedPrices = existing?.weeklyPrices ?? [];
  const hasPreserved = preservedPrices.length > 0;
  const preservedPriceSource = hasPreserved ? existing?.priceSource ?? 'yahoo' : 'unavailable';
  const warning = `${cleanTicker}: Screener fundamentals updated, but live price feeds (Yahoo, Moneycontrol, Groww) were unavailable.${
    hasPreserved ? ' Previous cached weekly prices were preserved.' : ''
  }`;

  return {
    warning,
    payload: {
      ticker: cleanTicker,
      yahooSymbol: existing?.yahooSymbol || `${cleanTicker}.NS`,
      companyName: screener.companyName || existing?.companyName || cleanTicker,
      latestPrice: hasPreserved
        ? existing?.latestPrice ?? screener.topRatios.currentPrice
        : screener.topRatios.currentPrice,
      dayChangePct: existing?.dayChangePct ?? null,
      currency: existing?.currency || 'INR',
      weeklyPrices: preservedPrices,
      screener,
      fetchedAt: nowIso,
      fundamentalsFetchedAt: nowIso,
      pricesFetchedAt: existing?.pricesFetchedAt ?? null,
      dataSource: 'live',
      priceHistoryStatus: hasPreserved ? 'live' : 'unavailable',
      priceSource: preservedPriceSource,
      sourceNote: warning,
    },
  };
}
