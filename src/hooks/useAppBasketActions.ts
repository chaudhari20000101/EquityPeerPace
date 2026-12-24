import type { MutableRefObject, Dispatch, SetStateAction } from 'react';
import type { PeerMatrixTab } from '../components/PeerComparisonMatrix.tsx';
import type {
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerFetchError,
  PeerFetchProgressState,
  SavedPeerList,
} from '../types/financial.ts';
import { saveActiveTickersToLocalDb } from '../utils/localWorkspaceDb.ts';
import {
  IDLE_PROGRESS_STATE,
  orderPeersByTickers,
  parseRawTickerInput,
} from '../utils/appWorkspaceHelpers.ts';
import { useBasketPeerListUpserts } from './useBasketPeerListUpserts.ts';
import { useStudyListOpener } from './useStudyListOpener.ts';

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

  const { handleOpenStudyList } = useStudyListOpener({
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
  });

  const handleFetchMissingTickers = (missingTickers: string[]) => {
    if (missingTickers.length === 0) return;
    setValidationError(null);
    void loadPeers(tickers, { refresh: false, onlyTickers: missingTickers });
  };

  const { upsertLocalOnlyPeerList, upsertAdminPeerList } = useBasketPeerListUpserts({
    setSavedPeerLists,
    setLocalCacheStatus,
    setPeerImportNotice,
    setValidationError,
    resolveActiveAdminToken,
    refreshAdminStatusFromServer,
  });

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
