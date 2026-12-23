import type { MutableRefObject, Dispatch, SetStateAction } from 'react';
import type { PeerMatrixTab } from '../components/PeerComparisonMatrix.tsx';
import type {
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerFetchError,
  PeerFetchProgressState,
  SavedPeerList,
} from '../types/financial.ts';
import {
  saveActiveTickersToLocalDb,
  savePeerListToLocalDb,
  sortSavedPeerLists,
} from '../utils/localWorkspaceDb.ts';
import {
  getSummaryOnlyTickers,
  isFullCachedPeer,
} from '../utils/stockSummaryHydration.ts';
import {
  IDLE_PROGRESS_STATE,
  orderPeersByTickers,
  parseRawTickerInput,
} from '../utils/appWorkspaceHelpers.ts';

interface UseAppBasketActionsParams {
  tickers: string[];
  effectivePeerLists: SavedPeerList[];
  publicPeerLists: SavedPeerList[];
  activeRequestIdRef: MutableRefObject<number>;
  abortControllerRef: MutableRefObject<AbortController | null>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  setTickers: Dispatch<SetStateAction<string[]>>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setSavedPeerLists: Dispatch<SetStateAction<SavedPeerList[]>>;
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
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setIsLauncherOpen: Dispatch<SetStateAction<boolean>>;
  setIsNotesHubOpen: Dispatch<SetStateAction<boolean>>;
  setIsScreenerOpen: Dispatch<SetStateAction<boolean>>;
  setRequestedPeerMatrixTab: Dispatch<
    SetStateAction<{ tab: PeerMatrixTab; nonce: number } | null>
  >;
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
  resolveActiveAdminToken: () => Promise<string | null>;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
}

export function useAppBasketActions({
  tickers,
  effectivePeerLists,
  publicPeerLists,
  activeRequestIdRef,
  abortControllerRef,
  peersRef,
  localCacheByTickerRef,
  setTickers,
  setPeers,
  setSavedPeerLists,
  setActiveListId,
  setFocalTicker,
  setSoloTicker,
  setHiddenTickers,
  setFetchErrors,
  setValidationError,
  setPeerImportNotice,
  setIsLoadingPeers,
  setFetchProgress,
  setLocalCacheStatus,
  setIsLauncherOpen,
  setIsNotesHubOpen,
  setIsScreenerOpen,
  setRequestedPeerMatrixTab,
  loadPeers,
  hydrateFullStocksFromServer,
  hydrateGuidanceForTickers,
  handleRecordRecentStudy,
  resolveActiveAdminToken,
  refreshAdminStatusFromServer,
}: UseAppBasketActionsParams) {
  const handleAddTickers = (rawInput: string) => {
    const parsed = parseRawTickerInput(rawInput);
    if (parsed.length === 0) {
      setValidationError('Enter valid NSE ticker symbols separated by commas or spaces.');
      return;
    }

    const invalid = parsed.filter((t) => !/^[A-Z0-9&-]{1,20}$/.test(t));
    if (invalid.length > 0) {
      setValidationError(
        `Invalid ticker format: ${invalid.join(', ')}. Use standard NSE/BSE symbols (e.g., DMART, TCS).`,
      );
      return;
    }

    const merged = Array.from(new Set([...tickers, ...parsed]));

    if (merged.length < 1) {
      setTickers(merged);
      setValidationError('Enter at least 1 valid Indian ticker symbol to analyze.');
      return;
    }

    setValidationError(null);
    setIsLauncherOpen(false);
    setTickers(merged);
    void saveActiveTickersToLocalDb(merged);
    if (merged.length > 1) {
      setSoloTicker(null);
    }
    void loadPeers(merged);
  };

  const handleRemoveTicker = (tickerToRemove: string) => {
    const next = tickers.filter((t) => t !== tickerToRemove);
    setTickers(next);
    void saveActiveTickersToLocalDb(next);
    setHiddenTickers((prev) => {
      const copy = new Set(prev);
      copy.delete(tickerToRemove);
      return copy;
    });
    setSoloTicker((prev) => (prev === tickerToRemove || next.length <= 1 ? null : prev));

    if (next.length < 1) {
      abortControllerRef.current?.abort();
      activeRequestIdRef.current++;
      setPeers([]);
      peersRef.current = [];
      setFetchErrors([]);
      setFocalTicker(null);
      setActiveListId(null);
      setIsLauncherOpen(true);
      setValidationError(null);
      setIsLoadingPeers(false);
      setFetchProgress(IDLE_PROGRESS_STATE);
      return;
    }

    setValidationError(null);
    const remainingPeers = orderPeersByTickers(
      peersRef.current.filter((p) => next.includes(p.ticker)),
      next,
    );
    peersRef.current = remainingPeers;
    setPeers(remainingPeers);
    setFocalTicker((prev) =>
      prev && remainingPeers.some((p) => p.ticker === prev)
        ? prev
        : remainingPeers[0]?.ticker ?? next[0] ?? null,
    );
  };

  const handleClearAll = () => {
    abortControllerRef.current?.abort();
    activeRequestIdRef.current++;
    setTickers([]);
    void saveActiveTickersToLocalDb([]);
    setPeers([]);
    peersRef.current = [];
    setFetchErrors([]);
    setValidationError(null);
    setPeerImportNotice(null);
    setFocalTicker(null);
    setSoloTicker(null);
    setHiddenTickers(new Set());
    setActiveListId(null);
    setIsLauncherOpen(true);
    setIsLoadingPeers(false);
    setFetchProgress(IDLE_PROGRESS_STATE);
  };

  const handleOpenStudyList = (params: {
    tickers: string[];
    listId?: string | null;
    label?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => {
    const targetTickers = Array.from(new Set(params.tickers));
    if (targetTickers.length === 0) return;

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

      const summaryTickers = getSummaryOnlyTickers(targetTickers, localCacheByTickerRef.current);
      if (summaryTickers.length === 0) {
        setIsLoadingPeers(false);
        const cachedPeers = orderPeersByTickers(
          targetTickers
            .map((t) => localCacheByTickerRef.current[t])
            .filter((p): p is CompanyPeerData => isFullCachedPeer(p)),
          targetTickers,
        );
        peersRef.current = cachedPeers;
        setPeers(cachedPeers);
        setFocalTicker(cachedPeers[0]?.ticker ?? targetTickers[0] ?? null);
        void hydrateGuidanceForTickers(targetTickers);
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsLoadingPeers(true);
      void (async () => {
        try {
          await Promise.all([
            hydrateFullStocksFromServer(summaryTickers, controller.signal),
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
          setFocalTicker(hydratedPeers[0]?.ticker ?? targetTickers[0] ?? null);
        } finally {
          if (reqId === activeRequestIdRef.current) {
            setIsLoadingPeers(false);
          }
        }
      })();
      return;
    }

    setFocalTicker(targetTickers[0] ?? null);
    void loadPeers(targetTickers);
  };

  const handleFetchMissingTickers = (missingTickers: string[]) => {
    if (missingTickers.length === 0) return;
    setValidationError(null);
    void loadPeers(tickers, { refresh: false, onlyTickers: missingTickers });
  };

  const upsertLocalOnlyPeerList = (list: SavedPeerList, noticeMessage?: string): SavedPeerList => {
    const normalized: SavedPeerList = {
      ...list,
      visibility: list.visibility ?? 'public',
      source: 'local',
    };
    setSavedPeerLists((prev) => {
      const next = sortSavedPeerLists([
        ...prev.filter((item) => item.id !== normalized.id),
        normalized,
      ]);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
        lastSavedAt: normalized.updatedAt,
      }));
      return next;
    });
    void savePeerListToLocalDb(normalized);
    if (noticeMessage) {
      setPeerImportNotice({ kind: 'success', message: noticeMessage });
    }
    return normalized;
  };

  const upsertAdminPeerList = (list: SavedPeerList, noticeMessage?: string): SavedPeerList => {
    const normalized: SavedPeerList = {
      ...list,
      visibility: list.visibility ?? 'public',
      ownerLabel: list.ownerLabel || 'Admin',
      source: 'admin',
    };
    setSavedPeerLists((prev) => {
      const next = sortSavedPeerLists([
        ...prev.filter((item) => item.id !== normalized.id),
        normalized,
      ]);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
        lastSavedAt: normalized.updatedAt,
      }));
      return next;
    });

    void resolveActiveAdminToken().then(async (token) => {
      if (!token) {
        setValidationError('Admin sign-in is required to save changes to Admin peer lists.');
        return;
      }
      try {
        const res = await fetch('/api/peer-lists', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(normalized),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setValidationError(
            data.error || 'Admin authorization is required to modify shared Admin peer lists.',
          );
          return;
        }
        await refreshAdminStatusFromServer(token);
      } catch {
        setValidationError('Unable to reach server to save Admin peer list.');
      }
    });

    if (noticeMessage) {
      setPeerImportNotice({ kind: 'success', message: noticeMessage });
    }
    return normalized;
  };

  const handleOpenTickerFromNotesHub = (ticker: string) => {
    setIsNotesHubOpen(false);
    setIsScreenerOpen(false);
    const inCurrentStudy = peersRef.current.some((p) => p.ticker === ticker);
    if (inCurrentStudy) {
      setIsLauncherOpen(false);
      setFocalTicker(ticker);
      setRequestedPeerMatrixTab({ tab: 'thesis', nonce: Date.now() });
      window.requestAnimationFrame(() => {
        document.getElementById('comparison')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return;
    }
    handleOpenStudyList({ tickers: [ticker], listId: null, mode: 'cached-only' });
  };

  return {
    handleAddTickers,
    handleRemoveTicker,
    handleClearAll,
    handleOpenStudyList,
    handleFetchMissingTickers,
    upsertLocalOnlyPeerList,
    upsertAdminPeerList,
    handleOpenTickerFromNotesHub,
  };
}
