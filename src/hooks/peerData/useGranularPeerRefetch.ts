import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  ManagementGuidance,
  PeerFetchError,
  PeerFetchProgressState,
  RefetchScope,
} from '../../types/financial.ts';
import { normalizeManagementGuidance } from '../../utils/guidance.ts';
import { IDLE_PROGRESS_STATE } from '../../utils/appWorkspaceHelpers.ts';
import {
  buildRefetchCompletionNotice,
  refetchSingleTickerFromServer,
} from './granularRefetchRequest.ts';
import {
  createInitialProgressState,
  persistPeerToCacheAndDb,
  REFETCH_SCOPE_ACTION_LABELS,
  REFETCH_SCOPE_LABELS,
  upsertOrderedPeer,
  waitWithPacing,
} from './peerLoaderHelpers.ts';

interface UseGranularPeerRefetchParams {
  tickers: string[];
  abortControllerRef: MutableRefObject<AbortController | null>;
  activeRequestIdRef: MutableRefObject<number>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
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
  setAdminTokenState: (nextToken: string | null) => void;
  setAdminStatus: Dispatch<SetStateAction<AdminAuthStatus>>;
  setAdminModal: Dispatch<
    SetStateAction<{
      open: boolean;
      reason: string | null;
      pendingAction: ((token: string) => void) | null;
    }>
  >;
  requireAdminThen: (reason: string, action: (token: string) => void) => void;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
  handleLoadGuidanceSnapshots: (ticker: string) => Promise<GuidanceArchiveSnapshot[] | null>;
}

export function useGranularPeerRefetch({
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
}: UseGranularPeerRefetchParams) {
  const executeGranularRefetch = useCallback(
    async (scope: RefetchScope, token: string) => {
      if (tickers.length < 1) {
        setValidationError('Enter at least 1 company ticker to refetch data.');
        return;
      }

      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const queueTickers =
        scope === 'guidance' ? peersRef.current.map((p) => p.ticker) : [...tickers];

      if (queueTickers.length === 0) {
        setValidationError('Load at least 1 stock before refetching guidance.');
        return;
      }

      setValidationError(null);
      setIsLauncherOpen(false);
      setIsLoadingPeers(true);
      setRefetchingScope(scope);
      setFetchProgress(
        createInitialProgressState(
          queueTickers,
          `Refetching ${REFETCH_SCOPE_LABELS[scope]} for ${queueTickers[0]} (1 of ${queueTickers.length})…`,
        ),
      );

      const warnings: string[] = [];
      let updatedCount = 0;
      let archivedCount = 0;

      try {
        for (let i = 0; i < queueTickers.length; i++) {
          if (reqId !== activeRequestIdRef.current || controller.signal.aborted) return;
          const ticker = queueTickers[i];

          setFetchProgress((prev) => ({
            ...prev,
            currentTicker: ticker,
            phase: 'fetching',
            pacingRemainingMs: 0,
            statusMessage: `Refetching ${REFETCH_SCOPE_LABELS[scope]} for ${ticker} (${i + 1} of ${queueTickers.length})…`,
            itemStatus: { ...prev.itemStatus, [ticker]: 'fetching' },
          }));

          try {
            const peerObj = peersRef.current.find((p) => p.ticker === ticker);
            const { status, ok, payload } = await refetchSingleTickerFromServer({
              ticker,
              scope,
              token,
              peerObj,
              signal: controller.signal,
            });

            if (reqId !== activeRequestIdRef.current || controller.signal.aborted) return;

            if (status === 401 && payload.requiresAdmin) {
              setAdminTokenState(null);
              setAdminStatus((prev) => ({ ...prev, authenticated: false }));
              setAdminModal({
                open: true,
                reason: payload.error || 'Admin session expired. Sign in again to refetch.',
                pendingAction: (freshToken) => void executeGranularRefetch(scope, freshToken),
              });
              return;
            }

            if (!ok) {
              const msg = payload.error || `Failed to refetch ${scope} for ${ticker}.`;
              if (scope === 'guidance') {
                setGuidanceErrors((prev) => ({ ...prev, [ticker]: msg }));
              } else {
                setFetchErrors((prev) => [
                  ...prev.filter((e) => e.ticker !== ticker),
                  { ticker, message: msg, rateLimited: payload.rateLimited || status === 429 },
                ]);
              }
              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
              }));
            } else {
              updatedCount++;
              if (payload.warning) warnings.push(payload.warning);

              if (payload.peer) {
                persistPeerToCacheAndDb({
                  peer: payload.peer,
                  localCacheByTickerRef,
                  setCachedPeersByTicker,
                });
                upsertOrderedPeer({
                  ticker,
                  peer: payload.peer,
                  targetOrder: tickers,
                  peersRef,
                  setPeers,
                });
                setFetchErrors((prev) => prev.filter((e) => e.ticker !== ticker));
              }

              if (payload.guidance) {
                const normalized = normalizeManagementGuidance(payload.guidance);
                setGuidanceByTicker((prev) => ({ ...prev, [ticker]: normalized }));
                setGuidanceErrors((prev) => {
                  const next = { ...prev };
                  delete next[ticker];
                  return next;
                });
                if (payload.archivedSnapshot) archivedCount++;
                void handleLoadGuidanceSnapshots(ticker);
              }

              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: {
                  ...prev.itemStatus,
                  [ticker]: payload.skippedCooldown ? 'cached' : 'done',
                },
              }));
            }
          } catch (err) {
            if (controller.signal.aborted || reqId !== activeRequestIdRef.current) return;
            const msg =
              err instanceof Error ? err.message : `Failed to refetch ${scope} for ${ticker}.`;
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

          if (i < queueTickers.length - 1) {
            const okWait = await waitWithPacing({
              nextTicker: queueTickers[i + 1],
              messagePrefix: 'Polite delay before refetching',
              signal: controller.signal,
              reqId,
              activeRequestIdRef,
              setFetchProgress,
            });
            if (!okWait) return;
          }
        }

        if (reqId === activeRequestIdRef.current) {
          const notice = buildRefetchCompletionNotice({
            scope,
            scopeLabel: REFETCH_SCOPE_LABELS[scope],
            warnings,
            updatedCount,
            archivedCount,
          });
          if (notice) setPeerImportNotice(notice);
          void refreshAdminStatusFromServer(token);
        }
      } finally {
        if (reqId === activeRequestIdRef.current) {
          setIsLoadingPeers(false);
          setRefetchingScope(null);
          setFetchProgress(IDLE_PROGRESS_STATE);
        }
      }
    },
    [
      tickers,
      abortControllerRef,
      activeRequestIdRef,
      peersRef,
      localCacheByTickerRef,
      setValidationError,
      setIsLauncherOpen,
      setIsLoadingPeers,
      setRefetchingScope,
      setFetchProgress,
      setAdminTokenState,
      setAdminStatus,
      setAdminModal,
      setGuidanceErrors,
      setFetchErrors,
      setCachedPeersByTicker,
      setPeers,
      setGuidanceByTicker,
      setPeerImportNotice,
      handleLoadGuidanceSnapshots,
      refreshAdminStatusFromServer,
    ],
  );

  const handleGranularRefetch = useCallback(
    (scope: RefetchScope) => {
      requireAdminThen(
        `Admin access is required to ${REFETCH_SCOPE_ACTION_LABELS[scope]}.`,
        (token) => {
          void executeGranularRefetch(scope, token);
        },
      );
    },
    [requireAdminThen, executeGranularRefetch],
  );

  return { handleGranularRefetch };
}
