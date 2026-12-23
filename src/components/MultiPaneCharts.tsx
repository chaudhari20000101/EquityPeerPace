import { Suspense, lazy, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  ManagementGuidance,
  MetricKey,
  SavedChartLayout,
  TimeframeRange,
} from '../types/financial.ts';
import { DEFAULT_VERTICAL_WINDOW } from '../utils/chartVerticalZoom.ts';
import { useMultiPaneController } from '../hooks/useMultiPaneController.ts';
import { TimelineZoomBar } from './TimelineZoomBar.tsx';
import { ChartLegendToolbar } from './charts/ChartLegendToolbar.tsx';
import { ChartPaneCard } from './charts/ChartPaneCard.tsx';
import { MultiPaneHeader } from './charts/MultiPaneHeader.tsx';
import { PaneJumpStrip } from './charts/PaneJumpStrip.tsx';

const CustomFormulaModal = lazy(() =>
  import('./CustomFormulaModal.tsx').then((m) => ({ default: m.CustomFormulaModal })),
);
const EpsCagrComparisonPane = lazy(() =>
  import('./charts/EpsCagrComparisonPane.tsx').then((m) => ({
    default: m.EpsCagrComparisonPane,
  })),
);
const FundamentalCagrComparisonPane = lazy(() =>
  import('./charts/FundamentalCagrComparisonPane.tsx').then((m) => ({
    default: m.FundamentalCagrComparisonPane,
  })),
);
const ShareholdingTrendPane = lazy(() =>
  import('./charts/ShareholdingTrendPane.tsx').then((m) => ({
    default: m.ShareholdingTrendPane,
  })),
);
const CapitalReturnTrendPane = lazy(() =>
  import('./charts/CapitalReturnTrendPane.tsx').then((m) => ({
    default: m.CapitalReturnTrendPane,
  })),
);

function LazyPaneFallback({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400"
    >
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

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

  const renderedPaneCards = useMemo(
    () =>
      d.paneDatasets.map(({ pane, data, hasGuidanceSeries, guidedTickers }, idx) => (
        <ChartPaneCard
          key={pane.id}
          pane={pane}
          idx={idx}
          totalPanes={panes.length}
          data={data}
          hasGuidanceSeries={hasGuidanceSeries}
          guidedTickers={guidedTickers}
          isDark={c.isDark}
          isPaneMinimized={c.verticalZoom.collapsedPaneIds.has(pane.id)}
          isBeingDragged={c.draggedPaneIdx === idx}
          isDropTarget={
            c.dragOverPaneIdx === idx &&
            c.draggedPaneIdx !== null &&
            c.draggedPaneIdx !== idx
          }
          visiblePeersWithIdx={d.visiblePeersWithIdx}
          visibleTickers={d.visibleTickers}
          peerColorByTicker={d.peerColorByTicker}
          priceSourceByTicker={d.priceSourceByTicker}
          focalTicker={focalTicker}
          activeSoloTicker={d.activeSoloTicker}
          effectiveFairComparison={d.effectiveFairComparison}
          useMultiYAxis={d.useMultiYAxis}
          showValuationBands={c.showValuationBands}
          showEvents={c.showEvents}
          guidanceByTicker={guidanceByTicker}
          reportingLagDays={reportingLagDays}
          forwardEndMs={d.forwardEndMs}
          lastHistoricalDate={d.lastHistoricalDate}
          availableCategories={d.availableCategories}
          customMetrics={customMetrics}
          verticalWindow={
            c.verticalZoom.verticalWindowsByPaneId[pane.id] ?? DEFAULT_VERTICAL_WINDOW
          }
          onDragStart={(i) => c.setDraggedPaneIdx(i)}
          onDragEnd={() => {
            c.setDraggedPaneIdx(null);
            c.setDragOverPaneIdx(null);
          }}
          onDragOver={(i) => {
            if (c.draggedPaneIdx !== null && c.dragOverPaneIdx !== i) {
              c.setDragOverPaneIdx(i);
            }
          }}
          onDrop={(i) => {
            if (c.draggedPaneIdx !== null && c.draggedPaneIdx !== i) {
              onReorderPanes(c.draggedPaneIdx, i);
            }
            c.setDraggedPaneIdx(null);
            c.setDragOverPaneIdx(null);
          }}
          onMetricChange={c.handlePaneMetricChangeWithReset}
          onMovePane={onMovePane}
          onRemovePane={c.handleRemovePaneWithReset}
          onToggleMinimize={c.verticalZoom.togglePaneMinimized}
          onUpdateVerticalWindow={c.verticalZoom.updatePaneVerticalWindow}
          onResetVerticalWindow={c.verticalZoom.resetPaneVerticalWindow}
          onPaneWheel={c.verticalZoom.handlePaneWheel}
          onOpenGuidanceTrail={onOpenGuidanceTrail}
        />
      )),
    [
      d.paneDatasets,
      d.visiblePeersWithIdx,
      d.visibleTickers,
      d.peerColorByTicker,
      d.priceSourceByTicker,
      d.activeSoloTicker,
      d.effectiveFairComparison,
      d.useMultiYAxis,
      d.forwardEndMs,
      d.lastHistoricalDate,
      d.availableCategories,
      panes.length,
      c.isDark,
      c.verticalZoom.collapsedPaneIds,
      c.verticalZoom.verticalWindowsByPaneId,
      c.verticalZoom.togglePaneMinimized,
      c.verticalZoom.updatePaneVerticalWindow,
      c.verticalZoom.resetPaneVerticalWindow,
      c.verticalZoom.handlePaneWheel,
      c.draggedPaneIdx,
      c.dragOverPaneIdx,
      c.setDraggedPaneIdx,
      c.setDragOverPaneIdx,
      c.showValuationBands,
      c.showEvents,
      c.handlePaneMetricChangeWithReset,
      c.handleRemovePaneWithReset,
      focalTicker,
      guidanceByTicker,
      reportingLagDays,
      customMetrics,
      onReorderPanes,
      onMovePane,
      onOpenGuidanceTrail,
    ],
  );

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

          <div
            className={`space-y-3 origin-top transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
              c.isPaneTransitioning ? 'opacity-85 scale-[0.996]' : 'opacity-100 scale-100'
            }`}
            data-testid="chart-pane-stack"
            onWheel={d.handleChartWheel}
          >
            {renderedPaneCards}
          </div>

          <Suspense fallback={<LazyPaneFallback label="Loading EPS CAGR comparison…" />}>
            <EpsCagrComparisonPane
              peers={d.visiblePeers}
              focalTicker={focalTicker}
              isDark={c.isDark}
              onSelectFocalTicker={onSelectFocalTicker}
            />
          </Suspense>

          <Suspense fallback={<LazyPaneFallback label="Loading Revenue & PAT CAGR comparison…" />}>
            <FundamentalCagrComparisonPane
              peers={d.visiblePeers}
              focalTicker={focalTicker}
              isDark={c.isDark}
              onSelectFocalTicker={onSelectFocalTicker}
            />
          </Suspense>

          <Suspense fallback={<LazyPaneFallback label="Loading shareholding pattern trends…" />}>
            <ShareholdingTrendPane
              peers={d.visiblePeers}
              focalTicker={focalTicker}
              isDark={c.isDark}
              onSelectFocalTicker={onSelectFocalTicker}
            />
          </Suspense>

          <Suspense fallback={<LazyPaneFallback label="Loading ROE and ROCE trends…" />}>
            <CapitalReturnTrendPane
              peers={d.visiblePeers}
              focalTicker={focalTicker}
              isDark={c.isDark}
              onSelectFocalTicker={onSelectFocalTicker}
            />
          </Suspense>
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
