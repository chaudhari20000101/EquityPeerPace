import { Suspense, lazy } from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  ManagementGuidance,
  MetricKey,
  ProjectedPeriodColumn,
  SavedChartLayout,
  StudySectionId,
  TimeframeRange,
} from '../../types/financial.ts';
import type { PeerMatrixTab } from '../PeerComparisonMatrix.tsx';
import type {
  NewGuidanceDriverInput,
  NewGuidanceEntryInput,
} from '../GuidanceSection.tsx';
import type { StockThesisNote, ThesisNotesMap } from '../../utils/researchThesis.ts';
import type { RadarMatrixPillarWeights } from '../../utils/peerRadarMatrix.ts';

const MultiPaneCharts = lazy(() =>
  import('../MultiPaneCharts.tsx').then((m) => ({ default: m.MultiPaneCharts })),
);
const PeerComparisonMatrix = lazy(() =>
  import('../PeerComparisonMatrix.tsx').then((m) => ({ default: m.PeerComparisonMatrix })),
);
const GuidanceSection = lazy(() =>
  import('../GuidanceSection.tsx').then((m) => ({ default: m.GuidanceSection })),
);
const ScreenerTables = lazy(() =>
  import('../ScreenerTables.tsx').then((m) => ({ default: m.ScreenerTables })),
);

function SectionLoadingFallback({ id, label }: { id: string; label: string }) {
  return (
    <section
      id={id}
      role="status"
      aria-live="polite"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-12 text-center text-xs text-slate-500 dark:text-slate-400"
    >
      {label}
    </section>
  );
}

interface ActiveStudyWorkspaceProps {
  peers: CompanyPeerData[];
  panes: ChartPaneConfig[];
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagDays: number;
  focalTicker: string | null;
  activeSoloTicker: string | null;
  hiddenTickers: Set<string>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  guidanceLoading: Record<string, boolean>;
  guidanceErrors: Record<string, string>;
  showGuidanceOverlay: boolean;
  onToggleGuidanceOverlay: () => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  onTogglePeerVisibility: (ticker: string) => void;
  onSelectSolo: (ticker: string | null) => void;
  onPaneMetricChange: (paneId: string, metric: MetricKey) => void;
  onAddPane: () => void;
  onRemovePane: (paneId: string) => void;
  onMovePane: (paneId: string, direction: 'up' | 'down') => void;
  onReorderPanes: (fromIdx: number, toIdx: number) => void;
  isDefaultPanes: boolean;
  onResetDefaultPanes: () => void;
  customMetrics: CustomFormulaMetric[];
  onSaveCustomMetric: (metric: CustomFormulaMetric) => void;
  onDeleteCustomMetric: (key: CustomFormulaMetric['key']) => void;
  onAddPaneWithMetric: (metric: MetricKey) => void;
  savedLayouts: SavedChartLayout[];
  onApplyLayout: (layout: SavedChartLayout) => void;
  onSaveLayout: (name: string) => void;
  onDeleteLayout: (id: string) => void;
  onFocusPeer: (ticker: string) => void;
  thesisNotes: ThesisNotesMap;
  notesSyncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onUpdateThesisNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearThesisNote: (ticker: string) => void;
  radarWeights: RadarMatrixPillarWeights;
  onChangeRadarWeights: (next: RadarMatrixPillarWeights) => void;
  requestedPeerMatrixTab: { tab: PeerMatrixTab; nonce: number } | null;
  onActivePeerMatrixTabChange?: (tab: PeerMatrixTab) => void;
  onFetchGuidance: (peer: CompanyPeerData, refresh?: boolean) => void;
  onAddGuidanceEntry: (peer: CompanyPeerData, input: NewGuidanceEntryInput) => void;
  onDeleteGuidanceEntry: (ticker: string, entryId: string) => void;
  onAddGuidanceDriver: (peer: CompanyPeerData, input: NewGuidanceDriverInput) => void;
  onDeleteGuidanceDriver: (ticker: string, driverId: string) => void;
  onExportGuidanceJson: () => void;
  onExportGuidancePdf?: (
    peer: CompanyPeerData,
  ) => Promise<{ filename: string; snapshotCount: number } | void> | void;
  onImportGuidanceJson: (rawJsonText: string) => { importedCount: number };
  onOpenExternalPrompt: (ticker?: string, reason?: string) => void;
  externalImportNotice: { kind: 'success' | 'error'; message: string } | null;
  onDismissExternalNotice: () => void;
  archivedSnapshots: GuidanceArchiveSnapshot[];
  onLoadSnapshots: (ticker: string) => void;
  onRestoreSnapshot: (ticker: string, snapshotId: string) => void;
  isAdmin: boolean;
  projectedColumnsByTicker: Record<string, ProjectedPeriodColumn[]>;
  collapsedSections: Partial<Record<StudySectionId, boolean>>;
  onToggleSectionCollapse: (sectionId: StudySectionId) => void;
}

export function ActiveStudyWorkspace({
  peers,
  panes,
  timeframe,
  fairComparison,
  multiYAxis,
  reportingLagDays,
  focalTicker,
  activeSoloTicker,
  hiddenTickers,
  guidanceByTicker,
  credibilityByTicker,
  guidanceLoading,
  guidanceErrors,
  showGuidanceOverlay,
  onToggleGuidanceOverlay,
  onOpenGuidanceTrail,
  onTogglePeerVisibility,
  onSelectSolo,
  onPaneMetricChange,
  onAddPane,
  onRemovePane,
  onMovePane,
  onReorderPanes,
  isDefaultPanes,
  onResetDefaultPanes,
  customMetrics,
  onSaveCustomMetric,
  onDeleteCustomMetric,
  onAddPaneWithMetric,
  savedLayouts,
  onApplyLayout,
  onSaveLayout,
  onDeleteLayout,
  onFocusPeer,
  thesisNotes,
  notesSyncStatus,
  onUpdateThesisNote,
  onClearThesisNote,
  radarWeights,
  onChangeRadarWeights,
  requestedPeerMatrixTab,
  onActivePeerMatrixTabChange,
  onFetchGuidance,
  onAddGuidanceEntry,
  onDeleteGuidanceEntry,
  onAddGuidanceDriver,
  onDeleteGuidanceDriver,
  onExportGuidanceJson,
  onExportGuidancePdf,
  onImportGuidanceJson,
  onOpenExternalPrompt,
  externalImportNotice,
  onDismissExternalNotice,
  archivedSnapshots,
  onLoadSnapshots,
  onRestoreSnapshot,
  isAdmin,
  projectedColumnsByTicker,
  collapsedSections,
  onToggleSectionCollapse,
}: ActiveStudyWorkspaceProps) {
  return (
    <>
      <div className="w-full px-2 sm:px-3 lg:px-4" data-testid="charts-full-width-container">
        <Suspense fallback={<SectionLoadingFallback id="charts" label="Loading charts…" />}>
          <MultiPaneCharts
            peers={peers}
            panes={panes}
            timeframe={timeframe}
            fairComparison={fairComparison}
            multiYAxis={multiYAxis}
            reportingLagDays={reportingLagDays}
            focalTicker={focalTicker}
            soloTicker={activeSoloTicker}
            hiddenTickers={hiddenTickers}
            guidanceByTicker={guidanceByTicker}
            showGuidanceOverlay={showGuidanceOverlay}
            onToggleGuidanceOverlay={onToggleGuidanceOverlay}
            onOpenGuidanceTrail={onOpenGuidanceTrail}
            onTogglePeerVisibility={onTogglePeerVisibility}
            onSelectSolo={onSelectSolo}
            onSelectFocalTicker={onFocusPeer}
            onPaneMetricChange={onPaneMetricChange}
            onAddPane={onAddPane}
            onRemovePane={onRemovePane}
            onMovePane={onMovePane}
            onReorderPanes={onReorderPanes}
            isDefaultPanes={isDefaultPanes}
            onResetDefaultPanes={onResetDefaultPanes}
            customMetrics={customMetrics}
            onSaveCustomMetric={onSaveCustomMetric}
            onDeleteCustomMetric={onDeleteCustomMetric}
            onAddPaneWithMetric={onAddPaneWithMetric}
            savedLayouts={savedLayouts}
            onApplyLayout={onApplyLayout}
            onSaveLayout={onSaveLayout}
            onDeleteLayout={onDeleteLayout}
            isCollapsed={Boolean(collapsedSections.charts)}
            onToggleCollapse={() => onToggleSectionCollapse('charts')}
          />
        </Suspense>
      </div>

      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 space-y-8">
        <Suspense
          fallback={<SectionLoadingFallback id="comparison" label="Loading peer comparison matrix…" />}
        >
          <PeerComparisonMatrix
            peers={peers}
            credibilityByTicker={credibilityByTicker}
            guidanceByTicker={guidanceByTicker}
            focalTicker={focalTicker}
            reportingLagDays={reportingLagDays}
            onFocusPeer={onFocusPeer}
            thesisNotes={thesisNotes}
            notesSyncStatus={notesSyncStatus}
            onUpdateThesisNote={onUpdateThesisNote}
            onClearThesisNote={onClearThesisNote}
            radarWeights={radarWeights}
            onChangeRadarWeights={onChangeRadarWeights}
            requestedTab={requestedPeerMatrixTab}
            onActiveTabChange={onActivePeerMatrixTabChange}
            isCollapsed={Boolean(collapsedSections.comparison)}
            onToggleCollapse={() => onToggleSectionCollapse('comparison')}
          />
        </Suspense>

        <Suspense
          fallback={<SectionLoadingFallback id="guidance" label="Loading management guidance…" />}
        >
          <GuidanceSection
            peers={peers}
            guidanceByTicker={guidanceByTicker}
            credibilityByTicker={credibilityByTicker}
            guidanceLoading={guidanceLoading}
            guidanceErrors={guidanceErrors}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
            onFetchGuidance={onFetchGuidance}
            onAddGuidanceEntry={onAddGuidanceEntry}
            onDeleteGuidanceEntry={onDeleteGuidanceEntry}
            onAddGuidanceDriver={onAddGuidanceDriver}
            onDeleteGuidanceDriver={onDeleteGuidanceDriver}
            onOpenGuidanceTrail={onOpenGuidanceTrail}
            onExportGuidanceJson={onExportGuidanceJson}
            onExportGuidancePdf={onExportGuidancePdf}
            onImportGuidanceJson={onImportGuidanceJson}
            onOpenExternalPrompt={onOpenExternalPrompt}
            externalNotice={externalImportNotice}
            onDismissExternalNotice={onDismissExternalNotice}
            archivedSnapshots={archivedSnapshots}
            onLoadSnapshots={onLoadSnapshots}
            onRestoreSnapshot={onRestoreSnapshot}
            isAdmin={isAdmin}
            isCollapsed={Boolean(collapsedSections.guidance)}
            onToggleCollapse={() => onToggleSectionCollapse('guidance')}
          />
        </Suspense>

        <Suspense
          fallback={<SectionLoadingFallback id="financials" label="Loading financial statements…" />}
        >
          <ScreenerTables
            peers={peers}
            activeTicker={focalTicker}
            projectedColumnsByTicker={projectedColumnsByTicker}
            onSelectTicker={onFocusPeer}
            isCollapsed={Boolean(collapsedSections.financials)}
            onToggleCollapse={() => onToggleSectionCollapse('financials')}
          />
        </Suspense>
      </div>
    </>
  );
}
