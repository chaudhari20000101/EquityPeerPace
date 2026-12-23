import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceBasis,
  GuidanceCredibilitySummary,
  GuidanceDriverReference,
  GuidanceDriverSector,
  GuidanceFrequency,
  GuidanceMetric,
  GuidanceSourceType,
  GuidanceValueType,
  ManagementGuidance,
} from '../types/financial.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { useGuidanceSectionState } from '../hooks/useGuidanceSectionState.ts';
import { GuidanceReliabilityHeatmap } from './GuidanceReliabilityHeatmap.tsx';
import { GuidanceScorecardMatrix } from './GuidanceScorecardMatrix.tsx';
import { GuidanceDriftChart } from './GuidanceDriftChart.tsx';
import { GuidanceSnapshotsPanel } from './guidance/GuidanceSnapshotsPanel.tsx';
import { GuidanceEntryForm } from './guidance/GuidanceEntryForm.tsx';
import { GuidanceDriverForm } from './guidance/GuidanceDriverForm.tsx';
import { GuidanceRevisionMatrixTab } from './guidance/GuidanceRevisionMatrixTab.tsx';
import {
  GuidanceCredibilityToolbar,
  GuidanceSectionHeader,
} from './guidance/GuidanceHeaderBar.tsx';
import { GuidanceRangesTableTab } from './guidance/GuidanceRangesTableTab.tsx';
import { GuidanceDriversTab } from './guidance/GuidanceDriversTab.tsx';
import { GuidanceCommentaryFooter } from './guidance/GuidanceCommentaryFooter.tsx';
import {
  GuidanceAlerts,
  GuidanceCardsGrid,
  GuidanceWorkbenchTabBar,
} from './guidance/GuidanceWorkbenchChrome.tsx';

export interface NewGuidanceEntryInput {
  metric: GuidanceMetric;
  frequency: GuidanceFrequency;
  periodLabel: string;
  valueType: GuidanceValueType;
  guidanceBasis: GuidanceBasis;
  derivationBasis?: string;
  low: number;
  mid: number;
  high: number;
  rawPhrase?: string;
  asOfQuarter: string;
  reportedDate: string;
  speaker: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceTitle: string;
  sourceUrl?: string;
  quote: string;
  derivedFromDriverIds: string[];
}

export interface NewGuidanceDriverInput {
  sectorType: GuidanceDriverSector;
  driverName: string;
  guidedRangeText: string;
  targetMetrics: GuidanceMetric[];
  derivationNote: string;
  speaker: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceDate: string;
  sourceTitle: string;
  sourceUrl?: string;
}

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

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
            <GuidanceCredibilityToolbar
              activePeer={activePeer}
              activeGuidance={activeGuidance}
              activeCredibility={activeCredibility}
              isFetching={isFetching}
              errorMsg={errorMsg}
              showSnapshotsPanel={state.showSnapshotsPanel}
              archivedSnapshotCount={archivedSnapshots.length}
              hasLoadSnapshots={Boolean(onLoadSnapshots)}
              exportingPdf={state.exportingPdf}
              fileInputRef={state.fileInputRef}
              onFetchGuidance={onFetchGuidance}
              onToggleSnapshotsPanel={state.handleToggleSnapshotsPanel}
              onOpenExternalPrompt={onOpenExternalPrompt}
              onToggleAddRangeForm={state.handleToggleAddRangeForm}
              onToggleAddDriverForm={state.handleToggleAddDriverForm}
              onExportPdf={state.handleExportPdf}
              onExportGuidanceJson={onExportGuidanceJson}
              onFileImport={state.handleFileImport}
            />

            {state.showSnapshotsPanel && (
              <GuidanceSnapshotsPanel
                ticker={activePeer.ticker}
                archivedSnapshots={archivedSnapshots}
                isAdmin={isAdmin}
                onRestoreSnapshot={onRestoreSnapshot}
              />
            )}

            {state.activeHeatmap && (
              <GuidanceReliabilityHeatmap
                ticker={activePeer.ticker}
                heatmap={state.activeHeatmap}
                onOpenTrail={(entryId) => onOpenGuidanceTrail(activePeer.ticker, entryId)}
                onLogQuarterCell={state.handleLogQuarterCell}
              />
            )}

            {state.activeDrift && (
              <GuidanceDriftChart
                ticker={activePeer.ticker}
                drift={state.activeDrift}
                onLogQuarterCell={state.handleLogQuarterCell}
              />
            )}

            <GuidanceAlerts
              ticker={activePeer.ticker}
              errorMsg={errorMsg}
              activeNotice={activeNotice}
              onOpenExternalPrompt={onOpenExternalPrompt}
              onDismissNotice={() => {
                state.setImportNotice(null);
                onDismissExternalNotice?.();
              }}
            />

            {state.showAddRangeForm && (
              <GuidanceEntryForm
                activePeer={activePeer}
                drivers={drivers}
                periodSuggestions={state.periodSuggestions}
                prefill={state.rangePrefill}
                onSubmit={state.handleRangeSubmit}
                onClose={() => {
                  state.setShowAddRangeForm(false);
                  state.setRangePrefill(null);
                }}
              />
            )}

            {state.showAddDriverForm && (
              <GuidanceDriverForm
                activePeer={activePeer}
                onSubmit={state.handleDriverSubmit}
                onClose={() => state.setShowAddDriverForm(false)}
              />
            )}

            <GuidanceWorkbenchTabBar
              activeTab={state.activeTab}
              entriesCount={state.entries.length}
              driversCount={drivers.length}
              onSelectTab={state.setActiveTab}
            />

            {state.activeTab === 'ranges' && (
              <GuidanceRangesTableTab
                activePeer={activePeer}
                entries={state.entries}
                basisFilter={state.basisFilter}
                onBasisFilterChange={state.setBasisFilter}
                onOpenGuidanceTrail={onOpenGuidanceTrail}
                onDeleteGuidanceEntry={onDeleteGuidanceEntry}
              />
            )}

            {state.activeTab === 'drivers' && (
              <GuidanceDriversTab
                ticker={activePeer.ticker}
                drivers={drivers}
                onDeleteGuidanceDriver={onDeleteGuidanceDriver}
              />
            )}

            {state.activeTab === 'revisions' && (
              <GuidanceRevisionMatrixTab
                ticker={activePeer.ticker}
                entries={state.entries}
                revisionMatrixColumns={state.revisionMatrixColumns}
                onOpenGuidanceTrail={onOpenGuidanceTrail}
              />
            )}

            {activeGuidance && <GuidanceCommentaryFooter guidance={activeGuidance} />}
          </div>
        </>
      )}
    </section>
  );
}
