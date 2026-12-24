import { memo, type WheelEvent as ReactWheelEvent } from 'react';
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
  getMetricDefinition,
  getMetricDerivationNote,
  type AlignedChartRow,
} from '../../utils/valuation.ts';
import type { VerticalWindow } from '../../utils/chartVerticalZoom.ts';
import { ChartPaneHeader } from './ChartPaneHeader.tsx';
import { ChartPaneBanners } from './ChartPaneSubParts.tsx';
import { ChartPanePlotSurface } from './ChartPanePlotSurface.tsx';
import { computeChartPaneDerived } from './chartPaneDerived.ts';

interface ChartPaneCardProps {
  pane: ChartPaneConfig;
  idx: number;
  totalPanes: number;
  data: AlignedChartRow[];
  hasGuidanceSeries: boolean;
  guidedTickers: string[];
  isDark: boolean;
  isPaneMinimized: boolean;
  isBeingDragged: boolean;
  isDropTarget: boolean;
  visiblePeersWithIdx: Array<{ peer: CompanyPeerData; peerIdx: number }>;
  visibleTickers: string[];
  peerColorByTicker: Record<string, string>;
  priceSourceByTicker: Record<string, PriceDataSource | undefined>;
  focalTicker: string | null;
  activeSoloTicker: string | null;
  effectiveFairComparison: boolean;
  useMultiYAxis: boolean;
  showValuationBands: boolean;
  showEvents: boolean;
  guidanceByTicker: Record<string, ManagementGuidance>;
  reportingLagDays: number;
  forwardEndMs: number | null;
  lastHistoricalDate: string | null;
  availableCategories: Array<{ category: MetricCategory; options: MetricDefinition[] }>;
  customMetrics: CustomFormulaMetric[];
  verticalWindow: VerticalWindow;
  onDragStart: (idx: number) => void;
  onDragEnd: () => void;
  onDragOver: (idx: number) => void;
  onDrop: (idx: number) => void;
  onMetricChange: (paneId: string, metric: MetricKey) => void;
  onMovePane: (paneId: string, direction: 'up' | 'down') => void;
  onRemovePane: (paneId: string) => void;
  onToggleMinimize: (paneId: string) => void;
  onUpdateVerticalWindow: (
    paneId: string,
    updater: (prev: VerticalWindow) => VerticalWindow,
  ) => void;
  onResetVerticalWindow: (paneId: string) => void;
  onPaneWheel: (paneId: string, e: ReactWheelEvent<HTMLDivElement>) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
}

export const ChartPaneCard = memo(function ChartPaneCard({
  pane,
  idx,
  totalPanes,
  data,
  hasGuidanceSeries,
  guidedTickers,
  isDark,
  isPaneMinimized,
  isBeingDragged,
  isDropTarget,
  visiblePeersWithIdx,
  visibleTickers,
  peerColorByTicker,
  priceSourceByTicker,
  focalTicker,
  activeSoloTicker,
  effectiveFairComparison,
  useMultiYAxis,
  showValuationBands,
  showEvents,
  guidanceByTicker,
  reportingLagDays,
  forwardEndMs,
  lastHistoricalDate,
  availableCategories,
  customMetrics,
  verticalWindow,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onMetricChange,
  onMovePane,
  onRemovePane,
  onToggleMinimize,
  onUpdateVerticalWindow,
  onResetVerticalWindow,
  onPaneWheel,
  onOpenGuidanceTrail,
}: ChartPaneCardProps) {
  const metricDef = getMetricDefinition(pane.metric, customMetrics);
  const derivationNote = getMetricDerivationNote(pane.metric, reportingLagDays, customMetrics);
  const paneHeightClass =
    pane.metric === 'stock_price' ? 'h-[300px] md:h-[420px]' : 'h-[270px] md:h-[405px]';

  const {
    valuationBandStats,
    paneEventMarkers,
    eventMarkersByDate,
    hasAnyPlottedValue,
    guidedTickerSet,
    peerDomains,
    isYZoomed,
    yZoomLevel,
    canYZoomIn,
    canYPanUp,
    canYPanDown,
    zoomedSharedDomain,
    sharedDomainSpan,
    displayedAxisOrder,
    boundaryYAxisId,
    showBoundaryRef,
  } = computeChartPaneDerived({
    paneMetric: pane.metric,
    data,
    hasGuidanceSeries,
    guidedTickers,
    visiblePeersWithIdx,
    visibleTickers,
    focalTicker,
    activeSoloTicker,
    effectiveFairComparison,
    useMultiYAxis,
    showValuationBands,
    showEvents,
    guidanceByTicker,
    reportingLagDays,
    forwardEndMs,
    lastHistoricalDate,
    verticalWindow,
  });

  return (
    <div
      id={`chart-pane-${pane.id}`}
      data-testid={`chart-pane-${idx}`}
      data-pane-id={pane.id}
      data-pane-metric={pane.metric}
      data-has-guidance={hasGuidanceSeries ? 'true' : 'false'}
      data-guided-tickers={guidedTickers.join(',')}
      data-y-zoomed={isYZoomed ? 'true' : 'false'}
      data-y-zoom={yZoomLevel.toFixed(2)}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOver(idx);
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(idx);
      }}
      className={`scroll-mt-20 bg-white dark:bg-slate-900 border rounded-md overflow-hidden transition-all ${
        isDropTarget
          ? 'border-blue-500 ring-2 ring-blue-500/30'
          : 'border-slate-200 dark:border-slate-800'
      } ${isBeingDragged ? 'opacity-60' : ''}`}
    >
      <ChartPaneHeader
        paneId={pane.id}
        paneMetric={pane.metric}
        metricDef={metricDef}
        idx={idx}
        totalPanes={totalPanes}
        hasAnyPlottedValue={hasAnyPlottedValue}
        hasGuidanceSeries={hasGuidanceSeries}
        guidedTickers={guidedTickers}
        visibleTickersCount={visibleTickers.length}
        effectiveFairComparison={effectiveFairComparison}
        useMultiYAxis={useMultiYAxis}
        isPaneMinimized={isPaneMinimized}
        isYZoomed={isYZoomed}
        yZoomLevel={yZoomLevel}
        canYZoomIn={canYZoomIn}
        canYPanUp={canYPanUp}
        canYPanDown={canYPanDown}
        availableCategories={availableCategories}
        customMetrics={customMetrics}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onMetricChange={onMetricChange}
        onMovePane={onMovePane}
        onRemovePane={onRemovePane}
        onToggleMinimize={onToggleMinimize}
        onUpdateVerticalWindow={onUpdateVerticalWindow}
        onResetVerticalWindow={onResetVerticalWindow}
      />

      {!isPaneMinimized && (
        <ChartPaneBanners
          idx={idx}
          paneMetric={pane.metric}
          valuationBandStats={valuationBandStats}
          derivationNote={derivationNote}
        />
      )}

      {isPaneMinimized ? null : !hasAnyPlottedValue && !hasGuidanceSeries ? (
        <div
          className="px-4 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50/40 dark:bg-slate-900/40"
          style={{ height: 112 }}
        >
          <span>
            No{' '}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              {metricDef.label}
            </strong>{' '}
            data reported in this timeframe for the currently visible{' '}
            {visibleTickers.length === 1 ? 'stock' : 'peers'}.
          </span>
        </div>
      ) : (
        <ChartPanePlotSurface
          paneId={pane.id}
          paneMetric={pane.metric}
          metricDef={metricDef}
          idx={idx}
          data={data}
          hasGuidanceSeries={hasGuidanceSeries}
          guidedTickerSet={guidedTickerSet}
          visiblePeersWithIdx={visiblePeersWithIdx}
          visibleTickers={visibleTickers}
          peerColorByTicker={peerColorByTicker}
          priceSourceByTicker={priceSourceByTicker}
          focalTicker={focalTicker}
          effectiveFairComparison={effectiveFairComparison}
          useMultiYAxis={useMultiYAxis}
          displayedAxisOrder={displayedAxisOrder}
          peerDomains={peerDomains}
          zoomedSharedDomain={zoomedSharedDomain}
          sharedDomainSpan={sharedDomainSpan}
          verticalWindow={verticalWindow}
          isYZoomed={isYZoomed}
          valuationBandStats={valuationBandStats}
          showEvents={showEvents}
          paneEventMarkers={paneEventMarkers}
          eventMarkersByDate={eventMarkersByDate}
          showBoundaryRef={showBoundaryRef}
          lastHistoricalDate={lastHistoricalDate}
          boundaryYAxisId={boundaryYAxisId}
          paneHeightClass={paneHeightClass}
          isDark={isDark}
          onPaneWheel={onPaneWheel}
          onUpdateVerticalWindow={onUpdateVerticalWindow}
          onOpenGuidanceTrail={onOpenGuidanceTrail}
        />
      )}
    </div>
  );
});
