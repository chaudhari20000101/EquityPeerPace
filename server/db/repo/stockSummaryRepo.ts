import { desc, sql } from 'drizzle-orm';
import type { CompanyPeerData, PriceDataSource } from '../../../src/types/financial.ts';
import type { AppDatabase } from '../index.ts';
import { stocks } from '../schema.ts';

function toFiniteOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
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
      dividendYieldPct: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.dividendYieldPct')`,
      latestQuarter: sql<string | null>`json_extract(${stocks.screenerJson}, '$.quarters.columns[#-1]')`,
    })
    .from(stocks)
    .orderBy(desc(stocks.fetchedAt));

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
          dividendYieldPct: toFiniteOrNull(row.dividendYieldPct),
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
