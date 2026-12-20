import type { WheelEvent as ReactWheelEvent } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Info,
  Maximize2,
  Minimize2,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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
import { getPeerGuidanceDataKeys } from '../../utils/guidance.ts';
import {
  formatMultiple,
  formatShortDate,
  getPeerColor,
} from '../../utils/formatters.ts';
import {
  MIN_VERTICAL_SPAN,
  VERTICAL_PAN_STEP_RATIO,
  VERTICAL_ZOOM_IN_FACTOR,
  VERTICAL_ZOOM_OUT_FACTOR,
  applyVerticalWindowToDomain,
  computeBaseSharedDomain,
  formatZoomAwareAxisTick,
  getVerticalZoomLevel,
  isDefaultVerticalWindow,
  panVerticalWindow,
  zoomVerticalWindow,
  type VerticalWindow,
} from '../../utils/chartVerticalZoom.ts';
import { MetricSelectorDropdown } from '../MetricSelectorDropdown.tsx';
import { ChartTooltipContent, getMarkerVerdictColor } from './ChartTooltipContent.tsx';
import { PaneVerticalScrollbar } from './PaneVerticalScrollbar.tsx';

interface ActualDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: AlignedChartRow;
}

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

export function ChartPaneCard({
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
      {/* Pane Header with Drag Handle, Parameter Switcher & Reorder Controls */}
      <div
        draggable={totalPanes > 1}
        onDragStart={(e) => {
          const targetEl = e.target as HTMLElement | null;
          if (targetEl?.closest('button, input, select, [role="combobox"], [role="listbox"]')) {
            e.preventDefault();
            return;
          }
          onDragStart(idx);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(idx));
        }}
        onDragEnd={onDragEnd}
        className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-800/40"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 cursor-grab active:cursor-grabbing -ml-1 p-0.5 rounded"
            title="Drag header to reorder chart pane"
            aria-hidden="true"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-mono font-semibold text-slate-400 dark:text-slate-500">
            {String(idx + 1).padStart(2, '0')}
          </span>
          <MetricSelectorDropdown
            id={`pane-select-${pane.id}`}
            paneNumber={idx + 1}
            value={pane.metric}
            availableCategories={availableCategories}
            customMetrics={customMetrics}
            onChange={(nextMetric) => onMetricChange(pane.id, nextMetric)}
          />

          {hasGuidanceSeries && guidedTickers.length > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-mono font-semibold text-blue-800 dark:text-blue-400">
                Guidance (
                {guidedTickers.length <= 3
                  ? guidedTickers.join(', ')
                  : `${guidedTickers.length} peers`}
                )
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-3.5 border-t-2 border-dashed border-slate-700 dark:border-slate-300"
                  aria-hidden="true"
                />
                <span>Mid</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-3.5 border-t border-dotted border-slate-500 dark:border-slate-400"
                  aria-hidden="true"
                />
                <span>High / Low</span>
              </span>
              <span className="text-slate-400 dark:text-slate-500">· Peer-colored</span>
              <span className="hidden lg:inline text-slate-400 dark:text-slate-500">
                · Click any marker for Q1→Q4 revision trail
              </span>
            </span>
          ) : (
            <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400">
              {effectiveFairComparison
                ? metricDef.isStepSeries
                  ? 'Relative % change · dots mark actual reported periods'
                  : 'Relative % Change from Zoomed Window Start'
                : useMultiYAxis
                  ? visibleTickers.length > 4
                    ? `Multi Y-axis · all ${visibleTickers.length} peers auto-fit to pane height`
                    : 'Multi Y-axis · each peer auto-fit to pane height'
                  : metricDef.isStepSeries
                    ? 'Line with dots at actual reported values'
                    : 'Split-adjusted weekly close'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(hasAnyPlottedValue || hasGuidanceSeries) && (
            <div className="inline-flex items-center gap-1.5">
              {isYZoomed && (
                <button
                  type="button"
                  data-testid={`pane-y-reset-${idx}`}
                  onClick={() => onResetVerticalWindow(pane.id)}
                  title="Reset Y-axis vertical zoom for this pane"
                  className="inline-flex items-center gap-1 h-6 px-1.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-[11px] font-mono font-medium tabular-nums transition-colors cursor-pointer"
                >
                  <span>{yZoomLevel.toFixed(1)}×</span>
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              <div
                data-testid={`pane-y-controls-${idx}`}
                className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700"
                title="Per-pane Y-axis vertical zoom & scroll (Tip: Alt + Mouse Wheel over chart)"
              >
                <span className="px-1.5 text-[10px] font-mono font-semibold text-slate-400 dark:text-slate-500 select-none">
                  Y
                </span>
                <button
                  type="button"
                  data-testid={`pane-y-zoom-out-${idx}`}
                  onClick={() =>
                    onUpdateVerticalWindow(pane.id, (prev) =>
                      zoomVerticalWindow(prev, VERTICAL_ZOOM_OUT_FACTOR),
                    )
                  }
                  disabled={!isYZoomed}
                  aria-label={`Zoom out Y-axis for Chart ${idx + 1}`}
                  title="Zoom out Y-axis (Alt + Scroll Down)"
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid={`pane-y-zoom-in-${idx}`}
                  onClick={() =>
                    onUpdateVerticalWindow(pane.id, (prev) =>
                      zoomVerticalWindow(prev, VERTICAL_ZOOM_IN_FACTOR),
                    )
                  }
                  disabled={!canYZoomIn}
                  aria-label={`Zoom in Y-axis for Chart ${idx + 1}`}
                  title="Zoom in Y-axis (Alt + Scroll Up)"
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid={`pane-y-pan-up-${idx}`}
                  onClick={() =>
                    onUpdateVerticalWindow(pane.id, (prev) =>
                      panVerticalWindow(prev, VERTICAL_PAN_STEP_RATIO),
                    )
                  }
                  disabled={!canYPanUp}
                  aria-label={`Scroll Y-axis up for Chart ${idx + 1}`}
                  title="Scroll Y-axis up toward higher values"
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-testid={`pane-y-pan-down-${idx}`}
                  onClick={() =>
                    onUpdateVerticalWindow(pane.id, (prev) =>
                      panVerticalWindow(prev, -VERTICAL_PAN_STEP_RATIO),
                    )
                  }
                  disabled={!canYPanDown}
                  aria-label={`Scroll Y-axis down for Chart ${idx + 1}`}
                  title="Scroll Y-axis down toward lower values"
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {totalPanes > 1 && (
            <div className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700">
              <button
                type="button"
                onClick={() => onMovePane(pane.id, 'up')}
                disabled={idx === 0}
                aria-label={`Move Chart ${idx + 1} up`}
                title="Move pane up"
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onMovePane(pane.id, 'down')}
                disabled={idx === totalPanes - 1}
                aria-label={`Move Chart ${idx + 1} down`}
                title="Move pane down"
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {totalPanes > 2 && (
            <button
              type="button"
              onClick={() => onRemovePane(pane.id)}
              aria-label={`Remove Chart ${idx + 1}`}
              title="Remove pane"
              className="p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            data-testid={`pane-minimize-btn-${idx}`}
            onClick={() => onToggleMinimize(pane.id)}
            aria-label={isPaneMinimized ? `Expand Chart ${idx + 1}` : `Minimize Chart ${idx + 1}`}
            title={isPaneMinimized ? 'Expand chart pane' : 'Minimize chart pane'}
            className="p-1 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded transition-colors cursor-pointer"
          >
            {isPaneMinimized ? (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Historical Valuation Band Stats Strip (Median, ±1 SD, Current Z-score) */}
      {!isPaneMinimized && valuationBandStats && (
        <div
          data-testid={`pane-valuation-bands-${idx}`}
          className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400"
        >
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {valuationBandStats.ticker} Bands
          </span>
          {valuationBandStats.current !== null && (
            <span>
              Curr:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatMultiple(valuationBandStats.current, 1)}
              </strong>
            </span>
          )}
          <span>
            Med:{' '}
            <strong className="text-amber-700 dark:text-amber-400">
              {formatMultiple(valuationBandStats.median, 1)}
            </strong>
          </span>
          <span>
            -1σ:{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {formatMultiple(valuationBandStats.lower1Sd, 1)}
            </strong>
          </span>
          <span>
            +1σ:{' '}
            <strong className="text-red-700 dark:text-red-400">
              {formatMultiple(valuationBandStats.upper1Sd, 1)}
            </strong>
          </span>
          {valuationBandStats.zScore !== null && (
            <span
              className={`font-semibold ${
                valuationBandStats.zScore >= 1
                  ? 'text-red-700 dark:text-red-400'
                  : valuationBandStats.zScore <= -1
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              ({valuationBandStats.zScore >= 0 ? '+' : ''}
              {valuationBandStats.zScore.toFixed(1)}σ vs Mean)
            </span>
          )}
        </div>
      )}

      {/* Derivation Formula Line for Calculated (Non-Screener) Metrics */}
      {!isPaneMinimized && derivationNote && (
        <div
          data-testid={`pane-derivation-note-${pane.metric}`}
          className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-amber-50/50 dark:bg-amber-950/20 text-[11px] leading-snug text-slate-600 dark:text-slate-300 flex items-start gap-1.5"
        >
          <Info
            className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              How it&apos;s derived:
            </span>{' '}
            {derivationNote}
          </span>
        </div>
      )}

      {/* Strictly LineChart Surface */}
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
        <div
          data-testid={`pane-chart-surface-${idx}`}
          onWheel={(e) => onPaneWheel(pane.id, e)}
          className={`flex items-stretch ${paneHeightClass}`}
        >
          <div className="flex-1 min-w-0 pl-1 pr-1.5 pt-3 pb-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data}
                syncId="peer-lens-weekly"
                margin={{ top: 8, right: useMultiYAxis ? 6 : 16, left: 2, bottom: 4 }}
                onClick={(chartState) => {
                  const activePayload = (
                    chartState as {
                      activePayload?: { payload?: AlignedChartRow }[];
                    } | null
                  )?.activePayload;
                  const row = activePayload?.[0]?.payload;
                  const markers = row?.guidMarkers;
                  if (markers) {
                    const preferred =
                      (focalTicker && markers[focalTicker]) ||
                      visibleTickers.map((t) => markers[t]).find(Boolean);
                    if (preferred) {
                      onOpenGuidanceTrail(preferred.ticker, preferred.entryId);
                    }
                  } else if (row?.guidMarker) {
                    onOpenGuidanceTrail(row.guidMarker.ticker, row.guidMarker.entryId);
                  }
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? '#1E293B' : '#E2E8F0'}
                  vertical={useMultiYAxis}
                  horizontal={!useMultiYAxis}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  minTickGap={42}
                  tick={{
                    fontSize: 11,
                    fill: isDark ? '#94A3B8' : '#64748B',
                    fontFamily: 'IBM Plex Mono',
                  }}
                  axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
                  tickLine={false}
                />

                {useMultiYAxis ? (
                  visiblePeersWithIdx.map(({ peer, peerIdx }) => {
                    const color = getPeerColor(peerIdx, isDark);
                    const slotPos = displayedAxisOrder.indexOf(peer.ticker);
                    const isVisibleAxis = slotPos >= 0;
                    const orientation: 'left' | 'right' = slotPos % 2 === 1 ? 'right' : 'left';
                    const basePeerDomain = peerDomains?.[peer.ticker];
                    const domain = basePeerDomain
                      ? applyVerticalWindowToDomain(basePeerDomain, verticalWindow)
                      : (['auto', 'auto'] as [string, string]);
                    const peerDomainSpan =
                      isYZoomed &&
                      Array.isArray(domain) &&
                      typeof domain[0] === 'number' &&
                      typeof domain[1] === 'number'
                        ? domain[1] - domain[0]
                        : undefined;

                    return (
                      <YAxis
                        key={`yaxis-${peer.ticker}`}
                        yAxisId={peer.ticker}
                        orientation={orientation}
                        hide={!isVisibleAxis}
                        width={isVisibleAxis ? 54 : 0}
                        domain={domain}
                        allowDataOverflow={isYZoomed}
                        tickCount={6}
                        tickFormatter={(v) =>
                          formatZoomAwareAxisTick(
                            Number(v),
                            metricDef.unit,
                            false,
                            peerDomainSpan,
                          )
                        }
                        tick={{ fontSize: 10, fill: color, fontFamily: 'IBM Plex Mono' }}
                        axisLine={{ stroke: color, strokeOpacity: 0.45 }}
                        tickLine={{ stroke: color, strokeOpacity: 0.4 }}
                      />
                    );
                  })
                ) : (
                  <YAxis
                    width={62}
                    domain={zoomedSharedDomain ?? ['auto', 'auto']}
                    allowDataOverflow={isYZoomed}
                    tickCount={6}
                    tickFormatter={(v) =>
                      formatZoomAwareAxisTick(
                        Number(v),
                        metricDef.unit,
                        effectiveFairComparison,
                        sharedDomainSpan,
                      )
                    }
                    tick={{
                      fontSize: 11,
                      fill: isDark ? '#94A3B8' : '#64748B',
                      fontFamily: 'IBM Plex Mono',
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                )}

                <Tooltip
                  content={
                    <ChartTooltipContent
                      unit={metricDef.unit}
                      fairComparison={effectiveFairComparison}
                      peerOrder={visibleTickers}
                      peerColorByTicker={peerColorByTicker}
                      priceSourceByTicker={priceSourceByTicker}
                      showPriceSource={
                        pane.metric === 'stock_price' ||
                        pane.metric === 'hist_pe' ||
                        pane.metric.startsWith('val_')
                      }
                      eventMarkersByDate={showEvents ? eventMarkersByDate : undefined}
                    />
                  }
                />

                {effectiveFairComparison && (
                  <ReferenceLine
                    y={0}
                    ifOverflow="hidden"
                    stroke={isDark ? '#64748B' : '#94A3B8'}
                    strokeDasharray="4 4"
                  />
                )}

                {valuationBandStats && (
                  <>
                    <ReferenceLine
                      y={valuationBandStats.median}
                      yAxisId={useMultiYAxis ? valuationBandStats.ticker : undefined}
                      ifOverflow="hidden"
                      stroke={isDark ? '#FBBF24' : '#D97706'}
                      strokeWidth={1.35}
                      strokeDasharray="6 3"
                      label={{
                        value: `Med ${formatMultiple(valuationBandStats.median, 1)}`,
                        position: 'insideTopRight',
                        fill: isDark ? '#FBBF24' : '#B45309',
                        fontSize: 10,
                        fontFamily: 'IBM Plex Mono',
                      }}
                    />
                    <ReferenceLine
                      y={valuationBandStats.upper1Sd}
                      yAxisId={useMultiYAxis ? valuationBandStats.ticker : undefined}
                      ifOverflow="hidden"
                      stroke={isDark ? '#F87171' : '#DC2626'}
                      strokeOpacity={0.65}
                      strokeWidth={1.1}
                      strokeDasharray="2 4"
                      label={{
                        value: `+1σ ${formatMultiple(valuationBandStats.upper1Sd, 1)}`,
                        position: 'insideTopLeft',
                        fill: isDark ? '#F87171' : '#DC2626',
                        fontSize: 10,
                        fontFamily: 'IBM Plex Mono',
                      }}
                    />
                    <ReferenceLine
                      y={valuationBandStats.lower1Sd}
                      yAxisId={useMultiYAxis ? valuationBandStats.ticker : undefined}
                      ifOverflow="hidden"
                      stroke={isDark ? '#34D399' : '#059669'}
                      strokeOpacity={0.65}
                      strokeWidth={1.1}
                      strokeDasharray="2 4"
                      label={{
                        value: `-1σ ${formatMultiple(valuationBandStats.lower1Sd, 1)}`,
                        position: 'insideBottomLeft',
                        fill: isDark ? '#34D399' : '#059669',
                        fontSize: 10,
                        fontFamily: 'IBM Plex Mono',
                      }}
                    />
                  </>
                )}

                {showBoundaryRef && lastHistoricalDate && (
                  <ReferenceLine
                    x={lastHistoricalDate}
                    yAxisId={boundaryYAxisId}
                    stroke={isDark ? '#64748B' : '#94A3B8'}
                    strokeDasharray="3 3"
                    label={{
                      value: 'Latest Reported',
                      position: 'insideTopRight',
                      fill: isDark ? '#94A3B8' : '#64748B',
                      fontSize: 10,
                      fontFamily: 'IBM Plex Mono',
                    }}
                  />
                )}

                {showEvents &&
                  paneEventMarkers.map((em) => {
                    const isRev = em.kind === 'guidance_revision';
                    const strokeColor = isRev
                      ? em.direction === 'raised'
                        ? isDark
                          ? '#34D399'
                          : '#059669'
                        : em.direction === 'lowered'
                          ? isDark
                            ? '#F87171'
                            : '#DC2626'
                          : isDark
                            ? '#60A5FA'
                            : '#2563EB'
                      : isDark
                        ? '#64748B'
                        : '#94A3B8';
                    return (
                      <ReferenceLine
                        key={em.id}
                        x={em.date}
                        yAxisId={boundaryYAxisId}
                        stroke={strokeColor}
                        strokeOpacity={isRev ? 0.85 : 0.45}
                        strokeDasharray={isRev ? '4 2' : '2 4'}
                        label={{
                          value: em.label,
                          position: isRev ? 'top' : 'insideBottomLeft',
                          fill: strokeColor,
                          fontSize: 9,
                          fontWeight: isRev ? 700 : 500,
                          fontFamily: 'IBM Plex Mono',
                        }}
                      />
                    );
                  })}

                {visiblePeersWithIdx.map(({ peer, peerIdx }) => {
                  const isFocal = focalTicker === peer.ticker;
                  const peerColor = getPeerColor(peerIdx, isDark);
                  const dotContrast = isDark ? '#0F172A' : '#FFFFFF';
                  return (
                    <Line
                      key={peer.ticker}
                      yAxisId={useMultiYAxis ? peer.ticker : undefined}
                      type={metricDef.isStepSeries ? 'linear' : 'monotone'}
                      dataKey={peer.ticker}
                      name={peer.ticker}
                      stroke={peerColor}
                      strokeWidth={isFocal ? 2.4 : 1.75}
                      dot={
                        metricDef.isStepSeries
                          ? (dotProps: ActualDotProps) => {
                              const periodLabel = dotProps.payload?.actualDots?.[peer.ticker];
                              if (
                                !periodLabel ||
                                typeof dotProps.cx !== 'number' ||
                                typeof dotProps.cy !== 'number' ||
                                !Number.isFinite(dotProps.cx) ||
                                !Number.isFinite(dotProps.cy)
                              ) {
                                return <g key={`${peer.ticker}-empty-${dotProps.index ?? 0}`} />;
                              }
                              return (
                                <circle
                                  key={`${peer.ticker}-dot-${dotProps.index ?? 0}`}
                                  cx={dotProps.cx}
                                  cy={dotProps.cy}
                                  r={isFocal ? 4 : 3.25}
                                  fill={peerColor}
                                  stroke={dotContrast}
                                  strokeWidth={1.5}
                                  data-actual-dot="true"
                                  data-ticker={peer.ticker}
                                  data-period={periodLabel}
                                />
                              );
                            }
                          : false
                      }
                      activeDot={{ r: 4.5, strokeWidth: 1.5, stroke: dotContrast }}
                      isAnimationActive={false}
                      connectNulls
                    />
                  );
                })}

                {hasGuidanceSeries &&
                  visiblePeersWithIdx
                    .filter(({ peer }) => guidedTickerSet.has(peer.ticker))
                    .flatMap(({ peer, peerIdx }) => {
                      const peerColor = getPeerColor(peerIdx, isDark);
                      const dotBg = isDark ? '#0F172A' : '#FFFFFF';
                      const peerYAxisId = useMultiYAxis ? peer.ticker : undefined;
                      const { lowKey, midKey, highKey } = getPeerGuidanceDataKeys(peer.ticker);

                      return [
                        <Line
                          key={`${peer.ticker}-guid-high`}
                          yAxisId={peerYAxisId}
                          type="linear"
                          dataKey={highKey}
                          name={`${peer.ticker} Guidance High`}
                          stroke={peerColor}
                          strokeOpacity={0.62}
                          strokeWidth={1.35}
                          strokeDasharray="3 3"
                          dot={(dotProps: ActualDotProps) => {
                            const marker = dotProps.payload?.guidMarkers?.[peer.ticker];
                            if (
                              !marker ||
                              typeof dotProps.cx !== 'number' ||
                              typeof dotProps.cy !== 'number' ||
                              !Number.isFinite(dotProps.cx) ||
                              !Number.isFinite(dotProps.cy)
                            ) {
                              return (
                                <g key={`guid-hi-empty-${peer.ticker}-${dotProps.index ?? 0}`} />
                              );
                            }
                            return (
                              <circle
                                key={`guid-hi-${peer.ticker}-${dotProps.index ?? 0}`}
                                cx={dotProps.cx}
                                cy={dotProps.cy}
                                r={2.75}
                                fill={dotBg}
                                stroke={peerColor}
                                strokeOpacity={0.8}
                                strokeWidth={1.35}
                              />
                            );
                          }}
                          activeDot={false}
                          isAnimationActive={false}
                          connectNulls
                        />,
                        <Line
                          key={`${peer.ticker}-guid-low`}
                          yAxisId={peerYAxisId}
                          type="linear"
                          dataKey={lowKey}
                          name={`${peer.ticker} Guidance Low`}
                          stroke={peerColor}
                          strokeOpacity={0.62}
                          strokeWidth={1.35}
                          strokeDasharray="2 4"
                          dot={(dotProps: ActualDotProps) => {
                            const marker = dotProps.payload?.guidMarkers?.[peer.ticker];
                            if (
                              !marker ||
                              typeof dotProps.cx !== 'number' ||
                              typeof dotProps.cy !== 'number' ||
                              !Number.isFinite(dotProps.cx) ||
                              !Number.isFinite(dotProps.cy)
                            ) {
                              return (
                                <g key={`guid-lo-empty-${peer.ticker}-${dotProps.index ?? 0}`} />
                              );
                            }
                            return (
                              <circle
                                key={`guid-lo-${peer.ticker}-${dotProps.index ?? 0}`}
                                cx={dotProps.cx}
                                cy={dotProps.cy}
                                r={2.75}
                                fill={dotBg}
                                stroke={peerColor}
                                strokeOpacity={0.8}
                                strokeWidth={1.35}
                              />
                            );
                          }}
                          activeDot={false}
                          isAnimationActive={false}
                          connectNulls
                        />,
                        <Line
                          key={`${peer.ticker}-guid-mid`}
                          yAxisId={peerYAxisId}
                          type="linear"
                          dataKey={midKey}
                          name={`${peer.ticker} Guidance Mid`}
                          stroke={peerColor}
                          strokeOpacity={0.95}
                          strokeWidth={2}
                          strokeDasharray="6 3"
                          dot={(dotProps: ActualDotProps) => {
                            const marker = dotProps.payload?.guidMarkers?.[peer.ticker];
                            if (
                              !marker ||
                              typeof dotProps.cx !== 'number' ||
                              typeof dotProps.cy !== 'number' ||
                              !Number.isFinite(dotProps.cx) ||
                              !Number.isFinite(dotProps.cy)
                            ) {
                              return (
                                <g key={`guid-mid-empty-${peer.ticker}-${dotProps.index ?? 0}`} />
                              );
                            }
                            const verdictStroke = marker.isHistorical
                              ? getMarkerVerdictColor(marker.verdict, isDark)
                              : peerColor;
                            return (
                              <g
                                key={`guid-mid-${peer.ticker}-${marker.entryId}-${dotProps.index ?? 0}`}
                                data-guidance-marker="true"
                                data-guidance-ticker={peer.ticker}
                                data-guidance-period={marker.periodLabel}
                                data-guidance-verdict={marker.verdict}
                                style={{ cursor: 'pointer' }}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  onOpenGuidanceTrail(marker.ticker, marker.entryId);
                                }}
                              >
                                <circle
                                  cx={dotProps.cx}
                                  cy={dotProps.cy}
                                  r={5.25}
                                  fill={marker.isHistorical ? peerColor : dotBg}
                                  stroke={verdictStroke}
                                  strokeWidth={2}
                                />
                                {!marker.isHistorical && (
                                  <circle
                                    cx={dotProps.cx}
                                    cy={dotProps.cy}
                                    r={2}
                                    fill={peerColor}
                                  />
                                )}
                              </g>
                            );
                          }}
                          activeDot={{ r: 5.5, strokeWidth: 2, stroke: peerColor, fill: dotBg }}
                          isAnimationActive={false}
                          connectNulls
                        />,
                      ];
                    })}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {isYZoomed && (
            <PaneVerticalScrollbar
              paneIdx={idx}
              metricLabel={metricDef.shortLabel}
              window={verticalWindow}
              onChange={(next) => onUpdateVerticalWindow(pane.id, () => next)}
            />
          )}
        </div>
      )}
    </div>
  );
}
