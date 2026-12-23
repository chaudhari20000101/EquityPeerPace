import {
  type CachedStockColumnFilters,
  type CachedStockFacets,
  type CachedStockFetchedFilter,
  type CachedStockRow,
  type CachedStockSortColumn,
  type CachedStockSortDirection,
  type CachedStockSortState,
  type CachedStocksQueryResult,
} from './cachedStocksModel.ts';

export {
  DEFAULT_CACHED_STOCK_FILTERS,
  DEFAULT_CACHED_STOCK_SORT,
  buildCachedStockRows,
  getLatestQuarterLabel,
  parseQuarterLabelTimestamp,
  type CachedStockColumnFilters,
  type CachedStockFacets,
  type CachedStockFetchedFilter,
  type CachedStockGuidanceFilter,
  type CachedStockPickedFilter,
  type CachedStockRow,
  type CachedStockSortColumn,
  type CachedStockSortDirection,
  type CachedStockSortState,
  type CachedStocksQueryResult,
} from './cachedStocksModel.ts';

function parseNumericInput(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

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
  if (aMissing) return 1; // Always push nulls last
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
  if (!aTrim) return 1; // Always push empty/unassigned last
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

function matchesFetchedRange(
  timestamp: number | null,
  range: CachedStockFetchedFilter,
  nowMs: number,
): boolean {
  if (range === 'all') return true;
  if (timestamp === null) return range === 'older';
  const ageMs = nowMs - timestamp;
  const dayMs = 24 * 60 * 60 * 1000;
  switch (range) {
    case '24h':
      return ageMs <= dayMs;
    case '7d':
      return ageMs <= 7 * dayMs;
    case '30d':
      return ageMs <= 30 * dayMs;
    case 'older':
      return ageMs > 30 * dayMs;
  }
}

export function queryCachedStocks(
  rows: CachedStockRow[],
  options: {
    filters: CachedStockColumnFilters;
    sort: CachedStockSortState;
    selectedTickers?: Set<string> | string[];
    page: number;
    pageSize: number;
    nowMs?: number;
  },
): CachedStocksQueryResult {
  const { filters, sort, pageSize } = options;
  const nowMs = options.nowMs ?? Date.now();
  const selectedSet =
    options.selectedTickers instanceof Set
      ? options.selectedTickers
      : new Set(options.selectedTickers ?? []);

  const facets = extractCachedStockFacets(rows);

  const globalTokens = filters.globalSearch
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const stockQ = filters.stock.trim().toLowerCase();
  const industryQ = filters.basicIndustry.trim().toLowerCase();
  const groupQ = filters.peerGroup.trim().toLowerCase();
  const cmpMin = parseNumericInput(filters.cmpMin);
  const cmpMax = parseNumericInput(filters.cmpMax);
  const mcapMin = parseNumericInput(filters.marketCapMin);
  const mcapMax = parseNumericInput(filters.marketCapMax);
  const quarterFilter = filters.latestQuarter.trim();

  const filteredRows = rows.filter((row) => {
    // Picked filter
    if (filters.picked === 'picked' && !selectedSet.has(row.ticker)) return false;
    if (filters.picked === 'unpicked' && selectedSet.has(row.ticker)) return false;

    // Global multi-token search across ticker, companyName, basicIndustry, peerGroup, latestQuarter
    if (globalTokens.length > 0) {
      const haystack = `${row.ticker} ${row.companyName} ${row.basicIndustry} ${row.peerGroup} ${row.latestQuarterLabel}`.toLowerCase();
      if (!globalTokens.every((token) => haystack.includes(token))) return false;
    }

    // Stock column filter
    if (stockQ) {
      if (
        !row.ticker.toLowerCase().includes(stockQ) &&
        !row.companyName.toLowerCase().includes(stockQ)
      ) {
        return false;
      }
    }

    // Basic Industry column filter (supports "__UNASSIGNED__" or substring match)
    if (industryQ) {
      if (industryQ === '__unassigned__' || industryQ === 'unassigned') {
        if (row.basicIndustries.length > 0) return false;
      } else if (!row.basicIndustry.toLowerCase().includes(industryQ)) {
        return false;
      }
    }

    // Peer Group column filter (supports "__UNASSIGNED__" or substring match)
    if (groupQ) {
      if (groupQ === '__unassigned__' || groupQ === 'unassigned') {
        if (row.peerGroups.length > 0) return false;
      } else if (!row.peerGroup.toLowerCase().includes(groupQ)) {
        return false;
      }
    }

    // CMP range filter
    if (cmpMin !== null && (row.cmp === null || row.cmp < cmpMin)) return false;
    if (cmpMax !== null && (row.cmp === null || row.cmp > cmpMax)) return false;

    // Market Cap (Cr) range filter
    if (mcapMin !== null && (row.marketCapCr === null || row.marketCapCr < mcapMin)) return false;
    if (mcapMax !== null && (row.marketCapCr === null || row.marketCapCr > mcapMax)) return false;

    // Latest Quarter filter
    if (quarterFilter && row.latestQuarterLabel !== quarterFilter) return false;

    // Guidance filter
    if (filters.guidance === 'has' && row.guidanceCount <= 0) return false;
    if (filters.guidance === 'none' && row.guidanceCount > 0) return false;
    if (filters.guidance === '3plus' && row.guidanceCount < 3) return false;
    if (filters.guidance === '5plus' && row.guidanceCount < 5) return false;

    // Last Fetched filter
    if (!matchesFetchedRange(row.fetchedAtTimestamp, filters.fetchedRange, nowMs)) return false;

    return true;
  });

  filteredRows.sort((a, b) => compareCachedStockRows(a, b, sort));

  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / safePageSize));
  const safePage = Math.min(Math.max(1, options.page), totalPages);
  const startIndex = (safePage - 1) * safePageSize;
  const endIndex = Math.min(startIndex + safePageSize, filteredRows.length);
  const pageRows = filteredRows.slice(startIndex, endIndex);

  return {
    totalCount: rows.length,
    filteredCount: filteredRows.length,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
    startIndex,
    endIndex,
    filteredRows,
    pageRows,
    facets,
    activeFilterCount: countActiveCachedStockFilters(filters),
  };
}
