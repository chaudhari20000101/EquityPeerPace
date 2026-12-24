import { useMemo } from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  ManagementGuidance,
  MetricCategory,
  MetricDefinition,
  MetricKey,
  PriceDataSource,
} from '../../types/financial.ts';
import {
  DEFAULT_VERTICAL_WINDOW,
  type VerticalWindow,
} from '../../utils/chartVerticalZoom.ts';
import type { AlignedChartRow } from '../../utils/valuation.ts';
import type { useMultiPaneController } from '../../hooks/useMultiPaneController.ts';
import { ChartPaneCard } from './ChartPaneCard.tsx';

interface PaneDatasetEntry {
  pane: ChartPaneConfig;
  data: AlignedChartRow[];
  hasGuidanceSeries: boolean;
  guidedTickers: string[];
}

interface MultiPaneCardListProps {
  paneDatasets: PaneDatasetEntry[];
  panes: ChartPaneConfig[];
  controller: ReturnType<typeof useMultiPaneController>;
  visiblePeersWithIdx: Array<{ peer: CompanyPeerData; peerIdx: number }>;
  visibleTickers: string[];
  peerColorByTicker: Record<string, string>;
  priceSourceByTicker: Record<string, PriceDataSource | undefined>;
  focalTicker: string | null;
  activeSoloTicker: string | null;
  effectiveFairComparison: boolean;
  useMultiYAxis: boolean;
  guidanceByTicker: Record<string, ManagementGuidance>;
  reportingLagDays: number;
  forwardEndMs: number | null;
  lastHistoricalDate: string | null;
  availableCategories: Array<{ category: MetricCategory; options: MetricDefinition[] }>;
  customMetrics: CustomFormulaMetric[];
  onReorderPanes: (fromIdx: number, toIdx: number) => void;
  onMovePane: (paneId: string, direction: 'up' | 'down') => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  onChartWheel: React.WheelEventHandler<HTMLDivElement>;
}

export function MultiPaneCardList({
  paneDatasets,
  panes,
  controller: c,
  visiblePeersWithIdx,
  visibleTickers,
  peerColorByTicker,
  priceSourceByTicker,
  focalTicker,
  activeSoloTicker,
  effectiveFairComparison,
  useMultiYAxis,
  guidanceByTicker,
  reportingLagDays,
  forwardEndMs,
  lastHistoricalDate,
  availableCategories,
  customMetrics,
  onReorderPanes,
  onMovePane,
  onOpenGuidanceTrail,
  onChartWheel,
}: MultiPaneCardListProps) {
  const renderedPaneCards = useMemo(
    () =>
      paneDatasets.map(({ pane, data, hasGuidanceSeries, guidedTickers }, idx) => (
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
          visiblePeersWithIdx={visiblePeersWithIdx}
          visibleTickers={visibleTickers}
          peerColorByTicker={peerColorByTicker}
          priceSourceByTicker={priceSourceByTicker}
          focalTicker={focalTicker}
          activeSoloTicker={activeSoloTicker}
          effectiveFairComparison={effectiveFairComparison}
          useMultiYAxis={useMultiYAxis}
          showValuationBands={c.showValuationBands}
          showEvents={c.showEvents}
          guidanceByTicker={guidanceByTicker}
          reportingLagDays={reportingLagDays}
          forwardEndMs={forwardEndMs}
          lastHistoricalDate={lastHistoricalDate}
          availableCategories={availableCategories}
          customMetrics={customMetrics}
          verticalWindow={
            (c.verticalZoom.verticalWindowsByPaneId[pane.id] as VerticalWindow | undefined) ??
            DEFAULT_VERTICAL_WINDOW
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
          onMetricChange={c.handlePaneMetricChangeWithReset as (paneId: string, metric: MetricKey) => void}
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
      paneDatasets,
      panes.length,
      c,
      visiblePeersWithIdx,
      visibleTickers,
      peerColorByTicker,
      priceSourceByTicker,
      focalTicker,
      activeSoloTicker,
      effectiveFairComparison,
      useMultiYAxis,
      guidanceByTicker,
      reportingLagDays,
      forwardEndMs,
      lastHistoricalDate,
      availableCategories,
      customMetrics,
      onReorderPanes,
      onMovePane,
      onOpenGuidanceTrail,
    ],
  );

  return (
    <div
      className={`space-y-3 origin-top transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
        c.isPaneTransitioning ? 'opacity-85 scale-[0.996]' : 'opacity-100 scale-100'
      }`}
      data-testid="chart-pane-stack"
      onWheel={onChartWheel}
    >
      {renderedPaneCards}
    </div>
  );
}
