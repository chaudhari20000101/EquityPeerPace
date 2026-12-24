import { Suspense, lazy } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
  PeerForwardValuationSummary,
} from '../../types/financial.ts';
import type { PeerHeatmapScores } from '../../utils/peerMatrixHeatmap.ts';
import type { StockThesisNote, ThesisNotesMap } from '../../utils/researchThesis.ts';
import type { RadarMatrixPillarWeights } from '../../utils/peerRadarMatrix.ts';
import type { PeerMatrixTab } from '../PeerComparisonMatrix.tsx';
import { PeerRadarChart } from '../PeerRadarChart.tsx';
import { PeerMatrixMetricsTable } from './PeerMatrixMetricsTable.tsx';

const PriceCorrelationMatrix = lazy(() =>
  import('../PriceCorrelationMatrix.tsx').then((m) => ({ default: m.PriceCorrelationMatrix })),
);
const ValuationGrowthScatter = lazy(() =>
  import('../ValuationGrowthScatter.tsx').then((m) => ({ default: m.ValuationGrowthScatter })),
);
const ScenarioValuationTable = lazy(() =>
  import('../ScenarioValuationTable.tsx').then((m) => ({ default: m.ScenarioValuationTable })),
);
const RelativeValuationChart = lazy(() =>
  import('../RelativeValuationChart.tsx').then((m) => ({ default: m.RelativeValuationChart })),
);
const CashConversionPanel = lazy(() =>
  import('../CashConversionPanel.tsx').then((m) => ({ default: m.CashConversionPanel })),
);
const ThesisMemoPanel = lazy(() =>
  import('../ThesisMemoPanel.tsx').then((m) => ({ default: m.ThesisMemoPanel })),
);
const PeerRadarMatrixView = lazy(() =>
  import('../PeerRadarMatrixView.tsx').then((m) => ({ default: m.PeerRadarMatrixView })),
);

function PeerMatrixTabFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-12 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400"
    >
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>Loading view…</span>
    </div>
  );
}

interface PeerMatrixTabPanelsProps {
  activeTab: PeerMatrixTab;
  peers: CompanyPeerData[];
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  forwardValuationByTicker: Record<string, PeerForwardValuationSummary>;
  heatmapByTicker: Record<string, PeerHeatmapScores> | null;
  isHeatmapActive: boolean;
  focalTicker: string | null;
  reportingLagDays: number;
  isDark: boolean;
  thesisNotes: ThesisNotesMap;
  notesSyncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onFocusPeer: (ticker: string) => void;
  onOpenNotesForTicker: (ticker: string) => void;
  onUpdateThesisNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearThesisNote: (ticker: string) => void;
  radarWeights?: RadarMatrixPillarWeights;
  onChangeRadarWeights?: (next: RadarMatrixPillarWeights) => void;
}

export function PeerMatrixTabPanels({
  activeTab,
  peers,
  credibilityByTicker,
  guidanceByTicker,
  forwardValuationByTicker,
  heatmapByTicker,
  isHeatmapActive,
  focalTicker,
  reportingLagDays,
  isDark,
  thesisNotes,
  notesSyncStatus,
  onFocusPeer,
  onOpenNotesForTicker,
  onUpdateThesisNote,
  onClearThesisNote,
  radarWeights,
  onChangeRadarWeights,
}: PeerMatrixTabPanelsProps) {
  if (activeTab === 'metrics') {
    return (
      <div
        id="peer-matrix-panel-metrics"
        role="tabpanel"
        aria-labelledby="peer-matrix-tab-metrics"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        data-testid="peer-matrix-split"
      >
        <PeerMatrixMetricsTable
          peers={peers}
          credibilityByTicker={credibilityByTicker}
          forwardValuationByTicker={forwardValuationByTicker}
          heatmapByTicker={heatmapByTicker}
          isHeatmapActive={isHeatmapActive}
          focalTicker={focalTicker}
          isDark={isDark}
          thesisNotes={thesisNotes}
          onFocusPeer={onFocusPeer}
          onOpenNotesForTicker={onOpenNotesForTicker}
        />

        <div className="lg:col-span-5">
          <PeerRadarChart
            peers={peers}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
          />
        </div>
      </div>
    );
  }

  if (activeTab === 'radar_matrix') {
    return (
      <div
        id="peer-matrix-panel-radar-matrix"
        role="tabpanel"
        aria-labelledby="peer-matrix-tab-radar-matrix"
      >
        <Suspense fallback={<PeerMatrixTabFallback />}>
          <PeerRadarMatrixView
            peers={peers}
            credibilityByTicker={credibilityByTicker}
            guidanceByTicker={guidanceByTicker}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
            weights={radarWeights}
            onChangeWeights={onChangeRadarWeights}
          />
        </Suspense>
      </div>
    );
  }

  if (activeTab === 'scatter') {
    return (
      <div id="peer-matrix-panel-scatter" role="tabpanel" aria-labelledby="peer-matrix-tab-scatter">
        <Suspense fallback={<PeerMatrixTabFallback />}>
          <ValuationGrowthScatter
            peers={peers}
            guidanceByTicker={guidanceByTicker}
            credibilityByTicker={credibilityByTicker}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
          />
        </Suspense>
      </div>
    );
  }

  if (activeTab === 'scenarios') {
    return (
      <div id="peer-matrix-panel-scenarios" role="tabpanel" aria-labelledby="peer-matrix-tab-scenarios">
        <Suspense fallback={<PeerMatrixTabFallback />}>
          <ScenarioValuationTable
            peers={peers}
            guidanceByTicker={guidanceByTicker}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
          />
        </Suspense>
      </div>
    );
  }

  if (activeTab === 'relative') {
    return (
      <div id="peer-matrix-panel-relative" role="tabpanel" aria-labelledby="peer-matrix-tab-relative">
        <Suspense fallback={<PeerMatrixTabFallback />}>
          <RelativeValuationChart
            peers={peers}
            focalTicker={focalTicker}
            reportingLagDays={reportingLagDays}
          />
        </Suspense>
      </div>
    );
  }

  if (activeTab === 'cash_wc') {
    return (
      <div id="peer-matrix-panel-cash-wc" role="tabpanel" aria-labelledby="peer-matrix-tab-cash-wc">
        <Suspense fallback={<PeerMatrixTabFallback />}>
          <CashConversionPanel
            peers={peers}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
          />
        </Suspense>
      </div>
    );
  }

  if (activeTab === 'thesis') {
    return (
      <div id="peer-matrix-panel-thesis" role="tabpanel" aria-labelledby="peer-matrix-tab-thesis">
        <Suspense fallback={<PeerMatrixTabFallback />}>
          <ThesisMemoPanel
            peers={peers}
            notes={thesisNotes}
            onUpdateNote={onUpdateThesisNote}
            onClearNote={onClearThesisNote}
            guidanceByTicker={guidanceByTicker}
            credibilityByTicker={credibilityByTicker}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
            syncStatus={notesSyncStatus}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div id="peer-matrix-panel-correlation" role="tabpanel" aria-labelledby="peer-matrix-tab-correlation">
      <Suspense fallback={<PeerMatrixTabFallback />}>
        <PriceCorrelationMatrix
          peers={peers}
          focalTicker={focalTicker}
          onFocusPeer={onFocusPeer}
        />
      </Suspense>
    </div>
  );
}
