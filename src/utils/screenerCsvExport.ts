import type { FundamentalScreenerRow } from './fundamentalScreener.ts';
import type { GuidanceScreenerRow } from './guidanceScreener.ts';
import type { PeerListWithStats } from './peerListCatalog.ts';
import { escapeCsvCell } from './peerMatrixCsvExport.ts';

function formatCsvDocument(headers: readonly string[], rows: Array<Array<string | number | null | undefined>>): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const bodyLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

export function generateGuidanceScreenerCsv(rows: readonly GuidanceScreenerRow[]): string {
  const headers = [
    'Ticker',
    'Company',
    'CMP (INR)',
    'Market Cap (Cr)',
    'Revision Trend',
    'Latest Sales Direction',
    'Guided Sales Low (%)',
    'Guided Sales High (%)',
    'Evaluated Quarters',
    'Beat',
    'In Range',
    'Missed',
    'Hit Rate (%)',
    'Management Style',
    'Guidance Updated',
  ];
  const data = rows.map((r) => [
    r.ticker,
    r.companyName,
    r.cmp,
    r.marketCapCr,
    r.netRevisionTrend,
    r.latestSalesDirection ?? '',
    r.latestSalesGrowthLow,
    r.latestSalesGrowthHigh,
    r.evaluatedCount,
    r.beatCount,
    r.inRangeCount,
    r.missedCount,
    r.hitRatePct,
    r.managementStyle,
    r.aiFetchedAt ? r.aiFetchedAt.slice(0, 10) : '',
  ]);
  return formatCsvDocument(headers, data);
}

export function generateFundamentalScreenerCsv(rows: readonly FundamentalScreenerRow[]): string {
  const headers = [
    'Ticker',
    'Company',
    'Industry',
    'CMP (INR)',
    'Day Change (%)',
    'Market Cap (Cr)',
    'Stock P/E',
    'EV/EBITDA',
    'Dividend Yield (%)',
    'ROCE (%)',
    'ROE (%)',
    'OPM (%)',
    '3Y Sales CAGR (%)',
    '3Y PAT CAGR (%)',
    'Has Guidance',
    'In Notes',
  ];
  const data = rows.map((r) => [
    r.ticker,
    r.companyName,
    r.industry ?? '',
    r.cmp,
    r.dayChangePct,
    r.marketCapCr,
    r.stockPE,
    r.evToEbitda,
    r.dividendYieldPct,
    r.rocePct,
    r.roePct,
    r.opmPct,
    r.salesCagr3Y,
    r.patCagr3Y,
    r.hasGuidance ? 'Yes' : 'No',
    r.hasNote ? 'Yes' : 'No',
  ]);
  return formatCsvDocument(headers, data);
}

export function generatePeerDirectoryCsv(items: readonly PeerListWithStats[]): string {
  const headers = [
    'Watchlist Name',
    'Sector',
    'Visibility',
    'Pinned',
    'Total Stocks',
    'Cached Stocks',
    'Cache Status',
    'Tickers',
    'Notes',
    'Updated At',
  ];
  const data = items.map(({ list, stats, normalizedSectorLabel, effectiveUpdatedAt }) => [
    list.name,
    normalizedSectorLabel,
    list.visibility === 'private' ? 'Private' : 'Public',
    list.pinned ? 'Yes' : 'No',
    stats.totalCount,
    stats.cachedCount,
    stats.status,
    list.tickers.join(', '),
    list.notes ?? '',
    effectiveUpdatedAt ? effectiveUpdatedAt.slice(0, 10) : '',
  ]);
  return formatCsvDocument(headers, data);
}
