import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerFetchError,
  PeerFetchProgressState,
  RefetchScope,
} from '../types/financial.ts';
import {
  getSummaryOnlyTickers,
  isFullCachedPeer,
} from '../utils/stockSummaryHydration.ts';
import { IDLE_PROGRESS_STATE, orderPeersByTickers } from '../utils/appWorkspaceHelpers.ts';
import { usePeerHydration } from './peerData/usePeerHydration.ts';
import { usePeerBatchActions } from './peerData/usePeerBatchActions.ts';
import { useGranularPeerRefetch } from './peerData/useGranularPeerRefetch.ts';
import { runLoadPeersQueue } from './peerData/loadPeersRunner.ts';

interface UsePeerDataLoaderParams {
  tickers: string[];
  adminTokenRef: MutableRefObject<string | null>;
  activeRequestIdRef: MutableRefObject<number>;
  abortControllerRef: MutableRefObject<AbortController | null>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  serverGuidanceTickersRef: MutableRefObject<Set<string>>;
  hydratedGuidanceTickersRef: MutableRefObject<Set<string>>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setGuidanceByTicker: Dispatch<SetStateAction<Record<string, ManagementGuidance>>>;
  setGuidanceErrors: Dispatch<SetStateAction<Record<string, string>>>;
  setFetchErrors: Dispatch<SetStateAction<PeerFetchError[]>>;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setIsLoadingPeers: Dispatch<SetStateAction<boolean>>;
  setIsLauncherOpen: Dispatch<SetStateAction<boolean>>;
  setRefetchingScope: Dispatch<SetStateAction<RefetchScope | null>>;
  setFetchProgress: Dispatch<SetStateAction<PeerFetchProgressState>>;
  setFocalTicker: Dispatch<SetStateAction<string | null>>;
  setSoloTicker: Dispatch<SetStateAction<string | null>>;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setAdminTokenState: (nextToken: string | null) => void;
  setAdminStatus: Dispatch<SetStateAction<AdminAuthStatus>>;
  setAdminModal: Dispatch<
    SetStateAction<{
      open: boolean;
      reason: string | null;
      pendingAction: ((token: string) => void) | null;
    }>
  >;
  resolveActiveAdminToken: () => Promise<string | null>;
  requireAdminThen: (reason: string, action: (token: string) => void) => void;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
  handleLoadGuidanceSnapshots: (ticker: string) => Promise<GuidanceArchiveSnapshot[] | null>;
}

export function usePeerDataLoader({
  tickers,
  adminTokenRef,
  activeRequestIdRef,
  abortControllerRef,
  peersRef,
  localCacheByTickerRef,
  serverGuidanceTickersRef,
  hydratedGuidanceTickersRef,
  setPeers,
  setCachedPeersByTicker,
  setGuidanceByTicker,
  setGuidanceErrors,
  setFetchErrors,
  setValidationError,
  setPeerImportNotice,
  setIsLoadingPeers,
  setIsLauncherOpen,
  setRefetchingScope,
  setFetchProgress,
  setFocalTicker,
  setSoloTicker,
  setLocalCacheStatus,
  setAdminTokenState,
  setAdminStatus,
  setAdminModal,
  resolveActiveAdminToken,
  requireAdminThen,
  refreshAdminStatusFromServer,
  handleLoadGuidanceSnapshots,
}: UsePeerDataLoaderParams) {
  const { hydrateFullStocksFromServer, hydrateGuidanceForTickers } = usePeerHydration({
    localCacheByTickerRef,
    serverGuidanceTickersRef,
    hydratedGuidanceTickersRef,
    setCachedPeersByTicker,
    setGuidanceByTicker,
  });

  const { handleFetchPeerList, handleRefetchPeerList } = usePeerBatchActions({
    abortControllerRef,
    activeRequestIdRef,
    localCacheByTickerRef,
    peersRef,
    setPeers,
    setCachedPeersByTicker,
    setValidationError,
    setPeerImportNotice,
    setFetchProgress,
    setLocalCacheStatus,
    setAdminTokenState,
    setAdminStatus,
    setAdminModal,
    resolveActiveAdminToken,
    requireAdminThen,
    refreshAdminStatusFromServer,
  });

  const { handleGranularRefetch } = useGranularPeerRefetch({
    tickers,
    abortControllerRef,
    activeRequestIdRef,
    peersRef,
    localCacheByTickerRef,
    setPeers,
    setCachedPeersByTicker,
    setGuidanceByTicker,
    setGuidanceErrors,
    setFetchErrors,
    setValidationError,
    setPeerImportNotice,
    setIsLoadingPeers,
    setIsLauncherOpen,
    setRefetchingScope,
    setFetchProgress,
    setAdminTokenState,
    setAdminStatus,
    setAdminModal,
    requireAdminThen,
    refreshAdminStatusFromServer,
    handleLoadGuidanceSnapshots,
  });

  const loadPeers = useCallback(
    async (
      targetTickers: string[],
      options?: { refresh?: boolean; onlyTickers?: string[]; tokenOverride?: string | null },
    ) => {
      const refresh = options?.refresh === true;
      const onlyTickers = options?.onlyTickers;
      const effectiveToken =
        options?.tokenOverride !== undefined ? options.tokenOverride : adminTokenRef.current;

      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;

      if (targetTickers.length < 1) {
        setPeers([]);
        setFetchErrors([]);
        setIsLoadingPeers(false);
        setFetchProgress(IDLE_PROGRESS_STATE);
        return;
      }

      const targetSet = new Set(targetTickers);
      const currentPeers = peersRef.current.filter((p) => targetSet.has(p.ticker));
      const existingMap = new Map(currentPeers.map((p) => [p.ticker, p]));

      if (!refresh && !onlyTickers) {
        const summaryTickers = getSummaryOnlyTickers(targetTickers, localCacheByTickerRef.current);
        void hydrateGuidanceForTickers(targetTickers);
        if (summaryTickers.length > 0) {
          setIsLoadingPeers(true);
          await hydrateFullStocksFromServer(summaryTickers);
          if (reqId !== activeRequestIdRef.current) return;
        }
        for (const t of targetTickers) {
          const cached = localCacheByTickerRef.current[t];
          if (!existingMap.has(t) && isFullCachedPeer(cached)) {
            existingMap.set(t, cached);
          }
        }
      }

      const retainedPeers = orderPeersByTickers(Array.from(existingMap.values()), targetTickers);
      setPeers(retainedPeers);
      peersRef.current = retainedPeers;

      if (retainedPeers.length > 0) {
        setFocalTicker((prev) =>
          prev && retainedPeers.some((p) => p.ticker === prev) ? prev : retainedPeers[0].ticker,
        );
      }

      let queueTickers: string[];
      if (onlyTickers && onlyTickers.length > 0) {
        queueTickers = onlyTickers.filter((t) => targetSet.has(t));
      } else if (refresh) {
        queueTickers = targetTickers.filter(
          (t) => existingMap.get(t)?.dataSource !== 'screener_html',
        );
      } else {
        queueTickers = targetTickers.filter((t) => !existingMap.has(t));
      }

      const queueSet = new Set(queueTickers);
      setFetchErrors((prev) =>
        prev.filter((err) => targetSet.has(err.ticker) && !queueSet.has(err.ticker)),
      );

      if (queueTickers.length === 0) {
        setIsLoadingPeers(false);
        setFetchProgress(IDLE_PROGRESS_STATE);
        if (refresh && retainedPeers.some((p) => p.dataSource === 'screener_html')) {
          setPeerImportNotice({
            kind: 'warning',
            message:
              'HTML-imported stocks are preserved during Refresh. Use "Import HTML" to re-upload or use Refetch Prices to update prices.',
          });
        }
        return;
      }

      await runLoadPeersQueue({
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
        onUnauthorized: (remainingTickers, reason) => {
          setAdminModal({
            open: true,
            reason,
            pendingAction: (freshToken) => {
              void loadPeers(targetTickers, {
                refresh,
                onlyTickers: remainingTickers,
                tokenOverride: freshToken,
              });
            },
          });
        },
        refreshAdminStatusFromServer,
      });
    },
    [
      adminTokenRef,
      abortControllerRef,
      activeRequestIdRef,
      peersRef,
      localCacheByTickerRef,
      hydrateFullStocksFromServer,
      hydrateGuidanceForTickers,
      setPeers,
      setCachedPeersByTicker,
      setFetchErrors,
      setPeerImportNotice,
      setIsLoadingPeers,
      setFetchProgress,
      setFocalTicker,
      setSoloTicker,
      setLocalCacheStatus,
      setAdminModal,
      refreshAdminStatusFromServer,
    ],
  );

  const handleRetryTicker = useCallback(
    (ticker: string) => {
      setValidationError(null);
      requireAdminThen(`Admin access is required to refetch ${ticker}.`, (token) => {
        void loadPeers(tickers, { refresh: true, onlyTickers: [ticker], tokenOverride: token });
      });
    },
    [tickers, requireAdminThen, loadPeers, setValidationError],
  );

  const handleStopFetching = useCallback(() => {
    abortControllerRef.current?.abort();
    activeRequestIdRef.current++;
    setIsLoadingPeers(false);
    setFetchProgress(IDLE_PROGRESS_STATE);
  }, [abortControllerRef, activeRequestIdRef, setIsLoadingPeers, setFetchProgress]);

  return {
    hydrateFullStocksFromServer,
    hydrateGuidanceForTickers,
    loadPeers,
    handleFetchPeerList,
    handleRefetchPeerList,
    handleGranularRefetch,
    handleRetryTicker,
    handleStopFetching,
  };
}
