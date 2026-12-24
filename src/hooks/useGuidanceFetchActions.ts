import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { getLatestTtmBaseline } from '../utils/valuation.ts';
import { mergeManagementGuidance, normalizeManagementGuidance } from '../utils/guidance.ts';
import { extractRecentQuartersForApi, getLatestFyLabel } from '../utils/appWorkspaceHelpers.ts';
import { useGuidanceSnapshotActions } from './useGuidanceSnapshotActions.ts';

interface UseGuidanceFetchActionsParams {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  snapshotsByTicker: Record<string, GuidanceArchiveSnapshot[]>;
  adminTokenRef: MutableRefObject<string | null>;
  setGuidanceByTicker: Dispatch<SetStateAction<Record<string, ManagementGuidance>>>;
  setGuidanceLoading: Dispatch<SetStateAction<Record<string, boolean>>>;
  setGuidanceErrors: Dispatch<SetStateAction<Record<string, string>>>;
  setSnapshotsByTicker: Dispatch<SetStateAction<Record<string, GuidanceArchiveSnapshot[]>>>;
  setExternalPromptModal: Dispatch<
    SetStateAction<{
      open: boolean;
      ticker: string | null;
      scope: 'single' | 'batch';
      apiErrorReason: string | null;
    }>
  >;
  setExternalImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'error'; message: string } | null>
  >;
  setAdminModal: Dispatch<
    SetStateAction<{
      open: boolean;
      reason: string | null;
      pendingAction: ((token: string) => void) | null;
    }>
  >;
  requireAdminThen: (reason: string, action: (token: string) => void) => void;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
}

export function useGuidanceFetchActions({
  peers,
  focalTicker,
  guidanceByTicker,
  credibilityByTicker,
  snapshotsByTicker,
  adminTokenRef,
  setGuidanceByTicker,
  setGuidanceLoading,
  setGuidanceErrors,
  setSnapshotsByTicker,
  setExternalPromptModal,
  setExternalImportNotice,
  setAdminModal,
  requireAdminThen,
  refreshAdminStatusFromServer,
}: UseGuidanceFetchActionsParams) {
  const {
    handleLoadGuidanceSnapshots,
    handleRestoreGuidanceSnapshot,
    handleExportGuidancePdf,
  } = useGuidanceSnapshotActions({
    guidanceByTicker,
    credibilityByTicker,
    snapshotsByTicker,
    setGuidanceByTicker,
    setSnapshotsByTicker,
    setExternalImportNotice,
    requireAdminThen,
  });

  const handleOpenExternalPrompt = useCallback(
    (ticker?: string, reason?: string, scope: 'single' | 'batch' = 'single') => {
      setExternalPromptModal({
        open: true,
        ticker: ticker ?? focalTicker ?? peers[0]?.ticker ?? null,
        scope,
        apiErrorReason: reason ?? null,
      });
    },
    [focalTicker, peers, setExternalPromptModal],
  );

  const handleFetchGuidance = useCallback(
    async (
      peer: CompanyPeerData,
      refresh = false,
      autoOpenOnError = true,
      tokenOverride?: string | null,
    ): Promise<{ ok: boolean; error?: string; requiresAdmin?: boolean }> => {
      const effectiveToken =
        tokenOverride !== undefined ? tokenOverride : adminTokenRef.current;

      setGuidanceLoading((prev) => ({ ...prev, [peer.ticker]: true }));
      setGuidanceErrors((prev) => {
        const next = { ...prev };
        delete next[peer.ticker];
        return next;
      });

      const baseline = getLatestTtmBaseline(peer);
      const recentQuarters = extractRecentQuartersForApi(peer);
      const latestFyLabel = getLatestFyLabel(peer);

      try {
        const headers: HeadersInit = { 'Content-Type': 'application/json' };
        if (effectiveToken) {
          headers.Authorization = `Bearer ${effectiveToken}`;
        }

        const res = await fetch('/api/guidance', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            ticker: peer.ticker,
            companyName: peer.companyName,
            ttmSalesCr: baseline.sales,
            ttmOpmPct: baseline.opmPct,
            ttmNetProfitCr: baseline.netProfit,
            ttmEps: baseline.eps,
            latestPrice: peer.latestPrice,
            recentQuarters,
            latestFyLabel,
            refresh,
          }),
        });

        const data = (await res.json()) as ManagementGuidance & {
          error?: string;
          requiresAdmin?: boolean;
        };

        if (res.status === 401 && data.requiresAdmin) {
          setAdminModal({
            open: true,
            reason:
              data.error ||
              `Admin access is required to ${refresh ? 'refetch' : 'extract'} AI guidance for ${peer.ticker}.`,
            pendingAction: (freshToken) => {
              void handleFetchGuidance(peer, refresh, autoOpenOnError, freshToken);
            },
          });
          return { ok: false, error: data.error, requiresAdmin: true };
        }

        if (!res.ok) {
          throw new Error(data.error || `Guidance extraction failed (HTTP ${res.status}).`);
        }

        const normalized = normalizeManagementGuidance(data);
        setGuidanceByTicker((prev) => ({
          ...prev,
          [peer.ticker]: refresh
            ? normalized
            : mergeManagementGuidance(prev[peer.ticker], normalized),
        }));
        void handleLoadGuidanceSnapshots(peer.ticker);
        void refreshAdminStatusFromServer(effectiveToken);
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to extract management guidance right now.';
        setGuidanceErrors((prev) => ({ ...prev, [peer.ticker]: msg }));
        if (autoOpenOnError) {
          setExternalPromptModal({
            open: true,
            ticker: peer.ticker,
            scope: 'single',
            apiErrorReason: msg,
          });
        }
        return { ok: false, error: msg };
      } finally {
        setGuidanceLoading((prev) => ({ ...prev, [peer.ticker]: false }));
      }
    },
    [
      adminTokenRef,
      setGuidanceLoading,
      setGuidanceErrors,
      setAdminModal,
      setGuidanceByTicker,
      setExternalPromptModal,
      handleLoadGuidanceSnapshots,
      refreshAdminStatusFromServer,
    ],
  );



  const handleExtractAllGuidance = useCallback(async () => {
    let firstFailure: { ticker: string; error: string } | null = null;
    let failedCount = 0;

    for (let i = 0; i < peers.length; i += 2) {
      const batch = peers.slice(i, i + 2);
      const results = await Promise.all(
        batch.map(async (p) => ({
          ticker: p.ticker,
          res: await handleFetchGuidance(p, false, false),
        })),
      );
      if (results.some((item) => item.res.requiresAdmin)) {
        return;
      }
      for (const item of results) {
        if (!item.res.ok) {
          failedCount++;
          if (!firstFailure) {
            firstFailure = {
              ticker: item.ticker,
              error: item.res.error || 'Live guidance API unavailable.',
            };
          }
        }
      }
    }

    if (firstFailure) {
      setExternalPromptModal({
        open: true,
        ticker: firstFailure.ticker,
        scope: failedCount > 1 && peers.length > 1 ? 'batch' : 'single',
        apiErrorReason: firstFailure.error,
      });
    }
  }, [peers, handleFetchGuidance, setExternalPromptModal]);



  return {
    handleLoadGuidanceSnapshots,
    handleOpenExternalPrompt,
    handleFetchGuidance,
    handleRestoreGuidanceSnapshot,
    handleExtractAllGuidance,
    handleExportGuidancePdf,
  };
}
