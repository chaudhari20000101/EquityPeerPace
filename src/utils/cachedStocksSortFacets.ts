import type {
  CachedStockColumnFilters,
  CachedStockFacets,
  CachedStockRow,
  CachedStockSortColumn,
  CachedStockSortDirection,
  CachedStockSortState,
} from './cachedStocksModel.ts';

export function countActiveCachedStockFilters(filters: CachedStockColumnFilters): number {
  let count = 0;
  if (filters.globalSearch.trim()) count++;
  if (filters.picked !== 'all') count++;
  if (filters.stock.trim()) count++;
  if (filters.basicIndustry.trim()) count++;
  if (filters.peerGroup.trim()) count++;
  if (filters.cmpMin.trim() || filters.cmpMax.trim()) count++;
  if (filters.marketCapMin.trim() || filters.marketCapMax.trim()) count++;
  if (filters.latestQuarter.trim()) count++;
  if (filters.guidance !== 'all') count++;
  if (filters.fetchedRange !== 'all') count++;
  return count;
}

export function getNextCachedStockSort(
  current: CachedStockSortState,
  column: CachedStockSortColumn,
): CachedStockSortState {
  if (current.column === column) {
    return {
      column,
      direction: current.direction === 'asc' ? 'desc' : 'asc',
    };
  }
  const defaultDirection: CachedStockSortDirection =
    column === 'stock' || column === 'basicIndustry' || column === 'peerGroup' ? 'asc' : 'desc';
  return { column, direction: defaultDirection };
}

function compareNullableNumbers(
  a: number | null,
  b: number | null,
  direction: CachedStockSortDirection,
): number {
  const aMissing = a === null || !Number.isFinite(a);
  const bMissing = b === null || !Number.isFinite(b);
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;
  return direction === 'asc' ? a - b : b - a;
}

function compareNullableStrings(
  a: string,
  b: string,
  direction: CachedStockSortDirection,
): number {
  const aTrim = a.trim();
  const bTrim = b.trim();
  if (!aTrim && !bTrim) return 0;
  if (!aTrim) return 1;
  if (!bTrim) return -1;
  const cmp = aTrim.localeCompare(bTrim, undefined, { sensitivity: 'base', numeric: true });
  return direction === 'asc' ? cmp : -cmp;
}

export function compareCachedStockRows(
  a: CachedStockRow,
  b: CachedStockRow,
  sort: CachedStockSortState,
): number {
  let primary = 0;
  switch (sort.column) {
    case 'stock':
      primary = compareNullableStrings(a.ticker, b.ticker, sort.direction);
      break;
    case 'basicIndustry':
      primary = compareNullableStrings(a.basicIndustry, b.basicIndustry, sort.direction);
      break;
    case 'peerGroup':
      primary = compareNullableStrings(a.peerGroup, b.peerGroup, sort.direction);
      break;
    case 'cmp':
      primary = compareNullableNumbers(a.cmp, b.cmp, sort.direction);
      break;
    case 'marketCapCr':
      primary = compareNullableNumbers(a.marketCapCr, b.marketCapCr, sort.direction);
      break;
    case 'latestQuarter':
      primary = compareNullableNumbers(
        a.latestQuarterTimestamp,
        b.latestQuarterTimestamp,
        sort.direction,
      );
      break;
    case 'guidance':
      primary = compareNullableNumbers(a.guidanceCount, b.guidanceCount, sort.direction);
      break;
    case 'fetchedAt':
      primary = compareNullableNumbers(
        a.fetchedAtTimestamp,
        b.fetchedAtTimestamp,
        sort.direction,
      );
      break;
  }
  if (primary !== 0) return primary;
  return a.ticker.localeCompare(b.ticker);
}

export function extractCachedStockFacets(rows: CachedStockRow[]): CachedStockFacets {
  const industryMap = new Map<string, string>();
  const groupMap = new Map<string, string>();
  const quarterMap = new Map<string, number | null>();

  for (const row of rows) {
    for (const ind of row.basicIndustries) {
      const key = ind.toLowerCase();
      if (!industryMap.has(key)) industryMap.set(key, ind);
    }
    for (const grp of row.peerGroups) {
      const key = grp.toLowerCase();
      if (!groupMap.has(key)) groupMap.set(key, grp);
    }
    if (!quarterMap.has(row.latestQuarterLabel)) {
      quarterMap.set(row.latestQuarterLabel, row.latestQuarterTimestamp);
    }
  }

  const basicIndustries = Array.from(industryMap.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  );
  const peerGroups = Array.from(groupMap.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  );
  const latestQuarters = Array.from(quarterMap.entries())
    .sort((a, b) => compareNullableNumbers(a[1], b[1], 'desc') || a[0].localeCompare(b[0]))
    .map(([label]) => label);

  return { basicIndustries, peerGroups, latestQuarters };
}
