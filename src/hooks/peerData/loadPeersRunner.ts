import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerFetchError,
  PeerFetchProgressState,
  SinglePeerApiResponse,
} from '../../types/financial.ts';
import { IDLE_PROGRESS_STATE } from '../../utils/appWorkspaceHelpers.ts';
import {
  buildJsonAuthHeaders,
  createInitialProgressState,
  persistPeerToCacheAndDb,
  upsertOrderedPeer,
  waitWithPacing,
} from './peerLoaderHelpers.ts';

export async function runLoadPeersQueue(params: {
  queueTickers: string[];
  targetTickers: string[];
  refresh: boolean;
  effectiveToken: string | null;
  reqId: number;
  abortControllerRef: MutableRefObject<AbortController | null>;
  activeRequestIdRef: MutableRefObject<number>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setFetchErrors: Dispatch<SetStateAction<PeerFetchError[]>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setIsLoadingPeers: Dispatch<SetStateAction<boolean>>;
  setFetchProgress: Dispatch<SetStateAction<PeerFetchProgressState>>;
  setFocalTicker: Dispatch<SetStateAction<string | null>>;
  setSoloTicker: Dispatch<SetStateAction<string | null>>;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  onUnauthorized: (remainingTickers: string[], reason: string) => void;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
}): Promise<void> {
  const {
    queueTickers,
    targetTickers,
    refresh,
    effectiveToken,
    reqId,
    abortControllerRef,
    activeRequestIdRef,
    peersRef,
    localCacheByTickerRef,
    setPeers,
    setCachedPeersByTicker,
    setFetchErrors,
    setPeerImportNotice,
    setIsLoadingPeers,
    setFetchProgress,
    setFocalTicker,
    setSoloTicker,
    setLocalCacheStatus,
    onUnauthorized,
    refreshAdminStatusFromServer,
  } = params;

  const controller = new AbortController();
  abortControllerRef.current = controller;

  setIsLoadingPeers(true);
  setFetchProgress(
    createInitialProgressState(
      queueTickers,
      `Fetching ${queueTickers[0]} (1 of ${queueTickers.length})…`,
    ),
  );

  const warningsCollected: string[] = [];

  try {
    for (let i = 0; i < queueTickers.length; i++) {
      if (reqId !== activeRequestIdRef.current || controller.signal.aborted) return;

      const ticker = queueTickers[i];
      setFetchProgress((prev) => ({
        ...prev,
        currentTicker: ticker,
        phase: 'fetching',
        pacingRemainingMs: 0,
        statusMessage: `Fetching ${ticker} (${i + 1} of ${queueTickers.length}) from shared DB / Screener.in…`,
        itemStatus: { ...prev.itemStatus, [ticker]: 'fetching' },
      }));

      let servedFromCache = false;

      try {
        const res = await fetch('/api/peer', {
          method: 'POST',
          headers: buildJsonAuthHeaders(effectiveToken),
          signal: controller.signal,
          body: JSON.stringify({ ticker, range: '5y', refresh }),
        });

        const payload = (await res.json()) as Partial<SinglePeerApiResponse> & {
          error?: string;
          rateLimited?: boolean;
          requiresAdmin?: boolean;
        };

        if (reqId !== activeRequestIdRef.current || controller.signal.aborted) return;

        if (res.status === 401 && payload.requiresAdmin) {
          setIsLoadingPeers(false);
          setFetchProgress(IDLE_PROGRESS_STATE);
          onUnauthorized(
            queueTickers.slice(i),
            payload.error ||
              `Admin access is required to fetch uncached data for ${ticker} from Screener.in and live price feeds.`,
          );
          return;
        }

        if (!res.ok || !payload.peer) {
          const msg =
            payload.error || `Failed to fetch live data for ${ticker} (HTTP ${res.status}).`;
          setFetchErrors((prev) => [
            ...prev.filter((e) => e.ticker !== ticker),
            { ticker, message: msg, rateLimited: payload.rateLimited || res.status === 429 },
          ]);
          setFetchProgress((prev) => ({
            ...prev,
            completed: i + 1,
            itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
          }));
        } else {
          servedFromCache = payload.fromCache === true;
          if (payload.warning) warningsCollected.push(payload.warning);

          persistPeerToCacheAndDb({
            peer: payload.peer,
            localCacheByTickerRef,
            setCachedPeersByTicker,
            setLocalCacheStatus,
          });

          const nextList = upsertOrderedPeer({
            ticker,
            peer: payload.peer,
            targetOrder: targetTickers,
            peersRef,
            setPeers,
          });

          setFocalTicker((prev) =>
            prev && nextList.some((p) => p.ticker === prev)
              ? prev
              : nextList[0]?.ticker ?? null,
          );
          setSoloTicker((prev) => {
            if (nextList.length <= 1) return null;
            return prev && nextList.some((p) => p.ticker === prev) ? prev : null;
          });

          setFetchProgress((prev) => ({
            ...prev,
            completed: i + 1,
            itemStatus: {
              ...prev.itemStatus,
              [ticker]: servedFromCache ? 'cached' : 'done',
            },
          }));
        }
      } catch (err) {
        if (controller.signal.aborted || reqId !== activeRequestIdRef.current) return;
        const msg =
          err instanceof Error ? err.message : `Network error loading live data for ${ticker}.`;
        setFetchErrors((prev) => [
          ...prev.filter((e) => e.ticker !== ticker),
          { ticker, message: msg },
        ]);
        setFetchProgress((prev) => ({
          ...prev,
          completed: i + 1,
          itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
        }));
      }

      if (i < queueTickers.length - 1 && !servedFromCache) {
        const completedWait = await waitWithPacing({
          nextTicker: queueTickers[i + 1],
          messagePrefix: 'Polite delay before fetching',
          signal: controller.signal,
          reqId,
          activeRequestIdRef,
          setFetchProgress,
        });
        if (!completedWait) return;
      }
    }

    if (warningsCollected.length > 0 && reqId === activeRequestIdRef.current) {
      setPeerImportNotice({ kind: 'warning', message: warningsCollected.join(' ') });
    }
    void refreshAdminStatusFromServer(effectiveToken);
  } finally {
    if (reqId === activeRequestIdRef.current) {
      setIsLoadingPeers(false);
      setFetchProgress(IDLE_PROGRESS_STATE);
    }
  }
}
