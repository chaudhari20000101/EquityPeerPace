import { desc, eq, inArray, sql } from 'drizzle-orm';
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

export async function getAllStockSummaries(
  db: AppDatabase,
): Promise<Record<string, CompanyPeerData>> {
  const rows = await db
    .select({
      ticker: stocks.ticker,
      yahooSymbol: stocks.yahooSymbol,
      companyName: stocks.companyName,
      currency: stocks.currency,
      latestPrice: stocks.latestPrice,
      dayChangePct: stocks.dayChangePct,
      dataSource: stocks.dataSource,
      priceHistoryStatus: stocks.priceHistoryStatus,
      priceSource: stocks.priceSource,
      sourceNote: stocks.sourceNote,
      fundamentalsFetchedAt: stocks.fundamentalsFetchedAt,
      pricesFetchedAt: stocks.pricesFetchedAt,
      fetchedAt: stocks.fetchedAt,
      lastError: stocks.lastError,
      lastAttemptAt: stocks.lastAttemptAt,
      screenerSourceType: sql<string | null>`json_extract(${stocks.screenerJson}, '$.sourceType')`,
      screenerUrl: sql<string | null>`json_extract(${stocks.screenerJson}, '$.screenerUrl')`,
      basicIndustry: sql<string | null>`json_extract(${stocks.screenerJson}, '$.basicIndustry')`,
      marketCapCr: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.marketCapCr')`,
      screenerPrice: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.currentPrice')`,
      stockPE: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.stockPE')`,
      rocePct: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.rocePct')`,
      roePct: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.roePct')`,
      latestQuarter: sql<string | null>`json_extract(${stocks.screenerJson}, '$.quarters.columns[#-1]')`,
    })
    .from(stocks)
    .orderBy(desc(stocks.fetchedAt));

  const toFiniteOrNull = (val: unknown): number | null => {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  };

  const emptyTable = { columns: [] as string[], rows: [] };
  const map: Record<string, CompanyPeerData> = {};

  for (const row of rows) {
    const latestQuarter =
      typeof row.latestQuarter === 'string' && row.latestQuarter.trim()
        ? row.latestQuarter.trim()
        : null;
    const basicIndustry =
      typeof row.basicIndustry === 'string' && row.basicIndustry.trim()
        ? row.basicIndustry.trim()
        : undefined;
    const sourceType = row.screenerSourceType === 'standalone' ? 'standalone' : 'consolidated';
    const screenerUrl =
      typeof row.screenerUrl === 'string' && row.screenerUrl.trim()
        ? row.screenerUrl.trim()
        : `https://www.screener.in/company/${encodeURIComponent(row.ticker)}/${sourceType}/`;

    map[row.ticker] = {
      ticker: row.ticker,
      yahooSymbol: row.yahooSymbol,
      companyName: row.companyName,
      latestPrice: row.latestPrice ?? null,
      dayChangePct: row.dayChangePct ?? null,
      currency: row.currency || 'INR',
      weeklyPrices: [],
      screener: {
        ticker: row.ticker,
        companyName: row.companyName,
        sourceType,
        screenerUrl,
        ...(basicIndustry ? { basicIndustry } : {}),
        topRatios: {
          marketCapCr: toFiniteOrNull(row.marketCapCr),
          currentPrice: toFiniteOrNull(row.screenerPrice) ?? row.latestPrice ?? null,
          high52W: null,
          low52W: null,
          stockPE: toFiniteOrNull(row.stockPE),
          bookValue: null,
          dividendYieldPct: null,
          rocePct: toFiniteOrNull(row.rocePct),
          roePct: toFiniteOrNull(row.roePct),
          faceValue: null,
        },
        quarters: {
          columns: latestQuarter ? [latestQuarter] : [],
          rows: [],
        },
        profitLoss: emptyTable,
        balanceSheet: emptyTable,
        cashFlow: emptyTable,
        ratios: emptyTable,
        shareholdingQuarterly: emptyTable,
      },
      fetchedAt: row.fetchedAt,
      fundamentalsFetchedAt: row.fundamentalsFetchedAt ?? row.fetchedAt,
      pricesFetchedAt: row.pricesFetchedAt ?? null,
      lastFetchError: row.lastError ?? null,
      lastFetchAttemptAt: row.lastAttemptAt ?? null,
      dataSource: row.dataSource === 'screener_html' ? 'screener_html' : 'live',
      priceHistoryStatus: row.priceHistoryStatus === 'unavailable' ? 'unavailable' : 'live',
      priceSource: (row.priceSource as PriceDataSource) || 'yahoo',
      ...(row.sourceNote ? { sourceNote: row.sourceNote } : {}),
      isSummaryOnly: true,
    };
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

