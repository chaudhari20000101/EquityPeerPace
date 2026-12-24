import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  CompanyPeerData,
  PeerFetchError,
  PeerFetchProgressState,
  SavedPeerList,
} from '../types/financial.ts';
import { saveActiveTickersToLocalDb } from '../utils/localWorkspaceDb.ts';
import { isFullCachedPeer } from '../utils/stockSummaryHydration.ts';
import { IDLE_PROGRESS_STATE, orderPeersByTickers } from '../utils/appWorkspaceHelpers.ts';

export interface OpenStudyListParams {
  tickers: string[];
  listId?: string | null;
  label?: string | null;
  preferredFocalTicker?: string | null;
  mode: 'cached-only' | 'fetch-missing';
}

interface UseStudyListOpenerParams {
  effectivePeerLists: SavedPeerList[];
  publicPeerLists: SavedPeerList[];
  activeRequestIdRef: MutableRefObject<number>;
  abortControllerRef: MutableRefObject<AbortController | null>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  setTickers: Dispatch<SetStateAction<string[]>>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setActiveListId: Dispatch<SetStateAction<string | null>>;
  setFocalTicker: Dispatch<SetStateAction<string | null>>;
  setSoloTicker: Dispatch<SetStateAction<string | null>>;
  setHiddenTickers: Dispatch<SetStateAction<Set<string>>>;
  setFetchErrors: Dispatch<SetStateAction<PeerFetchError[]>>;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setIsLoadingPeers: Dispatch<SetStateAction<boolean>>;
  setFetchProgress: Dispatch<SetStateAction<PeerFetchProgressState>>;
  setIsLauncherOpen: Dispatch<SetStateAction<boolean>>;
  setIsNotesHubOpen: Dispatch<SetStateAction<boolean>>;
  setIsScreenerOpen: Dispatch<SetStateAction<boolean>>;
  loadPeers: (
    requestedTickers: string[],
    options?: { refresh?: boolean; onlyTickers?: string[] },
  ) => Promise<void>;
  hydrateFullStocksFromServer: (
    tickersToHydrate: string[],
    signal?: AbortSignal,
  ) => Promise<unknown>;
  hydrateGuidanceForTickers: (
    targetTickers: string[],
    signal?: AbortSignal,
  ) => Promise<void>;
  handleRecordRecentStudy: (entry: {
    tickers: string[];
    label?: string | null;
    listId?: string | null;
  }) => void;
}

export function useStudyListOpener({
  effectivePeerLists,
  publicPeerLists,
  activeRequestIdRef,
  abortControllerRef,
  peersRef,
  localCacheByTickerRef,
  setTickers,
  setPeers,
  setActiveListId,
  setFocalTicker,
  setSoloTicker,
  setHiddenTickers,
  setFetchErrors,
  setValidationError,
  setPeerImportNotice,
  setIsLoadingPeers,
  setFetchProgress,
  setIsLauncherOpen,
  setIsNotesHubOpen,
  setIsScreenerOpen,
  loadPeers,
  hydrateFullStocksFromServer,
  hydrateGuidanceForTickers,
  handleRecordRecentStudy,
}: UseStudyListOpenerParams) {
  const handleOpenStudyList = (params: OpenStudyListParams) => {
    const targetTickers = Array.from(new Set(params.tickers));
    if (targetTickers.length === 0) return;

    const preferredFocal =
      params.preferredFocalTicker && targetTickers.includes(params.preferredFocalTicker)
        ? params.preferredFocalTicker
        : null;

    const matchedListName =
      params.label ??
      (params.listId
        ? effectivePeerLists.find((l) => l.id === params.listId)?.name ??
          publicPeerLists.find((l) => l.id === params.listId)?.name ??
          null
        : null);
    handleRecordRecentStudy({
      tickers: targetTickers,
      label: matchedListName,
      listId: params.listId ?? null,
    });

    setValidationError(null);
    setPeerImportNotice(null);
    setFetchErrors([]);
    setHiddenTickers(new Set());
    setSoloTicker(null);
    setActiveListId(params.listId ?? null);
    setTickers(targetTickers);
    setIsNotesHubOpen(false);
    setIsScreenerOpen(false);
    setIsLauncherOpen(false);
    void saveActiveTickersToLocalDb(targetTickers);

    if (params.mode === 'cached-only') {
      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;
      setFetchProgress(IDLE_PROGRESS_STATE);

      const tickersToHydrate = targetTickers.filter(
        (t) => !isFullCachedPeer(localCacheByTickerRef.current[t]),
      );
      if (tickersToHydrate.length === 0) {
        setIsLoadingPeers(false);
        const cachedPeers = orderPeersByTickers(
          targetTickers
            .map((t) => localCacheByTickerRef.current[t])
            .filter((p): p is CompanyPeerData => isFullCachedPeer(p)),
          targetTickers,
        );
        peersRef.current = cachedPeers;
        setPeers(cachedPeers);
        setFocalTicker(preferredFocal ?? cachedPeers[0]?.ticker ?? targetTickers[0] ?? null);
        void hydrateGuidanceForTickers(targetTickers);
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setFocalTicker(preferredFocal ?? targetTickers[0] ?? null);
      setIsLoadingPeers(true);
      void (async () => {
        try {
          await Promise.all([
            hydrateFullStocksFromServer(tickersToHydrate, controller.signal),
            hydrateGuidanceForTickers(targetTickers, controller.signal),
          ]);
          if (reqId !== activeRequestIdRef.current) return;
          const hydratedPeers = orderPeersByTickers(
            targetTickers
              .map((t) => localCacheByTickerRef.current[t])
              .filter((p): p is CompanyPeerData => isFullCachedPeer(p)),
            targetTickers,
          );
          peersRef.current = hydratedPeers;
          setPeers(hydratedPeers);
          setFocalTicker(preferredFocal ?? hydratedPeers[0]?.ticker ?? targetTickers[0] ?? null);
        } finally {
          if (reqId === activeRequestIdRef.current) {
            setIsLoadingPeers(false);
          }
        }
      })();
      return;
    }

    setFocalTicker(preferredFocal ?? targetTickers[0] ?? null);
    void loadPeers(targetTickers);
  };

  return { handleOpenStudyList };
}
