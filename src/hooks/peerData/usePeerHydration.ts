import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { CompanyPeerData, ManagementGuidance } from '../../types/financial.ts';
import { mergeManagementGuidance, normalizeManagementGuidance } from '../../utils/guidance.ts';
import { savePeersToLocalDb } from '../../utils/localWorkspaceDb.ts';
import { isFullCachedPeer } from '../../utils/stockSummaryHydration.ts';

interface UsePeerHydrationParams {
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  serverGuidanceTickersRef: MutableRefObject<Set<string>>;
  hydratedGuidanceTickersRef: MutableRefObject<Set<string>>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setGuidanceByTicker: Dispatch<SetStateAction<Record<string, ManagementGuidance>>>;
}

export function usePeerHydration({
  localCacheByTickerRef,
  serverGuidanceTickersRef,
  hydratedGuidanceTickersRef,
  setCachedPeersByTicker,
  setGuidanceByTicker,
}: UsePeerHydrationParams) {
  const hydrateFullStocksFromServer = useCallback(
    async (
      targetTickers: string[],
      signal?: AbortSignal,
    ): Promise<Record<string, CompanyPeerData>> => {
      const neededTickers = Array.from(
        new Set(
          targetTickers
            .map((t) => t.trim().toUpperCase())
            .filter((t) => Boolean(t) && !isFullCachedPeer(localCacheByTickerRef.current[t])),
        ),
      );
      if (neededTickers.length === 0) return {};

      try {
        const res = await fetch('/api/stocks/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tickers: neededTickers }),
          signal,
        });
        if (!res.ok) return {};
        const data = (await res.json()) as { peersByTicker?: Record<string, CompanyPeerData> };
        const hydrated = data.peersByTicker ?? {};
        const hydratedList = Object.values(hydrated);
        if (hydratedList.length === 0) return {};

        const nextCache: Record<string, CompanyPeerData> = {
          ...localCacheByTickerRef.current,
          ...hydrated,
        };
        localCacheByTickerRef.current = nextCache;
        setCachedPeersByTicker(nextCache);
        void savePeersToLocalDb(hydratedList);
        return hydrated;
      } catch {
        return {};
      }
    },
    [localCacheByTickerRef, setCachedPeersByTicker],
  );

  const hydrateGuidanceForTickers = useCallback(
    async (targetTickers: string[], signal?: AbortSignal): Promise<void> => {
      const serverSet = serverGuidanceTickersRef.current;
      const toFetch = Array.from(new Set(targetTickers)).filter(
        (t) =>
          !hydratedGuidanceTickersRef.current.has(t) &&
          (serverSet.size === 0 || serverSet.has(t)),
      );
      if (toFetch.length === 0) return;

      for (const t of toFetch) hydratedGuidanceTickersRef.current.add(t);
      try {
        const res = await fetch('/api/guidance/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tickers: toFetch }),
          signal,
        });
        if (!res.ok) {
          for (const t of toFetch) hydratedGuidanceTickersRef.current.delete(t);
          return;
        }
        const data = (await res.json()) as {
          guidanceByTicker?: Record<string, ManagementGuidance>;
        };
        const incoming = data.guidanceByTicker ?? {};
        if (Object.keys(incoming).length > 0) {
          setGuidanceByTicker((prev) => {
            const next = { ...prev };
            for (const [ticker, g] of Object.entries(incoming)) {
              const normalized = normalizeManagementGuidance(g);
              next[ticker] = prev[ticker]
                ? mergeManagementGuidance(prev[ticker], normalized)
                : normalized;
            }
            return next;
          });
        }
      } catch {
        for (const t of toFetch) hydratedGuidanceTickersRef.current.delete(t);
      }
    },
    [serverGuidanceTickersRef, hydratedGuidanceTickersRef, setGuidanceByTicker],
  );

  return {
    hydrateFullStocksFromServer,
    hydrateGuidanceForTickers,
  };
}
