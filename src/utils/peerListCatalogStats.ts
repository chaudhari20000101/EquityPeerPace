import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import type { AlphabetBucket, PeerListCacheStats } from './peerListCatalog.ts';

export const UNCATEGORIZED_SECTOR_KEY = '__uncategorized__';
export const ALPHABET_BUCKETS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
  '#',
] as const;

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
