import { desc, eq, inArray } from 'drizzle-orm';
import type {
  CompanyPeerData,
  PriceDataSource,
  ScreenerData,
  WeeklyPricePoint,
} from '../../../src/types/financial.ts';
import type { AppDatabase } from '../index.ts';
import { stocks } from '../schema.ts';
import { rowToCompanyPeerData } from './rowMappers.ts';

export {
  getMarketDirectory,
  saveMarketDirectory,
  getMarketIndustry,
  saveMarketIndustry,
} from './marketCacheRepo.ts';
export { getAllStockSummaries } from './stockSummaryRepo.ts';

export async function getStock(db: AppDatabase, ticker: string): Promise<CompanyPeerData | null> {
  const rows = await db
    .select()
    .from(stocks)
    .where(eq(stocks.ticker, ticker.toUpperCase()))
    .limit(1);
  return rows[0] ? rowToCompanyPeerData(rows[0]) : null;
}

export async function getStocksByTickers(
  db: AppDatabase,
  tickers: string[],
): Promise<Record<string, CompanyPeerData>> {
  const normalized = Array.from(
    new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean)),
  );
  if (normalized.length === 0) return {};

  const map: Record<string, CompanyPeerData> = {};
  const CHUNK_SIZE = 100;
  for (let i = 0; i < normalized.length; i += CHUNK_SIZE) {
    const chunk = normalized.slice(i, i + CHUNK_SIZE);
    const rows = await db.select().from(stocks).where(inArray(stocks.ticker, chunk));
    for (const row of rows) {
      map[row.ticker] = rowToCompanyPeerData(row);
    }
  }
  return map;
}

export async function getAllStocks(db: AppDatabase): Promise<Record<string, CompanyPeerData>> {
  const rows = await db.select().from(stocks).orderBy(desc(stocks.fetchedAt));
  const map: Record<string, CompanyPeerData> = {};
  for (const row of rows) {
    map[row.ticker] = rowToCompanyPeerData(row);
  }
  return map;
}

export async function upsertStock(
  db: AppDatabase,
  peer: CompanyPeerData,
): Promise<CompanyPeerData> {
  const ticker = peer.ticker.toUpperCase();
  const nowIso = peer.fetchedAt || new Date().toISOString();
  const fundamentalsFetchedAt = peer.fundamentalsFetchedAt ?? nowIso;
  const pricesFetchedAt =
    peer.pricesFetchedAt !== undefined
      ? peer.pricesFetchedAt
      : peer.weeklyPrices.length > 0
        ? nowIso
        : null;

  const record = {
    ticker,
    yahooSymbol: peer.yahooSymbol || `${ticker}.NS`,
    companyName: peer.companyName || ticker,
    currency: peer.currency || 'INR',
    latestPrice: peer.latestPrice ?? null,
    dayChangePct: peer.dayChangePct ?? null,
    screenerJson: JSON.stringify(peer.screener),
    weeklyPricesJson: JSON.stringify(peer.weeklyPrices ?? []),
    dataSource: peer.dataSource === 'screener_html' ? 'screener_html' : 'live',
    priceHistoryStatus:
      peer.priceHistoryStatus === 'unavailable' || (peer.weeklyPrices?.length ?? 0) === 0
        ? 'unavailable'
        : 'live',
    priceSource: peer.priceSource || (peer.weeklyPrices.length > 0 ? 'yahoo' : 'unavailable'),
    sourceNote: peer.sourceNote ?? null,
    fundamentalsFetchedAt,
    pricesFetchedAt,
    fetchedAt: nowIso,
    lastError: null,
    lastAttemptAt: nowIso,
  };

  await db
    .insert(stocks)
    .values(record)
    .onConflictDoUpdate({
      target: stocks.ticker,
      set: {
        yahooSymbol: record.yahooSymbol,
        companyName: record.companyName,
        currency: record.currency,
        latestPrice: record.latestPrice,
        dayChangePct: record.dayChangePct,
        screenerJson: record.screenerJson,
        weeklyPricesJson: record.weeklyPricesJson,
        dataSource: record.dataSource,
        priceHistoryStatus: record.priceHistoryStatus,
        priceSource: record.priceSource,
        sourceNote: record.sourceNote,
        fundamentalsFetchedAt: record.fundamentalsFetchedAt,
        pricesFetchedAt: record.pricesFetchedAt,
        fetchedAt: record.fetchedAt,
        lastError: null,
        lastAttemptAt: record.lastAttemptAt,
      },
    });

  return {
    ...peer,
    ticker,
    fetchedAt: nowIso,
    fundamentalsFetchedAt,
    pricesFetchedAt,
    lastFetchError: null,
    lastFetchAttemptAt: nowIso,
  };
}

export async function updateStockFundamentals(
  db: AppDatabase,
  ticker: string,
  screener: ScreenerData,
  options?: {
    dataSource?: 'live' | 'screener_html';
    sourceNote?: string;
    fetchedAt?: string;
  },
): Promise<CompanyPeerData> {
  const cleanTicker = ticker.toUpperCase();
  const nowIso = options?.fetchedAt || new Date().toISOString();
  const existing = await getStock(db, cleanTicker);

  const nextPeer: CompanyPeerData = {
    ticker: cleanTicker,
    yahooSymbol: existing?.yahooSymbol || `${cleanTicker}.NS`,
    companyName: screener.companyName || existing?.companyName || cleanTicker,
    latestPrice:
      existing && existing.weeklyPrices.length > 0
        ? existing.latestPrice
        : screener.topRatios.currentPrice,
    dayChangePct: existing?.dayChangePct ?? null,
    currency: existing?.currency || 'INR',
    weeklyPrices: existing?.weeklyPrices ?? [],
    screener,
    fetchedAt: nowIso,
    fundamentalsFetchedAt: nowIso,
    pricesFetchedAt: existing?.pricesFetchedAt ?? null,
    dataSource: options?.dataSource ?? 'live',
    priceHistoryStatus:
      existing && existing.weeklyPrices.length > 0 ? 'live' : 'unavailable',
    priceSource:
      existing && existing.weeklyPrices.length > 0
        ? existing.priceSource || 'yahoo'
        : 'unavailable',
    ...(options?.sourceNote
      ? { sourceNote: options.sourceNote }
      : existing?.sourceNote
        ? { sourceNote: existing.sourceNote }
        : {}),
  };

  return upsertStock(db, nextPeer);
}

export async function updateStockPrices(
  db: AppDatabase,
  ticker: string,
  prices: {
    yahooSymbol: string;
    latestPrice: number | null;
    dayChangePct: number | null;
    currency: string;
    weeklyPrices: WeeklyPricePoint[];
    priceSource: PriceDataSource;
    sourceNote?: string;
    fetchedAt?: string;
  },
): Promise<CompanyPeerData | null> {
  const cleanTicker = ticker.toUpperCase();
  const existing = await getStock(db, cleanTicker);
  if (!existing) return null;

  const nowIso = prices.fetchedAt || new Date().toISOString();
  const nextPeer: CompanyPeerData = {
    ...existing,
    yahooSymbol: prices.yahooSymbol || existing.yahooSymbol,
    latestPrice: prices.latestPrice ?? existing.latestPrice,
    dayChangePct: prices.dayChangePct,
    currency: prices.currency || existing.currency,
    weeklyPrices: prices.weeklyPrices,
    priceHistoryStatus: prices.weeklyPrices.length > 0 ? 'live' : 'unavailable',
    priceSource: prices.weeklyPrices.length > 0 ? prices.priceSource : 'unavailable',
    fetchedAt: nowIso,
    fundamentalsFetchedAt: existing.fundamentalsFetchedAt ?? existing.fetchedAt,
    pricesFetchedAt: nowIso,
    ...(prices.sourceNote ? { sourceNote: prices.sourceNote } : {}),
  };

  return upsertStock(db, nextPeer);
}

export async function recordStockFetchError(
  db: AppDatabase,
  ticker: string,
  errorMessage: string,
): Promise<void> {
  const cleanTicker = ticker.toUpperCase();
  const nowIso = new Date().toISOString();
  await db
    .update(stocks)
    .set({
      lastError: errorMessage.slice(0, 500),
      lastAttemptAt: nowIso,
    })
    .where(eq(stocks.ticker, cleanTicker));
}

