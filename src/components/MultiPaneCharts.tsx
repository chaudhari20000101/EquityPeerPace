import { Suspense, lazy } from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  ManagementGuidance,
  MetricKey,
  SavedChartLayout,
  TimeframeRange,
} from '../types/financial.ts';
import { useMultiPaneController } from '../hooks/useMultiPaneController.ts';
import { TimelineZoomBar } from './TimelineZoomBar.tsx';
import { ChartLegendToolbar } from './charts/ChartLegendToolbar.tsx';
import { MultiPaneCardList } from './charts/MultiPaneCardList.tsx';
import { MultiPaneHeader } from './charts/MultiPaneHeader.tsx';
import { PaneJumpStrip } from './charts/PaneJumpStrip.tsx';
import { MultiPaneSupplementalPanes } from './charts/MultiPaneSupplementalPanes.tsx';

const CustomFormulaModal = lazy(() =>
  import('./CustomFormulaModal.tsx').then((m) => ({ default: m.CustomFormulaModal })),
);

interface MultiPaneChartsProps {
  peers: CompanyPeerData[];
  panes: ChartPaneConfig[];
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagDays: number;
  focalTicker: string | null;
  soloTicker: string | null;
  hiddenTickers: Set<string>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  showGuidanceOverlay: boolean;
  onToggleGuidanceOverlay: () => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  onTogglePeerVisibility: (ticker: string) => void;
  onSelectSolo: (ticker: string | null) => void;
  onSelectFocalTicker?: (ticker: string) => void;
  onPaneMetricChange: (paneId: string, metric: MetricKey) => void;
  onAddPane: () => void;
  onRemovePane: (paneId: string) => void;
  onMovePane: (paneId: string, direction: 'up' | 'down') => void;
  onReorderPanes: (fromIdx: number, toIdx: number) => void;
  isDefaultPanes: boolean;
  onResetDefaultPanes: () => void;
  customMetrics?: CustomFormulaMetric[];
  onSaveCustomMetric?: (metric: CustomFormulaMetric) => void;
  onDeleteCustomMetric?: (key: CustomFormulaMetric['key']) => void;
  onAddPaneWithMetric?: (metric: MetricKey) => void;
  savedLayouts?: SavedChartLayout[];
  onApplyLayout?: (layout: SavedChartLayout) => void;
  onSaveLayout?: (name: string) => void;
  onDeleteLayout?: (id: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function MultiPaneCharts({
  peers,
  panes,
  timeframe,
  fairComparison,
  multiYAxis,
  reportingLagDays,
  focalTicker,
  soloTicker,
  hiddenTickers,
  guidanceByTicker,
  showGuidanceOverlay,
  onToggleGuidanceOverlay,
  onOpenGuidanceTrail,
  onTogglePeerVisibility,
  onSelectSolo,
  onSelectFocalTicker,
  onPaneMetricChange,
  onAddPane,
  onRemovePane,
  onMovePane,
  onReorderPanes,
  isDefaultPanes,
  onResetDefaultPanes,
  customMetrics = [],
  onSaveCustomMetric,
  onDeleteCustomMetric,
  onAddPaneWithMetric,
  savedLayouts = [],
  onApplyLayout,
  onSaveLayout,
  onDeleteLayout,
  isCollapsed = false,
  onToggleCollapse,
}: MultiPaneChartsProps) {
  const c = useMultiPaneController({
    peers,
    panes,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagDays,
    focalTicker,
    soloTicker,
    hiddenTickers,
    guidanceByTicker,
    showGuidanceOverlay,
    customMetrics,
    onPaneMetricChange,
    onRemovePane,
  });
  const d = c.paneData;

  return (
    <section
      id="charts"
      aria-label="Synchronized multi-pane comparison charts"
      className="space-y-4 scroll-mt-28"
    >
      <MultiPaneHeader
        paneCount={panes.length}
        isSingleVisible={d.isSingleVisible}
        activeSoloTicker={d.activeSoloTicker}
        effectiveFairComparison={d.effectiveFairComparison}
        useMultiYAxis={d.useMultiYAxis}
        reportingLagDays={reportingLagDays}
        isCollapsed={isCollapsed}
        onToggleCollapse={onToggleCollapse}
        savedLayouts={savedLayouts}
        onApplyLayout={onApplyLayout}
        onSaveLayout={onSaveLayout}
        onDeleteLayout={onDeleteLayout}
        customMetricsCount={customMetrics.length}
        showCustomMetricButton={Boolean(onSaveCustomMetric)}
        onOpenCustomModal={() => c.setIsCustomModalOpen(true)}
        exportingPdf={c.exportingPdf}
        canExportPdf={peers.length > 0 && d.paneDatasets.length > 0}
        onExportPdf={c.handleExportPdf}
        isDefaultPanes={isDefaultPanes}
        onResetDefaultPanes={onResetDefaultPanes}
        onAddPane={onAddPane}
      />

      {!isCollapsed && (
        <>
          <ChartLegendToolbar
            peers={peers}
            isDark={c.isDark}
            activeSoloTicker={d.activeSoloTicker}
            hiddenTickers={hiddenTickers}
            hasAnyValuationPane={d.hasAnyValuationPane}
            showValuationBands={c.showValuationBands}
            effectiveFairComparison={d.effectiveFairComparison}
            showEvents={c.showEvents}
            hasAnyGuidanceEntries={d.hasAnyGuidanceEntries}
            visibleGuidedPeers={d.visibleGuidedPeers}
            showGuidanceOverlay={showGuidanceOverlay}
            onTogglePeerVisibility={onTogglePeerVisibility}
            onToggleValuationBands={() => c.setShowValuationBands((v) => !v)}
            onToggleEvents={c.handleToggleEvents}
            onToggleGuidanceOverlay={onToggleGuidanceOverlay}
            onSelectSolo={onSelectSolo}
          />

          {d.fullMasterTimeline.length > 1 && (
            <TimelineZoomBar
              timeline={d.fullMasterTimeline}
              zoomWindow={d.safeZoomWindow}
              focalPeer={d.focalPeer}
              onZoomChange={d.setZoomWindow}
              onResetZoom={() =>
                d.setZoomWindow({
                  start: 0,
                  end: Math.max(0, d.fullMasterTimeline.length - 1),
                })
              }
            />
          )}

          <PaneJumpStrip
            panes={panes}
            customMetrics={customMetrics}
            showEpsCagrJump={d.visiblePeers.length > 0}
            showFundamentalCagrJump={d.visiblePeers.length > 0}
            showShareholdingJump={d.visiblePeers.length > 0}
            showCapitalReturnJump={d.visiblePeers.length > 0}
          />

          <MultiPaneCardList
            paneDatasets={d.paneDatasets}
            panes={panes}
            controller={c}
            visiblePeersWithIdx={d.visiblePeersWithIdx}
            visibleTickers={d.visibleTickers}
            peerColorByTicker={d.peerColorByTicker}
            priceSourceByTicker={d.priceSourceByTicker}
            focalTicker={focalTicker}
            activeSoloTicker={d.activeSoloTicker}
            effectiveFairComparison={d.effectiveFairComparison}
            useMultiYAxis={d.useMultiYAxis}
            guidanceByTicker={guidanceByTicker}
            reportingLagDays={reportingLagDays}
            forwardEndMs={d.forwardEndMs}
            lastHistoricalDate={d.lastHistoricalDate}
            availableCategories={d.availableCategories}
            customMetrics={customMetrics}
            onReorderPanes={onReorderPanes}
            onMovePane={onMovePane}
            onOpenGuidanceTrail={onOpenGuidanceTrail}
            onChartWheel={d.handleChartWheel}
          />

          <MultiPaneSupplementalPanes
            peers={d.visiblePeers}
            focalTicker={focalTicker}
            isDark={c.isDark}
            onSelectFocalTicker={onSelectFocalTicker}
          />
        </>
      )}

      {onSaveCustomMetric && onDeleteCustomMetric && c.isCustomModalOpen && (
        <Suspense fallback={null}>
          <CustomFormulaModal
            isOpen={c.isCustomModalOpen}
            peers={peers}
            availableBuiltInOptions={d.availableMetricOptions.filter(
              (m) => !m.key.startsWith('custom_'),
            )}
            customMetrics={customMetrics}
            reportingLagDays={reportingLagDays}
            onClose={() => c.setIsCustomModalOpen(false)}
            onSaveCustomMetric={onSaveCustomMetric}
            onDeleteCustomMetric={onDeleteCustomMetric}
            onAddPaneWithMetric={onAddPaneWithMetric}
          />
        </Suspense>
      )}
    </section>
  );
}
