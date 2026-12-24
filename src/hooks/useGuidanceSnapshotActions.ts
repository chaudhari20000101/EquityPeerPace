import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { normalizeManagementGuidance } from '../utils/guidance.ts';

interface UseGuidanceSnapshotActionsParams {
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  snapshotsByTicker: Record<string, GuidanceArchiveSnapshot[]>;
  setGuidanceByTicker: Dispatch<SetStateAction<Record<string, ManagementGuidance>>>;
  setSnapshotsByTicker: Dispatch<SetStateAction<Record<string, GuidanceArchiveSnapshot[]>>>;
  setExternalImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'error'; message: string } | null>
  >;
  requireAdminThen: (reason: string, action: (token: string) => void) => void;
}

export function useGuidanceSnapshotActions({
  guidanceByTicker,
  credibilityByTicker,
  snapshotsByTicker,
  setGuidanceByTicker,
  setSnapshotsByTicker,
  setExternalImportNotice,
  requireAdminThen,
}: UseGuidanceSnapshotActionsParams) {
  const handleLoadGuidanceSnapshots = useCallback(
    async (ticker: string): Promise<GuidanceArchiveSnapshot[] | null> => {
      try {
        const res = await fetch(`/api/stocks/${encodeURIComponent(ticker)}/guidance/snapshots`);
        if (!res.ok) return null;
        const data = (await res.json()) as { snapshots?: GuidanceArchiveSnapshot[] };
        if (Array.isArray(data.snapshots)) {
          setSnapshotsByTicker((prev) => ({
            ...prev,
            [ticker]: data.snapshots!,
          }));
          return data.snapshots;
        }
      } catch {
        // Non-fatal
      }
      return null;
    },
    [setSnapshotsByTicker],
  );

  const handleRestoreGuidanceSnapshot = useCallback(
    (ticker: string, snapshotId: string) => {
      requireAdminThen(
        `Admin access is required to restore an archived AI guidance snapshot for ${ticker}.`,
        (token) => {
          void (async () => {
            try {
              const res = await fetch(
                `/api/admin/stocks/${encodeURIComponent(ticker)}/guidance/restore/${encodeURIComponent(snapshotId)}`,
                {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${token}` },
                },
              );
              const data = (await res.json()) as {
                guidance?: ManagementGuidance;
                error?: string;
              };
              if (!res.ok || !data.guidance) {
                throw new Error(data.error || 'Failed to restore archived AI snapshot.');
              }
              setGuidanceByTicker((prev) => ({
                ...prev,
                [ticker]: normalizeManagementGuidance(data.guidance!),
              }));
              setExternalImportNotice({
                kind: 'success',
                message: `Restored archived AI guidance snapshot for ${ticker} (manual & document entries preserved).`,
              });
              void handleLoadGuidanceSnapshots(ticker);
            } catch (err) {
              setExternalImportNotice({
                kind: 'error',
                message:
                  err instanceof Error ? err.message : 'Unable to restore guidance snapshot.',
              });
            }
          })();
        },
      );
    },
    [requireAdminThen, handleLoadGuidanceSnapshots, setGuidanceByTicker, setExternalImportNotice],
  );

  const handleExportGuidancePdf = useCallback(
    async (peer: CompanyPeerData): Promise<{ filename: string; snapshotCount: number }> => {
      const freshSnapshots = await handleLoadGuidanceSnapshots(peer.ticker);
      const archivedSnapshots = freshSnapshots ?? snapshotsByTicker[peer.ticker] ?? [];
      const { exportGuidanceToPdf } = await import('../utils/guidancePdfExport.ts');
      const filename = exportGuidanceToPdf({
        peer,
        guidance: guidanceByTicker[peer.ticker] ?? null,
        credibility: credibilityByTicker[peer.ticker] ?? null,
        archivedSnapshots,
      });
      return { filename, snapshotCount: archivedSnapshots.length };
    },
    [handleLoadGuidanceSnapshots, snapshotsByTicker, guidanceByTicker, credibilityByTicker],
  );

  return {
    handleLoadGuidanceSnapshots,
    handleRestoreGuidanceSnapshot,
    handleExportGuidancePdf,
  };
}
