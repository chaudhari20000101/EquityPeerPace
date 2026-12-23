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
  computePeerAxisDomains,
  getMetricDefinition,
  getMetricDerivationNote,
  type AlignedChartRow,
} from '../../utils/valuation.ts';
import { computeValuationBandStats } from '../../utils/chartEnhancements.ts';
import {
  buildChartEventMarkers,
  type ChartEventMarker,
} from '../../utils/valuationScenarios.ts';
import {
  MIN_VERTICAL_SPAN,
  applyVerticalWindowToDomain,
  computeBaseSharedDomain,
  getVerticalZoomLevel,
  isDefaultVerticalWindow,
  type VerticalWindow,
} from '../../utils/chartVerticalZoom.ts';
import { ChartPaneHeader } from './ChartPaneHeader.tsx';
import { ChartPaneBanners } from './ChartPaneSubParts.tsx';
import { ChartPanePlotSurface } from './ChartPanePlotSurface.tsx';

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

  const bandAnchorTicker =
    activeSoloTicker ??
    (focalTicker && visibleTickers.includes(focalTicker)
      ? focalTicker
      : (visibleTickers[0] ?? null));
  const valuationBandStats =
    showValuationBands && !effectiveFairComparison && bandAnchorTicker
      ? computeValuationBandStats(data, bandAnchorTicker, pane.metric)
      : null;

  const paneEventMarkers =
    showEvents && data.length > 0
      ? buildChartEventMarkers({
          peers: visiblePeersWithIdx.map(({ peer }) => peer),
          visibleDates: data,
          guidanceByTicker,
          reportingLagDays,
          focalTicker: activeSoloTicker ?? focalTicker,
          maxMarkers: 9,
        })
      : [];
  const eventMarkersByDate: Record<string, ChartEventMarker> = {};
  for (const em of paneEventMarkers) {
    eventMarkersByDate[em.date] = em;
  }

  const hasAnyPlottedValue = data.some((row) =>
    visibleTickers.some((t) => {
      const v = row[t];
      return typeof v === 'number' && Number.isFinite(v);
    }),
  );
  const guidedTickerSet = new Set(guidedTickers);
  const peerDomains = useMultiYAxis
    ? computePeerAxisDomains(data, visibleTickers, hasGuidanceSeries ? guidedTickers : null)
    : null;

  const isYZoomed = !isDefaultVerticalWindow(verticalWindow);
  const yZoomLevel = getVerticalZoomLevel(verticalWindow);
  const canYZoomIn = verticalWindow.top - verticalWindow.bottom > MIN_VERTICAL_SPAN + 1e-3;
  const canYPanUp = isYZoomed && verticalWindow.top < 1 - 1e-3;
  const canYPanDown = isYZoomed && verticalWindow.bottom > 1e-3;

  const baseSharedDomain = !useMultiYAxis
    ? computeBaseSharedDomain(data, visibleTickers, hasGuidanceSeries ? guidedTickers : null)
    : null;
  const zoomedSharedDomain =
    isYZoomed && baseSharedDomain
      ? applyVerticalWindowToDomain(baseSharedDomain, verticalWindow)
      : null;
  const sharedDomainSpan = zoomedSharedDomain
    ? zoomedSharedDomain[1] - zoomedSharedDomain[0]
    : undefined;

  const displayedAxisOrder: string[] = [];
  if (useMultiYAxis) {
    if (focalTicker && visibleTickers.includes(focalTicker)) {
      displayedAxisOrder.push(focalTicker);
    }
    for (const ticker of visibleTickers) {
      if (!displayedAxisOrder.includes(ticker) && displayedAxisOrder.length < 4) {
        displayedAxisOrder.push(ticker);
      }
    }
  }

  const boundaryYAxisId = useMultiYAxis ? (displayedAxisOrder[0] ?? visibleTickers[0]) : undefined;

  const showBoundaryRef =
    hasGuidanceSeries &&
    Boolean(forwardEndMs) &&
    Boolean(lastHistoricalDate) &&
    data.some((r) => r.date === lastHistoricalDate);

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
