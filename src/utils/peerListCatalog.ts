import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import {
  comparePeerListEntries,
  matchesSearchTokens,
} from './peerListCatalogSearch.ts';

export {
  getNextTableColumnSort,
  getTableColumnSortDirection,
  searchQuickSwitcherLists,
  type QuickSwitcherResult,
} from './peerListCatalogSearch.ts';
import {
  ALPHABET_BUCKETS,
  UNCATEGORIZED_SECTOR_KEY,
  computePeerListCacheStats,
  computePeerListEffectiveUpdatedAt,
  getAlphabetBucket,
  getPeerLatestFetchedAt,
  getSectorKeyAndLabel,
  parseCatalogTimestampMs,
} from './peerListCatalogStats.ts';
export {
  ALPHABET_BUCKETS,
  UNCATEGORIZED_SECTOR_KEY,
  computePeerListCacheStats,
  computePeerListEffectiveUpdatedAt,
  getAlphabetBucket,
  getPeerLatestFetchedAt,
  getSectorKeyAndLabel,
  parseCatalogTimestampMs,
};

export type PeerListCacheStatusFilter = 'all' | 'ready' | 'partial' | 'uncached';

export type PeerListSortKey =
  | 'pinned_recent'
  | 'name_asc'
  | 'name_desc'
  | 'size_desc'
  | 'size_asc'
  | 'cached_desc'
  | 'cached_asc'
  | 'updated_desc'
  | 'updated_asc'
  | 'sector_asc'
  | 'sector_desc';

export type PeerListTableSortColumn = 'name' | 'tickers' | 'cache' | 'updated';

export type PeerListViewMode = 'directory' | 'cards';



export type AlphabetBucket = (typeof ALPHABET_BUCKETS)[number];

export interface PeerListCacheStats {
  cachedCount: number;
  missingCount: number;
  totalCount: number;
  cacheRatio: number;
  status: 'ready' | 'partial' | 'uncached';
}

export interface PeerListWithStats {
  list: SavedPeerList;
  stats: PeerListCacheStats;
  /** Most recent timestamp across list.updatedAt and any cached member stock's fetch/refetch timestamps */
  effectiveUpdatedAt: string;
  /** Most recent stock fetch/refetch timestamp across cached tickers in this list (null if none cached) */
  latestStockFetchedAt: string | null;
  /** Oldest stock fetch/refetch timestamp across cached tickers in this list (null if none cached) */
  oldestStockFetchedAt: string | null;
  normalizedSectorKey: string;
  normalizedSectorLabel: string;
  alphabetBucket: AlphabetBucket;
}

export interface SectorFacet {
  key: string;
  label: string;
  count: number;
  readyCount: number;
  isUncategorized: boolean;
}

export interface PeerListQueryOptions {
  search?: string;
  visibility?: 'all' | 'public' | 'private';
  sector?: string; // 'all' | UNCATEGORIZED_SECTOR_KEY | normalized sector label
  cacheStatus?: PeerListCacheStatusFilter;
  pinnedOnly?: boolean;
  startsWithLetter?: AlphabetBucket | null;
  sortBy?: PeerListSortKey;
  page?: number;
  pageSize?: number;
}

export interface PeerListQueryResult {
  totalCount: number;
  filteredCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  startIndex: number; // 1-based inclusive, 0 when empty
  endIndex: number; // 1-based inclusive, 0 when empty
  pinnedCount: number;
  readyCount: number;
  partialCount: number;
  uncachedCount: number;
  items: PeerListWithStats[];
  allFilteredItems: PeerListWithStats[];
  sectorFacets: SectorFacet[];
  alphabetCounts: Record<AlphabetBucket, number>;
}



export function queryPeerLists(
  lists: SavedPeerList[],
  cachedPeersByTicker: Record<string, CompanyPeerData>,
  options: PeerListQueryOptions = {},
): PeerListQueryResult {
  const {
    search = '',
    visibility = 'all',
    sector = 'all',
    cacheStatus = 'all',
    pinnedOnly = false,
    startsWithLetter = null,
    sortBy = 'pinned_recent',
    page = 1,
    pageSize = 25,
  } = options;

  const safePageSize = Math.max(1, Math.min(200, Math.floor(pageSize)));
  const tokens = search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  // Enrich once
  const enriched: PeerListWithStats[] = lists.map((list) => {
    const stats = computePeerListCacheStats(list, cachedPeersByTicker);
    const freshness = computePeerListEffectiveUpdatedAt(list, cachedPeersByTicker);
    const sec = getSectorKeyAndLabel(list.sectorTag);
    return {
      list,
      stats,
      effectiveUpdatedAt: freshness.effectiveUpdatedAt,
      latestStockFetchedAt: freshness.latestStockFetchedAt,
      oldestStockFetchedAt: freshness.oldestStockFetchedAt,
      normalizedSectorKey: sec.key,
      normalizedSectorLabel: sec.label,
      alphabetBucket: getAlphabetBucket(list.name),
    };
  });

  // Overall counts (before sector/letter/cache filtering, respecting visibility)
  let pinnedCount = 0;
  let readyCount = 0;
  let partialCount = 0;
  let uncachedCount = 0;

  const sectorMap = new Map<string, SectorFacet>();

  const visibilityAndSearchBase: PeerListWithStats[] = [];

  for (const entry of enriched) {
    const vis = entry.list.visibility === 'private' ? 'private' : 'public';
    if (visibility !== 'all' && vis !== visibility) continue;

    if (entry.list.pinned) pinnedCount += 1;
    if (entry.stats.status === 'ready') readyCount += 1;
    else if (entry.stats.status === 'partial') partialCount += 1;
    else uncachedCount += 1;

    // Sector facets reflect current visibility + cacheStatus + pinnedOnly + search so counts stay accurate
    if (pinnedOnly && !entry.list.pinned) continue;
    if (cacheStatus !== 'all' && entry.stats.status !== cacheStatus) continue;
    if (!matchesSearchTokens(entry, tokens, cachedPeersByTicker)) continue;

    visibilityAndSearchBase.push(entry);

    const existing = sectorMap.get(entry.normalizedSectorKey);
    if (existing) {
      existing.count += 1;
      if (entry.stats.status === 'ready') existing.readyCount += 1;
    } else {
      sectorMap.set(entry.normalizedSectorKey, {
        key: entry.normalizedSectorKey,
        label: entry.normalizedSectorLabel,
        count: 1,
        readyCount: entry.stats.status === 'ready' ? 1 : 0,
        isUncategorized: entry.normalizedSectorKey === UNCATEGORIZED_SECTOR_KEY,
      });
    }
  }

  const sectorFacets = Array.from(sectorMap.values()).sort((a, b) => {
    if (a.isUncategorized !== b.isUncategorized) {
      return a.isUncategorized ? 1 : -1;
    }
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
  });

  // Apply sector filter first, then compute alphabet bucket counts
  const sectorFiltered =
    sector && sector !== 'all'
      ? visibilityAndSearchBase.filter((e) => e.normalizedSectorKey === sector)
      : visibilityAndSearchBase;

  const alphabetCounts = Object.fromEntries(
    ALPHABET_BUCKETS.map((b) => [b, 0]),
  ) as Record<AlphabetBucket, number>;

  for (const entry of sectorFiltered) {
    alphabetCounts[entry.alphabetBucket] += 1;
  }

  const fullyFiltered = startsWithLetter
    ? sectorFiltered.filter((e) => e.alphabetBucket === startsWithLetter)
    : sectorFiltered;

  const sorted = [...fullyFiltered].sort((a, b) => comparePeerListEntries(a, b, sortBy));

  const filteredCount = sorted.length;
  const totalPages = Math.max(1, Math.ceil(filteredCount / safePageSize));
  const currentPage = Math.max(1, Math.min(totalPages, Math.floor(page)));
  const sliceStart = (currentPage - 1) * safePageSize;
  const items = sorted.slice(sliceStart, sliceStart + safePageSize);

  return {
    totalCount: lists.length,
    filteredCount,
    totalPages,
    currentPage,
    pageSize: safePageSize,
    startIndex: filteredCount === 0 ? 0 : sliceStart + 1,
    endIndex: filteredCount === 0 ? 0 : sliceStart + items.length,
    pinnedCount,
    readyCount,
    partialCount,
    uncachedCount,
    items,
    allFilteredItems: sorted,
    sectorFacets,
    alphabetCounts,
  };
}
