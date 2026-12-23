import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerFetchProgressState,
} from '../../types/financial.ts';
import { runPeerBatchQueue } from './peerBatchRunner.ts';

interface UsePeerBatchActionsParams {
  abortControllerRef: MutableRefObject<AbortController | null>;
  activeRequestIdRef: MutableRefObject<number>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setFetchProgress: Dispatch<SetStateAction<PeerFetchProgressState>>;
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
}

export function usePeerBatchActions({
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
}: UsePeerBatchActionsParams) {
  const handleFetchPeerList = useCallback(
    async (params: {
      tickers: string[];
      listId?: string | null;
      listName?: string | null;
      tokenOverride?: string | null;
    }) => {
      const uniqueTickers = Array.from(new Set(params.tickers));
      if (uniqueTickers.length === 0) return;

      const listLabel = params.listName?.trim() || 'peer group';
      const effectiveToken =
        params.tokenOverride !== undefined
          ? params.tokenOverride
          : await resolveActiveAdminToken();

      const queueTickers = uniqueTickers.filter((t) => !localCacheByTickerRef.current[t]);

      if (queueTickers.length === 0) {
        setPeerImportNotice({
          kind: 'success',
          message: `All ${uniqueTickers.length} ${
            uniqueTickers.length === 1 ? 'stock' : 'stocks'
          } in "${listLabel}" are already fetched — click Open to study.`,
        });
        return;
      }

      await runPeerBatchQueue({
        queueTickers,
        listId: params.listId,
        listName: params.listName,
        listLabel,
        token: effectiveToken,
        verb: 'Fetching',
        pacingPrefix: 'Polite delay before fetching',
        buildRequest: (ticker) => ({
          url: '/api/peer',
          body: { ticker, range: '5y', refresh: false },
        }),
        isCachedResult: (payload) => payload.fromCache === true,
        formatSuccessMessage: (count, label) =>
          `Fetched ${count} ${count === 1 ? 'stock' : 'stocks'} for "${label}" — click Open to start your study.`,
        formatPartialMessage: (successCount, totalCount, label, failedCount, failedSummary) =>
          `Fetched ${successCount} of ${totalCount} stocks for "${label}" (${failedCount} failed: ${failedSummary}).`,
        formatUnauthorizedReason: (err, label) =>
          err ||
          `Admin access is required to fetch uncached stocks in "${label}" from Screener.in and live price feeds.`,
        onUnauthorized: (remainingTickers, reason) => {
          setAdminModal({
            open: true,
            reason,
            pendingAction: (freshToken) => {
              void handleFetchPeerList({
                ...params,
                tickers: remainingTickers,
                tokenOverride: freshToken,
              });
            },
          });
        },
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
        refreshAdminStatusFromServer,
      });
    },
    [
      abortControllerRef,
      activeRequestIdRef,
      localCacheByTickerRef,
      peersRef,
      resolveActiveAdminToken,
      refreshAdminStatusFromServer,
      setValidationError,
      setPeerImportNotice,
      setFetchProgress,
      setAdminModal,
      setCachedPeersByTicker,
      setLocalCacheStatus,
      setPeers,
    ],
  );

  const executeRefetchPeerList = useCallback(
    async (
      params: { tickers: string[]; listId?: string | null; listName?: string | null },
      token: string,
    ) => {
      const queueTickers = Array.from(new Set(params.tickers));
      if (queueTickers.length === 0) return;

      const listLabel = params.listName?.trim() || 'peer group';

      await runPeerBatchQueue({
        queueTickers,
        listId: params.listId,
        listName: params.listName,
        listLabel,
        token,
        verb: 'Refetching',
        pacingPrefix: 'Polite delay before refetching',
        buildRequest: (ticker) => ({
          url: `/api/stocks/${encodeURIComponent(ticker)}/refetch`,
          body: { scope: 'all', range: '5y' },
        }),
        isCachedResult: (payload) => payload.skippedCooldown === true,
        formatSuccessMessage: (count, label) =>
          `Refetched fundamentals & prices for ${count} ${
            count === 1 ? 'stock' : 'stocks'
          } in "${label}" and saved to shared DB.`,
        formatPartialMessage: (successCount, totalCount, label, failedCount, failedSummary) =>
          `Refetched ${successCount} of ${totalCount} stocks for "${label}" (${failedCount} failed: ${failedSummary}).`,
        formatUnauthorizedReason: (err, label) =>
          err || `Admin session expired. Sign in again to refetch "${label}".`,
        onUnauthorized: (remainingTickers, reason) => {
          setAdminTokenState(null);
          setAdminStatus((prev) => ({ ...prev, authenticated: false }));
          setAdminModal({
            open: true,
            reason,
            pendingAction: (freshToken) => {
              void executeRefetchPeerList(
                { ...params, tickers: remainingTickers },
                freshToken,
              );
            },
          });
        },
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
        refreshAdminStatusFromServer,
      });
    },
    [
      abortControllerRef,
      activeRequestIdRef,
      localCacheByTickerRef,
      peersRef,
      setAdminTokenState,
      setAdminStatus,
      setAdminModal,
      setValidationError,
      setPeerImportNotice,
      setFetchProgress,
      setCachedPeersByTicker,
      setLocalCacheStatus,
      setPeers,
      refreshAdminStatusFromServer,
    ],
  );

  const handleRefetchPeerList = useCallback(
    (params: { tickers: string[]; listId?: string | null; listName?: string | null }) => {
      const listLabel = params.listName?.trim() || 'this peer list';
      requireAdminThen(
        `Admin access is required to refetch fundamentals and weekly prices for "${listLabel}".`,
        (token) => {
          void executeRefetchPeerList(params, token);
        },
      );
    },
    [requireAdminThen, executeRefetchPeerList],
  );

  return {
    handleFetchPeerList,
    handleRefetchPeerList,
  };
}
