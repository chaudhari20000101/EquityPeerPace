import { lazy, Suspense } from 'react';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  GuidanceDriverReference,
  ManagementGuidance,
} from '../../types/financial.ts';
import type { useGuidanceSectionState } from '../../hooks/useGuidanceSectionState.ts';
import { GuidanceReliabilityHeatmap } from '../GuidanceReliabilityHeatmap.tsx';
import { GuidanceCredibilityToolbar } from './GuidanceHeaderBar.tsx';
import { GuidanceRangesTableTab } from './GuidanceRangesTableTab.tsx';
import { GuidanceCommentaryFooter } from './GuidanceCommentaryFooter.tsx';
import { GuidanceAlerts, GuidanceWorkbenchTabBar } from './GuidanceWorkbenchChrome.tsx';

const GuidanceDriftChart = lazy(() =>
  import('../GuidanceDriftChart.tsx').then((m) => ({ default: m.GuidanceDriftChart })),
);
const GuidanceSnapshotsPanel = lazy(() =>
  import('./GuidanceSnapshotsPanel.tsx').then((m) => ({
    default: m.GuidanceSnapshotsPanel,
  })),
);
const GuidanceEntryForm = lazy(() =>
  import('./GuidanceEntryForm.tsx').then((m) => ({ default: m.GuidanceEntryForm })),
);
const GuidanceDriverForm = lazy(() =>
  import('./GuidanceDriverForm.tsx').then((m) => ({ default: m.GuidanceDriverForm })),
);
const GuidanceDriversTab = lazy(() =>
  import('./GuidanceDriversTab.tsx').then((m) => ({ default: m.GuidanceDriversTab })),
);
const GuidanceRevisionMatrixTab = lazy(() =>
  import('./GuidanceRevisionMatrixTab.tsx').then((m) => ({
    default: m.GuidanceRevisionMatrixTab,
  })),
);

type GuidanceSectionState = ReturnType<typeof useGuidanceSectionState>;

interface GuidanceWorkbenchBodyProps {
  activePeer: CompanyPeerData;
  activeGuidance: ManagementGuidance | null;
  activeCredibility: GuidanceCredibilitySummary | null;
  drivers: GuidanceDriverReference[];
  isFetching: boolean;
  errorMsg: string | null;
  activeNotice: { kind: 'success' | 'error'; message: string } | null;
  archivedSnapshots: GuidanceArchiveSnapshot[];
  isAdmin: boolean;
  state: GuidanceSectionState;
  onFetchGuidance: (peer: CompanyPeerData, refresh?: boolean) => void;
  onDeleteGuidanceEntry: (ticker: string, entryId: string) => void;
  onDeleteGuidanceDriver: (ticker: string, driverId: string) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  onExportGuidanceJson: () => void;
  onOpenExternalPrompt: (ticker?: string, reason?: string) => void;
  onDismissExternalNotice?: () => void;
  onLoadSnapshots?: (ticker: string) => void;
  onRestoreSnapshot?: (ticker: string, snapshotId: string) => void;
}

export function GuidanceWorkbenchBody({
  activePeer,
  activeGuidance,
  activeCredibility,
  drivers,
  isFetching,
  errorMsg,
  activeNotice,
  archivedSnapshots,
  isAdmin,
  state,
  onFetchGuidance,
  onDeleteGuidanceEntry,
  onDeleteGuidanceDriver,
  onOpenGuidanceTrail,
  onExportGuidanceJson,
  onOpenExternalPrompt,
  onDismissExternalNotice,
  onLoadSnapshots,
  onRestoreSnapshot,
}: GuidanceWorkbenchBodyProps) {
  return (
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
        <Suspense
          fallback={
            <div className="mx-5 my-3 h-24 rounded-md bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
          }
        >
          <GuidanceSnapshotsPanel
            ticker={activePeer.ticker}
            archivedSnapshots={archivedSnapshots}
            isAdmin={isAdmin}
            onRestoreSnapshot={onRestoreSnapshot}
          />
        </Suspense>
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
        <Suspense
          fallback={
            <div className="mx-5 my-3 h-40 rounded-md bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
          }
        >
          <GuidanceDriftChart
            ticker={activePeer.ticker}
            drift={state.activeDrift}
            onLogQuarterCell={state.handleLogQuarterCell}
          />
        </Suspense>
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
        <Suspense
          fallback={
            <div className="mx-5 mt-4 h-44 rounded-md bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
          }
        >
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
        </Suspense>
      )}

      {state.showAddDriverForm && (
        <Suspense
          fallback={
            <div className="mx-5 mt-4 h-36 rounded-md bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
          }
        >
          <GuidanceDriverForm
            activePeer={activePeer}
            onSubmit={state.handleDriverSubmit}
            onClose={() => state.setShowAddDriverForm(false)}
          />
        </Suspense>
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
        <Suspense
          fallback={
            <div className="mx-5 my-4 h-28 rounded-md bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
          }
        >
          <GuidanceDriversTab
            ticker={activePeer.ticker}
            drivers={drivers}
            onDeleteGuidanceDriver={onDeleteGuidanceDriver}
          />
        </Suspense>
      )}

      {state.activeTab === 'revisions' && (
        <Suspense
          fallback={
            <div className="mx-5 my-4 h-28 rounded-md bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
          }
        >
          <GuidanceRevisionMatrixTab
            ticker={activePeer.ticker}
            entries={state.entries}
            revisionMatrixColumns={state.revisionMatrixColumns}
            onOpenGuidanceTrail={onOpenGuidanceTrail}
          />
        </Suspense>
      )}

      {activeGuidance && <GuidanceCommentaryFooter guidance={activeGuidance} />}
    </div>
  );
}
