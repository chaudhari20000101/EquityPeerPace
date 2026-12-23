import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import type {
  PeerListSortKey,
  PeerListTableSortColumn,
  PeerListWithStats,
} from './peerListCatalog.ts';
import {
  computePeerListCacheStats,
  computePeerListEffectiveUpdatedAt,
  getAlphabetBucket,
  getSectorKeyAndLabel,
  parseCatalogTimestampMs,
  UNCATEGORIZED_SECTOR_KEY,
} from './peerListCatalog.ts';

export function getTableColumnSortDirection(
  sortBy: PeerListSortKey,
  column: PeerListTableSortColumn,
): 'asc' | 'desc' | null {
  switch (column) {
    case 'name':
      if (sortBy === 'name_asc') return 'asc';
      if (sortBy === 'name_desc') return 'desc';
      return null;
    case 'tickers':
      if (sortBy === 'size_asc') return 'asc';
      if (sortBy === 'size_desc') return 'desc';
      return null;
    case 'cache':
      if (sortBy === 'cached_asc') return 'asc';
      if (sortBy === 'cached_desc') return 'desc';
      return null;
    case 'updated':
      if (sortBy === 'updated_asc') return 'asc';
      if (sortBy === 'updated_desc') return 'desc';
      return null;
  }
}

export function getNextTableColumnSort(
  currentSort: PeerListSortKey,
  column: PeerListTableSortColumn,
): PeerListSortKey {
  switch (column) {
    case 'name':
      return currentSort === 'name_asc' ? 'name_desc' : 'name_asc';
    case 'tickers':
      return currentSort === 'size_desc' ? 'size_asc' : 'size_desc';
    case 'cache':
      return currentSort === 'cached_desc' ? 'cached_asc' : 'cached_desc';
    case 'updated':
      return currentSort === 'updated_desc' ? 'updated_asc' : 'updated_desc';
  }
}

export function matchesSearchTokens(
  entry: PeerListWithStats,
  tokens: string[],
  cachedPeersByTicker: Record<string, CompanyPeerData>,
): boolean {
  if (tokens.length === 0) return true;
  const { list } = entry;
  const haystackParts: string[] = [
    list.name,
    list.sectorTag ?? '',
    list.notes ?? '',
    list.ownerName ?? '',
    ...list.tickers,
  ];
  for (const ticker of list.tickers) {
    const cached = cachedPeersByTicker[ticker];
    if (cached?.companyName) {
      haystackParts.push(cached.companyName);
    }
  }
  const haystack = haystackParts.join(' ').toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export function comparePeerListEntries(
  a: PeerListWithStats,
  b: PeerListWithStats,
  sortBy: PeerListSortKey,
): number {
  switch (sortBy) {
    case 'name_asc':
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    case 'name_desc':
      return b.list.name.localeCompare(a.list.name, undefined, { sensitivity: 'base' });
    case 'cached_desc': {
      if (b.stats.cacheRatio !== a.stats.cacheRatio) {
        return b.stats.cacheRatio - a.stats.cacheRatio;
      }
      if (b.stats.cachedCount !== a.stats.cachedCount) {
        return b.stats.cachedCount - a.stats.cachedCount;
      }
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
    case 'cached_asc': {
      if (a.stats.cacheRatio !== b.stats.cacheRatio) {
        return a.stats.cacheRatio - b.stats.cacheRatio;
      }
      if (a.stats.cachedCount !== b.stats.cachedCount) {
        return a.stats.cachedCount - b.stats.cachedCount;
      }
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
    case 'size_desc': {
      if (b.stats.totalCount !== a.stats.totalCount) {
        return b.stats.totalCount - a.stats.totalCount;
      }
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
    case 'size_asc': {
      if (a.stats.totalCount !== b.stats.totalCount) {
        return a.stats.totalCount - b.stats.totalCount;
      }
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
    case 'updated_desc': {
      const aMs = parseCatalogTimestampMs(a.effectiveUpdatedAt);
      const bMs = parseCatalogTimestampMs(b.effectiveUpdatedAt);
      if (Number.isFinite(aMs) && Number.isFinite(bMs) && bMs !== aMs) {
        return bMs - aMs;
      }
      const updatedCmp = (b.effectiveUpdatedAt || '').localeCompare(a.effectiveUpdatedAt || '');
      if (updatedCmp !== 0) return updatedCmp;
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
    case 'updated_asc': {
      const aMs = parseCatalogTimestampMs(a.effectiveUpdatedAt);
      const bMs = parseCatalogTimestampMs(b.effectiveUpdatedAt);
      if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) {
        return aMs - bMs;
      }
      const updatedCmp = (a.effectiveUpdatedAt || '').localeCompare(b.effectiveUpdatedAt || '');
      if (updatedCmp !== 0) return updatedCmp;
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
    case 'sector_asc': {
      const aUncat = a.normalizedSectorKey === UNCATEGORIZED_SECTOR_KEY ? 1 : 0;
      const bUncat = b.normalizedSectorKey === UNCATEGORIZED_SECTOR_KEY ? 1 : 0;
      if (aUncat !== bUncat) return aUncat - bUncat;
      const secCmp = a.normalizedSectorLabel.localeCompare(b.normalizedSectorLabel, undefined, {
        sensitivity: 'base',
      });
      if (secCmp !== 0) return secCmp;
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
    case 'sector_desc': {
      const aUncat = a.normalizedSectorKey === UNCATEGORIZED_SECTOR_KEY ? 1 : 0;
      const bUncat = b.normalizedSectorKey === UNCATEGORIZED_SECTOR_KEY ? 1 : 0;
      if (aUncat !== bUncat) return aUncat - bUncat;
      const secCmp = b.normalizedSectorLabel.localeCompare(a.normalizedSectorLabel, undefined, {
        sensitivity: 'base',
      });
      if (secCmp !== 0) return secCmp;
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
    case 'pinned_recent':
    default: {
      const aPinned = a.list.pinned ? 1 : 0;
      const bPinned = b.list.pinned ? 1 : 0;
      if (bPinned !== aPinned) return bPinned - aPinned;
      const aMs = parseCatalogTimestampMs(a.effectiveUpdatedAt);
      const bMs = parseCatalogTimestampMs(b.effectiveUpdatedAt);
      if (Number.isFinite(aMs) && Number.isFinite(bMs) && bMs !== aMs) {
        return bMs - aMs;
      }
      const updatedCmp = (b.effectiveUpdatedAt || '').localeCompare(a.effectiveUpdatedAt || '');
      if (updatedCmp !== 0) return updatedCmp;
      return a.list.name.localeCompare(b.list.name, undefined, { sensitivity: 'base' });
    }
  }
}

export interface QuickSwitcherResult {
  totalCount: number;
  matchedCount: number;
  items: PeerListWithStats[];
  truncated: boolean;
}

export function searchQuickSwitcherLists(
  lists: SavedPeerList[],
  cachedPeersByTicker: Record<string, CompanyPeerData>,
  query: string,
  options: { readyOnly?: boolean; limit?: number } = {},
): QuickSwitcherResult {
  const { readyOnly = false, limit = 40 } = options;
  const safeLimit = Math.max(1, limit);
  const trimmed = query.trim().toLowerCase();
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  const scored: Array<{ entry: PeerListWithStats; score: number }> = [];

  for (const list of lists) {
    const stats = computePeerListCacheStats(list, cachedPeersByTicker);
    if (readyOnly && stats.status !== 'ready') continue;

    const sec = getSectorKeyAndLabel(list.sectorTag);
    const freshness = computePeerListEffectiveUpdatedAt(list, cachedPeersByTicker);
    const entry: PeerListWithStats = {
      list,
      stats,
      effectiveUpdatedAt: freshness.effectiveUpdatedAt,
      latestStockFetchedAt: freshness.latestStockFetchedAt,
      oldestStockFetchedAt: freshness.oldestStockFetchedAt,
      normalizedSectorKey: sec.key,
      normalizedSectorLabel: sec.label,
      alphabetBucket: getAlphabetBucket(list.name),
    };

    if (!matchesSearchTokens(entry, tokens, cachedPeersByTicker)) continue;

    let score = 0;
    if (trimmed) {
      const lowerName = list.name.toLowerCase();
      const lowerSector = (list.sectorTag ?? '').toLowerCase();
      if (lowerName === trimmed) score += 1000;
      else if (lowerName.startsWith(trimmed)) score += 600;
      else if (lowerName.includes(trimmed)) score += 300;

      if (list.tickers.some((t) => t.toLowerCase() === trimmed)) score += 800;
      else if (list.tickers.some((t) => t.toLowerCase().startsWith(trimmed))) score += 450;

      if (lowerSector.startsWith(trimmed)) score += 250;
      else if (lowerSector.includes(trimmed)) score += 120;
    }

    if (list.pinned) score += 80;
    if (stats.status === 'ready') score += 30;
    else if (stats.status === 'partial') score += 10;

    scored.push({ entry, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const updatedCmp = (b.entry.effectiveUpdatedAt || '').localeCompare(
      a.entry.effectiveUpdatedAt || '',
    );
    if (updatedCmp !== 0) return updatedCmp;
    return a.entry.list.name.localeCompare(b.entry.list.name, undefined, { sensitivity: 'base' });
  });

  const matchedCount = scored.length;
  const items = scored.slice(0, safeLimit).map((s) => s.entry);

  return {
    totalCount: lists.length,
    matchedCount,
    items,
    truncated: matchedCount > items.length,
  };
}
