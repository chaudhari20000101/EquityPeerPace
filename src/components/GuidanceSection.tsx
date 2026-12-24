import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  GuidanceDriverReference,
  ManagementGuidance,
} from '../types/financial.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { useGuidanceSectionState } from '../hooks/useGuidanceSectionState.ts';
import { GuidanceScorecardMatrix } from './GuidanceScorecardMatrix.tsx';
import { GuidanceSectionHeader } from './guidance/GuidanceHeaderBar.tsx';
import { GuidanceCardsGrid } from './guidance/GuidanceWorkbenchChrome.tsx';
import { GuidanceWorkbenchBody } from './guidance/GuidanceWorkbenchBody.tsx';
import type {
  NewGuidanceDriverInput,
  NewGuidanceEntryInput,
} from './guidance/guidanceInputTypes.ts';

export type { NewGuidanceDriverInput, NewGuidanceEntryInput };

interface GuidanceSectionProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  guidanceLoading: Record<string, boolean>;
  guidanceErrors: Record<string, string>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
  onFetchGuidance: (peer: CompanyPeerData, refresh?: boolean) => void;
  onAddGuidanceEntry: (peer: CompanyPeerData, input: NewGuidanceEntryInput) => void;
  onDeleteGuidanceEntry: (ticker: string, entryId: string) => void;
  onAddGuidanceDriver: (peer: CompanyPeerData, input: NewGuidanceDriverInput) => void;
  onDeleteGuidanceDriver: (ticker: string, driverId: string) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  onExportGuidanceJson: () => void;
  onExportGuidancePdf?: (
    peer: CompanyPeerData,
  ) => Promise<{ filename: string; snapshotCount: number } | void> | void;
  onImportGuidanceJson: (rawJsonText: string) => { importedCount: number };
  onOpenExternalPrompt: (ticker?: string, reason?: string) => void;
  externalNotice?: { kind: 'success' | 'error'; message: string } | null;
  onDismissExternalNotice?: () => void;
  archivedSnapshots?: GuidanceArchiveSnapshot[];
  onLoadSnapshots?: (ticker: string) => void;
  onRestoreSnapshot?: (ticker: string, snapshotId: string) => void;
  isAdmin?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function GuidanceSection({
  peers,
  guidanceByTicker,
  credibilityByTicker,
  guidanceLoading,
  guidanceErrors,
  focalTicker,
  onFocusPeer,
  onFetchGuidance,
  onAddGuidanceEntry,
  onDeleteGuidanceEntry,
  onAddGuidanceDriver,
  onDeleteGuidanceDriver,
  onOpenGuidanceTrail,
  onExportGuidanceJson,
  onExportGuidancePdf,
  onImportGuidanceJson,
  onOpenExternalPrompt,
  externalNotice,
  onDismissExternalNotice,
  archivedSnapshots = [],
  onLoadSnapshots,
  onRestoreSnapshot,
  isAdmin = false,
  isCollapsed = false,
  onToggleCollapse,
}: GuidanceSectionProps) {
  const { isDark } = useTheme();
  const activePeer = peers.find((p) => p.ticker === focalTicker) ?? peers[0] ?? null;
  const activeGuidance = activePeer ? guidanceByTicker[activePeer.ticker] ?? null : null;
  const activeCredibility = activePeer ? credibilityByTicker[activePeer.ticker] ?? null : null;
  const isFetching = activePeer ? Boolean(guidanceLoading[activePeer.ticker]) : false;
  const errorMsg = activePeer ? guidanceErrors[activePeer.ticker] ?? null : null;
  const drivers: GuidanceDriverReference[] = activeGuidance?.drivers ?? [];

  const state = useGuidanceSectionState({
    peers,
    activePeer,
    guidanceByTicker,
    activeGuidance,
    activeCredibility,
    archivedSnapshots,
    onAddGuidanceEntry,
    onAddGuidanceDriver,
    onExportGuidancePdf,
    onImportGuidanceJson,
    onLoadSnapshots,
  });

  if (!activePeer) return null;

  const activeNotice = state.importNotice ?? externalNotice ?? null;

  return (
    <section
      id="guidance"
      aria-label="Management guidance range tracker and revision workbench"
      className="space-y-4 scroll-mt-28"
    >
      <GuidanceSectionHeader
        peers={peers}
        guidanceByTicker={guidanceByTicker}
        isCollapsed={isCollapsed}
        overviewMode={state.overviewMode}
        onToggleCollapse={onToggleCollapse}
        onOverviewModeChange={state.setOverviewMode}
      />

      {!isCollapsed && (
        <>
          {state.overviewMode === 'scorecard' ? (
            <GuidanceScorecardMatrix
              peers={peers}
              guidanceByTicker={guidanceByTicker}
              focalTicker={activePeer.ticker}
              onFocusPeer={onFocusPeer}
              onOpenGuidanceTrail={onOpenGuidanceTrail}
            />
          ) : (
            <GuidanceCardsGrid
              peers={peers}
              activeTicker={activePeer.ticker}
              guidanceByTicker={guidanceByTicker}
              heatmapByTicker={state.heatmapByTicker}
              isDark={isDark}
              onFocusPeer={onFocusPeer}
            />
          )}

          <GuidanceWorkbenchBody
            activePeer={activePeer}
            activeGuidance={activeGuidance}
            activeCredibility={activeCredibility}
            drivers={drivers}
            isFetching={isFetching}
            errorMsg={errorMsg}
            activeNotice={activeNotice}
            archivedSnapshots={archivedSnapshots}
            isAdmin={isAdmin}
            state={state}
            onFetchGuidance={onFetchGuidance}
            onDeleteGuidanceEntry={onDeleteGuidanceEntry}
            onDeleteGuidanceDriver={onDeleteGuidanceDriver}
            onOpenGuidanceTrail={onOpenGuidanceTrail}
            onExportGuidanceJson={onExportGuidanceJson}
            onOpenExternalPrompt={onOpenExternalPrompt}
            onDismissExternalNotice={onDismissExternalNotice}
            onLoadSnapshots={onLoadSnapshots}
            onRestoreSnapshot={onRestoreSnapshot}
          />
        </>
      )}
    </section>
  );
}
