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

export const UNCATEGORIZED_SECTOR_KEY = '__uncategorized__';
export const ALPHABET_BUCKETS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
  '#',
] as const;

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

export function getSectorKeyAndLabel(sectorTag?: string): {
  key: string;
  label: string;
  isUncategorized: boolean;
} {
  const trimmed = (sectorTag ?? '').trim();
  if (!trimmed) {
    return {
      key: UNCATEGORIZED_SECTOR_KEY,
      label: 'Uncategorized',
      isUncategorized: true,
    };
  }
  return {
    key: trimmed.toLowerCase(),
    label: trimmed,
    isUncategorized: false,
  };
}

export function getAlphabetBucket(name: string): AlphabetBucket {
  const trimmed = name.trim();
  if (!trimmed) return '#';
  const first = trimmed[0].toUpperCase();
  if (first >= 'A' && first <= 'Z') {
    return first as AlphabetBucket;
  }
  return '#';
}

export function computePeerListCacheStats(
  list: SavedPeerList,
  cachedPeersByTicker: Record<string, CompanyPeerData>,
): PeerListCacheStats {
  const totalCount = list.tickers.length;
  let cachedCount = 0;
  for (const ticker of list.tickers) {
    if (cachedPeersByTicker[ticker]) {
      cachedCount += 1;
    }
  }
  const missingCount = Math.max(0, totalCount - cachedCount);
  const cacheRatio = totalCount > 0 ? cachedCount / totalCount : 0;
  const status: 'ready' | 'partial' | 'uncached' =
    totalCount > 0 && missingCount === 0
      ? 'ready'
      : cachedCount > 0
        ? 'partial'
        : 'uncached';

  return {
    cachedCount,
    missingCount,
    totalCount,
    cacheRatio,
    status,
  };
}

export function parseCatalogTimestampMs(iso?: string | null): number {
  if (!iso) return Number.NaN;
  return Date.parse(iso);
}

/**
 * Returns the freshest fetch timestamp across a stock's overall fetchedAt,
 * fundamentalsFetchedAt, and pricesFetchedAt fields.
 */
export function getPeerLatestFetchedAt(peer?: CompanyPeerData | null): string | null {
  if (!peer) return null;
  const candidates = [peer.fetchedAt, peer.fundamentalsFetchedAt, peer.pricesFetchedAt];
  let bestIso: string | null = null;
  let bestMs = -Infinity;
  for (const iso of candidates) {
    const ms = parseCatalogTimestampMs(iso);
    if (Number.isFinite(ms) && ms > bestMs) {
      bestMs = ms;
      bestIso = iso as string;
    }
  }
  return bestIso;
}

/**
 * Computes the effective "Updated" timestamp for a peer list by taking the newest
 * timestamp among the list's own updatedAt and all cached member stocks' latest
 * fetch/refetch timestamps (fundamentals, prices, or full fetch).
 */
export function computePeerListEffectiveUpdatedAt(
  list: SavedPeerList,
  cachedPeersByTicker: Record<string, CompanyPeerData>,
): {
  effectiveUpdatedAt: string;
  latestStockFetchedAt: string | null;
  oldestStockFetchedAt: string | null;
} {
  let latestStockIso: string | null = null;
  let latestStockMs = -Infinity;
  let oldestStockIso: string | null = null;
  let oldestStockMs = Infinity;

  for (const ticker of list.tickers) {
    const peerIso = getPeerLatestFetchedAt(cachedPeersByTicker[ticker]);
    const peerMs = parseCatalogTimestampMs(peerIso);
    if (!Number.isFinite(peerMs) || !peerIso) continue;
    if (peerMs > latestStockMs) {
      latestStockMs = peerMs;
      latestStockIso = peerIso;
    }
    if (peerMs < oldestStockMs) {
      oldestStockMs = peerMs;
      oldestStockIso = peerIso;
    }
  }

  const listUpdatedMs = parseCatalogTimestampMs(list.updatedAt);
  let effectiveUpdatedAt = list.updatedAt || '';
  if (latestStockIso) {
    if (!Number.isFinite(listUpdatedMs) || latestStockMs >= listUpdatedMs) {
      effectiveUpdatedAt = latestStockIso;
    }
  }

  return {
    effectiveUpdatedAt,
    latestStockFetchedAt: latestStockIso,
    oldestStockFetchedAt: oldestStockIso,
  };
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
