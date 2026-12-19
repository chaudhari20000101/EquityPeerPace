import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Bookmark,
  Calculator,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  FileDown,
  Flag,
  Focus,
  GripVertical,
  Info,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ChartGuidanceMarkerMeta,
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  GuidanceMetric,
  GuidanceRevisionDirection,
  GuidanceVerdict,
  ManagementGuidance,
  MetricKey,
  MetricUnit,
  PriceDataSource,
  SavedChartLayout,
  TimeframeRange,
} from '../types/financial.ts';
import {
  METRIC_CATEGORIES,
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  clampZoomWindow,
  computePeerAxisDomains,
  getAvailableMetricOptions,
  getInitialZoomWindowForTimeframe,
  getMetricDefinition,
  getMetricDerivationNote,
  zoomWindowAroundCenter,
  type AlignedChartRow,
  type ZoomWindow,
} from '../utils/valuation.ts';
import {
  BUILT_IN_CHART_LAYOUTS,
  computeValuationBandStats,
  isValuationBandSupportedMetric,
} from '../utils/chartEnhancements.ts';
import {
  buildChartEventMarkers,
  loadShowChartEvents,
  saveShowChartEvents,
  type ChartEventMarker,
} from '../utils/valuationScenarios.ts';
import {
  applyMultiPeerGuidanceOverlayToPaneRows,
  getGuidanceSourceLabel,
  getMaxForwardGuidanceDateMsForPeers,
  getPeerGuidanceDataKeys,
  isGuidanceDataKey,
  isGuidanceOverlaySupportedMetric,
  isLowerBetterMetric,
} from '../utils/guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatFullDate,
  formatIndianNumber,
  formatMultiple,
  formatPercent,
  formatShortDate,
  getPeerColor,
} from '../utils/formatters.ts';
import { TimelineZoomBar } from './TimelineZoomBar.tsx';
import { MetricSelectorDropdown } from './MetricSelectorDropdown.tsx';
import { CustomFormulaModal } from './CustomFormulaModal.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import {
  DEFAULT_VERTICAL_WINDOW,
  MIN_VERTICAL_SPAN,
  VERTICAL_PAN_STEP_RATIO,
  VERTICAL_ZOOM_IN_FACTOR,
  VERTICAL_ZOOM_OUT_FACTOR,
  applyVerticalWindowToDomain,
  computeBaseSharedDomain,
  formatZoomAwareAxisTick,
  getVerticalScrollTopRatio,
  getVerticalZoomLevel,
  isDefaultVerticalWindow,
  panVerticalWindow,
  setVerticalWindowFromScrollTop,
  zoomVerticalWindow,
  type VerticalWindow,
} from '../utils/chartVerticalZoom.ts';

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

// Multi-peer guidance lines use namespaced keys checked via isGuidanceDataKey()

interface PaneVerticalScrollbarProps {
  paneIdx: number;
  metricLabel: string;
  window: VerticalWindow;
  onChange: (next: VerticalWindow) => void;
}

function PaneVerticalScrollbar({
  paneIdx,
  metricLabel,
  window,
  onChange,
}: PaneVerticalScrollbarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ startY: number; startRatio: number } | null>(null);

  const span = Math.max(MIN_VERTICAL_SPAN, window.top - window.bottom);
  const thumbHeightPct = Math.min(90, Math.max(12, span * 100));
  const scrollTopRatio = getVerticalScrollTopRatio(window);
  const thumbTopPct = scrollTopRatio * (100 - thumbHeightPct);

  const applyRatioFromClientY = (clientY: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const thumbPx = (thumbHeightPct / 100) * rect.height;
    const usablePx = Math.max(1, rect.height - thumbPx);
    const ratio = (clientY - rect.top - thumbPx / 2) / usablePx;
    onChange(setVerticalWindowFromScrollTop(window, ratio));
  };

  const handleTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.target as HTMLElement;
    const isThumb = Boolean(target.closest('[data-y-thumb="true"]'));
    if (isThumb) {
      dragStateRef.current = { startY: e.clientY, startRatio: scrollTopRatio };
    } else {
      dragStateRef.current = null;
      applyRatioFromClientY(e.clientY);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleTrackPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const track = trackRef.current;
    if (!track) return;
    if (dragStateRef.current) {
      const rect = track.getBoundingClientRect();
      const thumbPx = (thumbHeightPct / 100) * rect.height;
      const usablePx = Math.max(1, rect.height - thumbPx);
      const deltaRatio = (e.clientY - dragStateRef.current.startY) / usablePx;
      onChange(setVerticalWindowFromScrollTop(window, dragStateRef.current.startRatio + deltaRatio));
    } else {
      applyRatioFromClientY(e.clientY);
    }
  };

  const handleTrackPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current = null;
  };

  const handleRailWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const direction = e.deltaY < 0 ? 1 : -1;
    onChange(panVerticalWindow(window, direction * 0.2));
  };

  const handleRailKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(panVerticalWindow(window, VERTICAL_PAN_STEP_RATIO));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(panVerticalWindow(window, -VERTICAL_PAN_STEP_RATIO));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(setVerticalWindowFromScrollTop(window, 0));
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(setVerticalWindowFromScrollTop(window, 1));
    }
  };

  return (
    <div
      className="flex flex-col items-center justify-center py-4 pr-2.5 pl-0.5 shrink-0"
      title={`Scroll ${metricLabel} Y-axis vertically (drag or wheel over bar)`}
    >
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`Vertical scroll for ${metricLabel} chart`}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((1 - scrollTopRatio) * 100)}
        data-testid={`pane-y-scrollbar-${paneIdx}`}
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={handleTrackPointerUp}
        onPointerCancel={handleTrackPointerUp}
        onWheel={handleRailWheel}
        onKeyDown={handleRailKeyDown}
        className="relative w-3.5 h-full rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 select-none touch-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/40"
      >
        <div
          data-y-thumb="true"
          data-testid={`pane-y-scroll-thumb-${paneIdx}`}
          style={{
            height: `${thumbHeightPct}%`,
            top: `${thumbTopPct}%`,
          }}
          className="absolute inset-x-0.5 rounded-sm bg-blue-700/75 hover:bg-blue-700 dark:bg-blue-400/75 dark:hover:bg-blue-400 transition-colors cursor-grab active:cursor-grabbing flex items-center justify-center"
        >
          <span className="w-1.5 h-0.5 rounded-full bg-white/80 dark:bg-slate-950/70" />
        </div>
      </div>
    </div>
  );
}

function formatTooltipValue(
  value: number,
  unit: MetricUnit,
  fairComparison: boolean,
): string {
  if (fairComparison) return formatPercent(value, 1, true);
  if (unit === 'INR') return formatCurrencyInr(value, 1);
  if (unit === 'Cr') return formatCrores(value, 0);
  if (unit === '%') return formatPercent(value, 1);
  if (unit === 'days') return `${formatIndianNumber(value, 0)} days`;
  if (unit === 'count') return formatIndianNumber(Math.round(value), 0);
  return formatMultiple(value, 1);
}

function getMarkerVerdictColor(verdict: GuidanceVerdict, isDark = false): string {
  switch (verdict) {
    case 'beat':
      return isDark ? '#34D399' : '#15803D';
    case 'missed':
      return isDark ? '#F87171' : '#DC2626';
    case 'in_range':
    default:
      return isDark ? '#60A5FA' : '#1D4ED8';
  }
}

function formatVerdictLabel(verdict: GuidanceVerdict): { text: string; className: string } {
  switch (verdict) {
    case 'beat':
      return { text: 'Beat', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'in_range':
      return { text: 'In-Range', className: 'text-blue-700 dark:text-blue-400' };
    case 'missed':
      return { text: 'Missed', className: 'text-red-700 dark:text-red-400' };
    default:
      return { text: 'Forward Target', className: 'text-blue-700 dark:text-blue-400' };
  }
}

function formatDirectionSummary(
  dir: GuidanceRevisionDirection,
  metric?: GuidanceMetric,
): {
  text: string;
  className: string;
} {
  const lowerBetter = metric ? isLowerBetterMetric(metric) : false;
  switch (dir) {
    case 'raised':
      return {
        text: '↑ Raised',
        className: lowerBetter
          ? 'text-red-700 dark:text-red-400'
          : 'text-emerald-700 dark:text-emerald-400',
      };
    case 'lowered':
      return {
        text: '↓ Lowered',
        className: lowerBetter
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
      };
    case 'narrowed':
      return { text: '↔ Narrowed', className: 'text-blue-700 dark:text-blue-400' };
    case 'widened':
      return { text: '↔ Widened', className: 'text-amber-700 dark:text-amber-400' };
    case 'reiterated':
      return { text: '→ Reiterated', className: 'text-slate-600 dark:text-slate-400' };
    default:
      return { text: '• Initial', className: 'text-slate-600 dark:text-slate-400' };
  }
}

interface CustomTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
  payload?: AlignedChartRow;
}

interface ActualDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: AlignedChartRow;
}

function formatBackupPriceSourceLabel(source?: PriceDataSource): string | null {
  switch (source) {
    case 'moneycontrol':
      return 'Moneycontrol';
    case 'groww':
      return 'Groww';
    case 'csv':
      return 'CSV';
    default:
      return null;
  }
}

function ChartTooltipContent({
  active,
  payload,
  unit,
  fairComparison,
  peerOrder,
  peerColorByTicker,
  priceSourceByTicker,
  showPriceSource,
  eventMarkersByDate,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  unit: MetricUnit;
  fairComparison: boolean;
  peerOrder: string[];
  peerColorByTicker: Record<string, string>;
  priceSourceByTicker: Record<string, PriceDataSource | undefined>;
  showPriceSource: boolean;
  eventMarkersByDate?: Record<string, ChartEventMarker>;
}) {
  if (!active || !payload || payload.length === 0) return null;

  const rowMeta = payload[0]?.payload;
  const dateLabel = rowMeta?.date ? formatFullDate(rowMeta.date) : '';
  const eventAtDate = rowMeta?.date ? eventMarkersByDate?.[rowMeta.date] : undefined;

  const markerMap = rowMeta?.guidMarkers;
  const visibleMarkers: ChartGuidanceMarkerMeta[] = [];
  if (markerMap) {
    for (const ticker of peerOrder) {
      const m = markerMap[ticker];
      if (m) visibleMarkers.push(m);
    }
  } else if (rowMeta?.guidMarker) {
    visibleMarkers.push(rowMeta.guidMarker);
  }

  const peerEntries = payload.filter(
    (entry) =>
      entry.dataKey &&
      !isGuidanceDataKey(String(entry.dataKey)) &&
      typeof entry.value === 'number' &&
      Number.isFinite(entry.value),
  );

  if (peerEntries.length === 0 && visibleMarkers.length === 0) return null;

  return (
    <div className="bg-white/98 dark:bg-slate-900/98 border border-slate-200 dark:border-slate-700 shadow-lg rounded-md px-3 py-2.5 text-xs min-w-[235px] max-w-[310px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
        <span className="font-semibold text-slate-900 dark:text-slate-100">{dateLabel}</span>
        {rowMeta?.isFuture && (
          <span className="text-[10px] font-mono uppercase tracking-wider text-blue-700 dark:text-blue-400 font-semibold">
            Guided
          </span>
        )}
      </div>

      {peerEntries.length > 0 && (
        <div className="space-y-1">
          {peerEntries
            .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
            .map((entry) => {
              const tickerKey = String(entry.dataKey);
              const actualPeriod = rowMeta?.actualDots?.[tickerKey];
              const rawVal = rowMeta?.rawValues?.[tickerKey];
              const hasRaw =
                fairComparison && typeof rawVal === 'number' && Number.isFinite(rawVal);
              const backupSourceLabel = showPriceSource
                ? formatBackupPriceSourceLabel(priceSourceByTicker[tickerKey])
                : null;
              return (
                <div
                  key={tickerKey}
                  className="flex items-center justify-between gap-4"
                >
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                    <span
                      className={`w-2 h-2 shrink-0 ${
                        actualPeriod ? 'rounded-full ring-2 ring-slate-200 dark:ring-slate-700' : 'rounded-xs'
                      }`}
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="font-mono">{entry.name}</span>
                    {actualPeriod && (
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        · {actualPeriod}
                      </span>
                    )}
                    {backupSourceLabel && (
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        · {backupSourceLabel}
                      </span>
                    )}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatTooltipValue(entry.value as number, unit, fairComparison)}
                    {hasRaw && (
                      <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">
                        ({formatTooltipValue(rawVal, unit, false)})
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
        </div>
      )}

      {visibleMarkers.length > 0 && (
        <div
          className={`${
            peerEntries.length > 0 ? 'mt-2 pt-2 border-t border-slate-100 dark:border-slate-800' : ''
          } space-y-2`}
        >
          {visibleMarkers.length > 1 && (
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              Guided Targets ({visibleMarkers.length} peers)
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 space-y-2">
            {visibleMarkers.map((marker, idx) => {
              const verdictInfo = formatVerdictLabel(marker.verdict);
              const dirInfo = formatDirectionSummary(marker.latestDirection, marker.metric);
              const swatchColor = peerColorByTicker[marker.ticker] ?? '#60A5FA';
              const isEstimated = marker.guidanceBasis === 'estimated';
              const sourceLabel = marker.latestSourceType
                ? getGuidanceSourceLabel(marker.latestSourceType)
                : null;
              return (
                <div
                  key={`${marker.ticker}-${marker.entryId}`}
                  className={idx > 0 ? 'pt-2 space-y-0.5' : 'space-y-0.5'}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-slate-100 min-w-0">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: swatchColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {marker.ticker} · {marker.periodLabel}
                        {isEstimated && (
                          <span className="ml-1 font-sans text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                            · Estimated
                          </span>
                        )}
                      </span>
                    </span>
                    <span className={`font-semibold text-[11px] whitespace-nowrap ${verdictInfo.className}`}>
                      {verdictInfo.text}
                    </span>
                  </div>

                  {visibleMarkers.length === 1 && marker.rawPhrase && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 italic truncate">
                      “{marker.rawPhrase}”
                    </div>
                  )}

                  {marker.derivationBasis && (
                    <div className="text-[10.5px] text-amber-800 dark:text-amber-300 leading-snug line-clamp-2">
                      Basis: {marker.derivationBasis}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5 pt-0.5 font-mono tabular-nums text-[11px]">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">L:</span>{' '}
                      <span className="text-slate-900 dark:text-slate-100">
                        {formatTooltipValue(marker.low, marker.unit, false)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">M:</span>{' '}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatTooltipValue(marker.mid, marker.unit, false)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">H:</span>{' '}
                      <span className="text-slate-900 dark:text-slate-100">
                        {formatTooltipValue(marker.high, marker.unit, false)}
                      </span>
                    </div>
                  </div>

                  {marker.actual !== null && (
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                      <span>Actual:</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatTooltipValue(marker.actual, marker.unit, false)}
                        {marker.variancePct !== null && (
                          <span className={`ml-1 ${verdictInfo.className}`}>
                            ({formatPercent(marker.variancePct, 1, true)})
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      Rev ({marker.latestAsOfQuarter}):
                    </span>
                    <span className={`font-semibold ${dirInfo.className}`}>
                      {dirInfo.text}
                      {marker.revisionCount > 1 ? ` · ${marker.revisionCount} calls` : ''}
                    </span>
                  </div>

                  {(marker.latestSpeaker || sourceLabel) && (
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {[marker.latestSpeaker, sourceLabel].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="text-[10px] text-blue-700 dark:text-blue-400 font-medium pt-0.5">
            Click any peer marker for full Q1→Q4 revision trail &amp; drivers
          </div>
        </div>
      )}

      {eventAtDate && (
        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                eventAtDate.kind === 'guidance_revision'
                  ? eventAtDate.direction === 'raised'
                    ? 'bg-emerald-500'
                    : eventAtDate.direction === 'lowered'
                      ? 'bg-red-500'
                      : 'bg-blue-500'
                  : 'bg-slate-400'
              }`}
            />
            <span className="text-slate-800 dark:text-slate-100">{eventAtDate.title}</span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
            {eventAtDate.detail}
          </div>
        </div>
      )}
    </div>
  );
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
  const { isDark } = useTheme();
  const {
    user,
    cloudResearchState,
    cloudResearchLoaded,
    patchUserResearchStateInCloud,
  } = useAuth();
  const [draggedPaneIdx, setDraggedPaneIdx] = useState<number | null>(null);
  const [dragOverPaneIdx, setDragOverPaneIdx] = useState<number | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showValuationBands, setShowValuationBands] = useState(true);
  const [showEvents, setShowEvents] = useState<boolean>(() => loadShowChartEvents());
  const appliedCloudEventsUidRef = useRef<string | null>(null);
  const eventsPatchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user) {
      appliedCloudEventsUidRef.current = null;
      return;
    }
    if (!cloudResearchLoaded || !cloudResearchState) return;
    if (appliedCloudEventsUidRef.current === user.uid) return;
    appliedCloudEventsUidRef.current = user.uid;
    setShowEvents(cloudResearchState.showChartEvents);
    saveShowChartEvents(cloudResearchState.showChartEvents);
  }, [user, cloudResearchLoaded, cloudResearchState]);

  useEffect(() => {
    return () => {
      if (eventsPatchTimerRef.current !== null) {
        window.clearTimeout(eventsPatchTimerRef.current);
      }
    };
  }, []);

  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isLayoutsOpen, setIsLayoutsOpen] = useState(false);
  const [newLayoutName, setNewLayoutName] = useState('');
  const [collapsedPaneIds, setCollapsedPaneIds] = useState<Set<string>>(() => new Set());
  const layoutsPopoverRef = useRef<HTMLDivElement | null>(null);
  const [verticalWindowsByPaneId, setVerticalWindowsByPaneId] = useState<
    Record<string, VerticalWindow>
  >({});

  useEffect(() => {
    if (!isLayoutsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (layoutsPopoverRef.current && !layoutsPopoverRef.current.contains(e.target as Node)) {
        setIsLayoutsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isLayoutsOpen]);

  const togglePaneMinimized = (paneId: string) => {
    setCollapsedPaneIds((prev) => {
      const next = new Set(prev);
      if (next.has(paneId)) next.delete(paneId);
      else next.add(paneId);
      return next;
    });
  };

  const updatePaneVerticalWindow = (
    paneId: string,
    updater: (prev: VerticalWindow) => VerticalWindow,
  ) => {
    setVerticalWindowsByPaneId((prevMap) => {
      const current = prevMap[paneId] ?? DEFAULT_VERTICAL_WINDOW;
      const next = updater(current);
      if (isDefaultVerticalWindow(next)) {
        if (!(paneId in prevMap)) return prevMap;
        const nextMap = { ...prevMap };
        delete nextMap[paneId];
        return nextMap;
      }
      return { ...prevMap, [paneId]: next };
    });
  };

  const resetPaneVerticalWindow = (paneId: string) => {
    setVerticalWindowsByPaneId((prevMap) => {
      if (!(paneId in prevMap)) return prevMap;
      const nextMap = { ...prevMap };
      delete nextMap[paneId];
      return nextMap;
    });
  };

  const handlePaneMetricChangeWithReset = (paneId: string, nextMetric: MetricKey) => {
    resetPaneVerticalWindow(paneId);
    onPaneMetricChange(paneId, nextMetric);
  };

  const handleRemovePaneWithReset = (paneId: string) => {
    resetPaneVerticalWindow(paneId);
    onRemovePane(paneId);
  };

  const handlePaneWheel = (paneId: string, e: ReactWheelEvent<HTMLDivElement>) => {
    // Allow Alt + Wheel to zoom/pan a specific pane vertically without hijacking page scroll
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.shiftKey) {
      const direction = e.deltaY < 0 ? 1 : -1;
      updatePaneVerticalWindow(paneId, (prev) => panVerticalWindow(prev, direction * 0.2));
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const anchorRatio =
      rect.height > 0 ? 1 - (e.clientY - rect.top) / rect.height : 0.5;
    const factor = e.deltaY < 0 ? VERTICAL_ZOOM_IN_FACTOR : VERTICAL_ZOOM_OUT_FACTOR;
    updatePaneVerticalWindow(paneId, (prev) => zoomVerticalWindow(prev, factor, anchorRatio));
  };

  const activeSoloTicker =
    soloTicker && peers.length > 1 && peers.some((p) => p.ticker === soloTicker)
      ? soloTicker
      : null;

  const visiblePeersWithIdx = useMemo(() => {
    const indexed = peers.map((peer, peerIdx) => ({ peer, peerIdx }));
    if (activeSoloTicker) {
      return indexed.filter(({ peer }) => peer.ticker === activeSoloTicker);
    }
    return indexed.filter(({ peer }) => !hiddenTickers.has(peer.ticker));
  }, [peers, hiddenTickers, activeSoloTicker]);

  const isSingleVisible = visiblePeersWithIdx.length === 1;
  // Auto-switch to actual native values when only 1 stock is visible (basket of 1 or Solo mode)
  const effectiveFairComparison = isSingleVisible ? false : fairComparison;
  const isMultiYAxisActive = !isSingleVisible && !effectiveFairComparison && multiYAxis;
  const useMultiYAxis = isMultiYAxisActive && visiblePeersWithIdx.length > 0;

  const visiblePeers = useMemo(
    () => visiblePeersWithIdx.map(({ peer }) => peer),
    [visiblePeersWithIdx],
  );

  const peerColorByTicker = useMemo(() => {
    const map: Record<string, string> = {};
    peers.forEach((peer, idx) => {
      map[peer.ticker] = getPeerColor(idx, isDark);
    });
    return map;
  }, [peers, isDark]);

  const priceSourceByTicker = useMemo(() => {
    const map: Record<string, PriceDataSource | undefined> = {};
    peers.forEach((peer) => {
      map[peer.ticker] = peer.priceSource;
    });
    return map;
  }, [peers]);

  // Guidance overlays apply to EVERY visible peer that has guidance entries (both All Peers & Solo views)
  const visibleGuidedPeers = useMemo(
    () =>
      visiblePeersWithIdx.filter(
        ({ peer }) => (guidanceByTicker[peer.ticker]?.entries?.length ?? 0) > 0,
      ),
    [visiblePeersWithIdx, guidanceByTicker],
  );
  const hasAnyGuidanceEntries = visibleGuidedPeers.length > 0;

  // Extend the shared weekly timeline to the furthest forward guidance horizon across ALL visible guided peers
  const hasGuidedFundamentalPane = useMemo(
    () => panes.some((p) => isGuidanceOverlaySupportedMetric(p.metric)),
    [panes],
  );

  const forwardEndMs = useMemo(() => {
    if (!showGuidanceOverlay || !hasGuidedFundamentalPane) return null;
    return getMaxForwardGuidanceDateMsForPeers(visiblePeers, guidanceByTicker, reportingLagDays);
  }, [
    showGuidanceOverlay,
    hasGuidedFundamentalPane,
    visiblePeers,
    guidanceByTicker,
    reportingLagDays,
  ]);

  // Build full 5Y master timeline (+ forward weekly slots only when real/custom forward guidance exists)
  const fullMasterTimeline = useMemo(
    () => buildMasterWeeklyTimeline(peers, '5y', forwardEndMs),
    [peers, forwardEndMs],
  );

  const lastHistoricalDate = useMemo(() => {
    for (let i = fullMasterTimeline.length - 1; i >= 0; i--) {
      if (!fullMasterTimeline[i].isFuture) return fullMasterTimeline[i].date;
    }
    return null;
  }, [fullMasterTimeline]);

  const [zoomWindow, setZoomWindow] = useState<ZoomWindow>(() =>
    getInitialZoomWindowForTimeframe(fullMasterTimeline, timeframe),
  );

  // Sync zoom window cleanly whenever timeframe preset or timeline length changes
  useEffect(() => {
    setZoomWindow(getInitialZoomWindowForTimeframe(fullMasterTimeline, timeframe));
  }, [fullMasterTimeline.length, timeframe]);

  const safeZoomWindow = useMemo(
    () => clampZoomWindow(zoomWindow.start, zoomWindow.end, fullMasterTimeline.length),
    [zoomWindow.start, zoomWindow.end, fullMasterTimeline.length],
  );

  const focalPeer = useMemo(
    () => peers.find((p) => p.ticker === focalTicker) ?? peers[0] ?? null,
    [peers, focalTicker],
  );

  const paneDatasets = useMemo(() => {
    return panes.map((pane) => {
      const baseData = buildAlignedPaneData({
        peers,
        timeline: fullMasterTimeline,
        zoomWindow: safeZoomWindow,
        metric: pane.metric,
        fairComparison: effectiveFairComparison,
        reportingLagDays,
        customMetrics,
      });

      if (!showGuidanceOverlay || !hasAnyGuidanceEntries) {
        return {
          pane,
          data: baseData,
          hasGuidanceSeries: false,
          guidedTickers: [] as string[],
        };
      }

      const overlaid = applyMultiPeerGuidanceOverlayToPaneRows({
        rows: baseData,
        peers: visiblePeers,
        guidanceByTicker,
        metric: pane.metric,
        fairComparison: effectiveFairComparison,
        reportingLagDays,
      });

      return {
        pane,
        data: overlaid.rows,
        hasGuidanceSeries: overlaid.hasGuidanceSeries,
        guidedTickers: overlaid.guidedTickers,
      };
    });
  }, [
    panes,
    peers,
    visiblePeers,
    fullMasterTimeline,
    safeZoomWindow,
    effectiveFairComparison,
    reportingLagDays,
    showGuidanceOverlay,
    hasAnyGuidanceEntries,
    guidanceByTicker,
    customMetrics,
  ]);

  const handleChartWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    // Allow Ctrl/Cmd/Shift + Wheel to zoom all panes without blocking normal page scroll
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 0.8 : 1.25;
    setZoomWindow((prev) => zoomWindowAroundCenter(prev, fullMasterTimeline.length, factor));
  };

  const availableMetricOptions = useMemo(
    () => getAvailableMetricOptions(peers, customMetrics),
    [peers, customMetrics],
  );

  const hasAnyValuationPane = useMemo(
    () => panes.some((p) => isValuationBandSupportedMetric(p.metric)),
    [panes],
  );

  const availableCategories = useMemo(
    () =>
      METRIC_CATEGORIES.map((category) => ({
        category,
        options: availableMetricOptions.filter((m) => m.category === category),
      })).filter((group) => group.options.length > 0),
    [availableMetricOptions],
  );

  const handleExportPdf = () => {
    if (exportingPdf || peers.length === 0 || paneDatasets.length === 0) return;
    setExportingPdf(true);
    window.requestAnimationFrame(() => {
      void (async () => {
        try {
          const { exportChartsToPdf } = await import('../utils/pdfChartExport.ts');
          exportChartsToPdf({
            peers,
            visiblePeersWithIdx,
            paneDatasets,
            availableMetricOptions,
            timeline: fullMasterTimeline,
            zoomWindow: safeZoomWindow,
            timeframe,
            fairComparison: effectiveFairComparison,
            multiYAxis,
            reportingLagDays,
            showGuidanceOverlay,
            focalTicker,
            soloTicker: activeSoloTicker,
            hiddenTickers,
            lastHistoricalDate,
            hasForwardGuidance: Boolean(forwardEndMs),
          });
        } finally {
          setExportingPdf(false);
        }
      })();
    });
  };

  return (
    <section
      id="charts"
      aria-label="Synchronized multi-pane comparison charts"
      className="space-y-4 scroll-mt-28"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              data-testid="collapse-section-charts-btn"
              aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Expand Charts section' : 'Collapse Charts section'}
              className="mt-0.5 p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Synchronized Multi-Pane Line Charts
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Weekly aligned timeline ({panes.length} {panes.length === 1 ? 'pane' : 'panes'})
              {' · '}
              {isSingleVisible
                ? activeSoloTicker
                  ? `Solo view (${activeSoloTicker}) · actual values`
                  : 'Single-stock view · actual values'
                : effectiveFairComparison
                  ? 'Indexed to 0% at zoomed window start'
                  : useMultiYAxis
                    ? 'Independent Y-axis per peer (auto-fit to pane height)'
                    : 'Absolute values (shared Y-axis)'}
              {' · '}
              {reportingLagDays > 0
                ? `Quarterly results offset +${reportingLagDays}d for realistic announcement lag`
                : 'Quarterly results aligned to raw quarter-end dates'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Saved & Preset Chart Layouts Menu */}
          {onApplyLayout && (
            <div ref={layoutsPopoverRef} className="relative">
              <button
                type="button"
                data-testid="chart-layouts-menu-btn"
                aria-expanded={isLayoutsOpen}
                onClick={() => setIsLayoutsOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>Layouts</span>
                <ChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
              </button>

              {isLayoutsOpen && (
                <div
                  data-testid="chart-layouts-popover"
                  className="absolute right-0 mt-1.5 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl z-50 p-3 space-y-3"
                >
                  {onSaveLayout && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = newLayoutName.trim();
                        if (!trimmed) return;
                        onSaveLayout(trimmed);
                        setNewLayoutName('');
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        data-testid="save-chart-layout-input"
                        value={newLayoutName}
                        onChange={(e) => setNewLayoutName(e.target.value)}
                        placeholder="Save current panes as..."
                        className="flex-1 min-w-0 h-7 px-2 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                      <button
                        type="submit"
                        data-testid="save-chart-layout-btn"
                        disabled={!newLayoutName.trim()}
                        className="h-7 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-45 rounded cursor-pointer whitespace-nowrap"
                      >
                        Save
                      </button>
                    </form>
                  )}

                  {savedLayouts.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Your Saved Layouts
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {savedLayouts.map((layout) => (
                          <div
                            key={layout.id}
                            className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded hover:bg-slate-50 dark:hover:bg-slate-800/70"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onApplyLayout(layout);
                                setIsLayoutsOpen(false);
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {layout.name}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {layout.metrics.length} panes
                              </div>
                            </button>
                            {onDeleteLayout && (
                              <button
                                type="button"
                                onClick={() => onDeleteLayout(layout.id)}
                                aria-label={`Delete layout ${layout.name}`}
                                className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Institutional Presets
                    </div>
                    <div className="space-y-1">
                      {BUILT_IN_CHART_LAYOUTS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`apply-layout-${preset.id}`}
                          onClick={() => {
                            onApplyLayout(preset);
                            setIsLayoutsOpen(false);
                          }}
                          className="w-full text-left px-2 py-1.5 rounded hover:bg-blue-50/70 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {preset.name}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {preset.metrics.length} panes
                            </span>
                          </div>
                          {preset.description && (
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                              {preset.description}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {onSaveCustomMetric && (
            <button
              type="button"
              data-testid="open-custom-ratio-btn"
              onClick={() => setIsCustomModalOpen(true)}
              title="Define custom ratio formulas across metrics (e.g. P/E ÷ ROE or FCF conversion)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span>Custom Ratio{customMetrics.length > 0 ? ` (${customMetrics.length})` : ''}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf || peers.length === 0 || paneDatasets.length === 0}
            data-testid="export-charts-pdf-btn"
            title="Export current multi-pane charts, applied filters, zoom window, and visible guidance overlays as a high-resolution PDF report"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed shadow-xs"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exportingPdf ? 'Exporting PDF...' : 'Export PDF'}</span>
          </button>
          {!isDefaultPanes && (
            <button
              type="button"
              onClick={onResetDefaultPanes}
              data-testid="reset-default-panes-btn"
              title="Restore default parameter panes for this basket"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddPane}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Chart Pane</span>
          </button>
        </div>
      </div>

      {!isCollapsed && (
      <>
      {/* Interactive Peer Series Legend + Valuation Bands + Guidance Overlay Toggle + Solo Dropdown */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {activeSoloTicker ? 'Solo Stock:' : 'Toggle Series:'}
        </span>
        {peers.map((peer, idx) => {
          const isHidden = activeSoloTicker
            ? peer.ticker !== activeSoloTicker
            : hiddenTickers.has(peer.ticker);
          const color = getPeerColor(idx, isDark);
          return (
            <button
              key={peer.ticker}
              type="button"
              onClick={() => onTogglePeerVisibility(peer.ticker)}
              aria-pressed={!isHidden}
              title={
                activeSoloTicker
                  ? peer.ticker === activeSoloTicker
                    ? `${peer.ticker} isolated in Solo view`
                    : `Switch Solo view to ${peer.ticker}`
                  : `Toggle ${peer.ticker} visibility on charts`
              }
              className={`inline-flex items-center gap-1.5 text-xs font-medium transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded px-1 py-0.5 whitespace-nowrap shrink-0 ${
                isHidden ? 'opacity-35 line-through text-slate-500 dark:text-slate-500' : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              <span
                className="w-3 h-0.5 rounded-xs shrink-0"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              />
              <span className="font-mono font-semibold">{peer.ticker}</span>
            </button>
          );
        })}

        <div className="sm:ml-auto flex flex-wrap items-center gap-2.5 shrink-0">
          {hasAnyValuationPane && (
            <button
              type="button"
              data-testid="toggle-valuation-bands-btn"
              aria-pressed={showValuationBands && !effectiveFairComparison}
              disabled={effectiveFairComparison}
              onClick={() => setShowValuationBands((v) => !v)}
              title={
                effectiveFairComparison
                  ? 'Disable Fair Comparison % mode to overlay Median and ±1 SD valuation bands'
                  : 'Show or hide historical Median and ±1 SD valuation bands for the focal/sole peer'
              }
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                showValuationBands && !effectiveFairComparison
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 dark:border-amber-600 text-amber-900 dark:text-amber-200'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bands: {showValuationBands && !effectiveFairComparison ? 'On' : 'Off'}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="toggle-chart-events-btn"
            aria-pressed={showEvents}
            onClick={() =>
              setShowEvents((prev) => {
                const next = !prev;
                saveShowChartEvents(next);
                if (user) {
                  if (eventsPatchTimerRef.current !== null) {
                    window.clearTimeout(eventsPatchTimerRef.current);
                  }
                  eventsPatchTimerRef.current = window.setTimeout(() => {
                    void patchUserResearchStateInCloud({ showChartEvents: next });
                  }, 1000);
                }
                return next;
              })
            }
            title="Show or hide inline earnings release & guidance revision event markers on all chart panes"
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              showEvents
                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-600 text-indigo-800 dark:text-indigo-200'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Events: {showEvents ? 'On' : 'Off'}</span>
          </button>

          {hasAnyGuidanceEntries && (
            <button
              type="button"
              data-testid="toggle-guidance-overlay"
              aria-pressed={showGuidanceOverlay}
              onClick={onToggleGuidanceOverlay}
              title={`Show or hide Low/Mid/High guidance lines for ${visibleGuidedPeers
                .map(({ peer }) => peer.ticker)
                .join(', ')} on fundamental chart panes`}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                showGuidanceOverlay
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 dark:border-blue-500 text-blue-900 dark:text-blue-200'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {showGuidanceOverlay ? (
                <Eye className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              )}
              <span>
                Guidance (
                {visibleGuidedPeers.length === 1
                  ? visibleGuidedPeers[0].peer.ticker
                  : `${visibleGuidedPeers.length} peers`}
                ): {showGuidanceOverlay ? 'On' : 'Off'}
              </span>
            </button>
          )}

          {peers.length > 1 && (
            <div className="flex items-center gap-2 shrink-0">
              <label
                htmlFor="solo-peer-select"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
              >
                <Focus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>Solo:</span>
              </label>
              <select
                id="solo-peer-select"
                data-testid="solo-select"
                aria-label="Solo stock view"
                value={activeSoloTicker ?? ''}
                onChange={(e) => onSelectSolo(e.target.value || null)}
                className={`h-8 pl-2.5 pr-7 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600 whitespace-nowrap ${
                  activeSoloTicker
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 dark:border-blue-500 text-blue-900 dark:text-blue-200'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                <option value="">All Peers</option>
                {peers.map((peer) => (
                  <option key={peer.ticker} value={peer.ticker}>
                    {peer.ticker}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Shared X-Axis Zoom & Scroll Bar applying to ALL panes */}
      {fullMasterTimeline.length > 1 && (
        <TimelineZoomBar
          timeline={fullMasterTimeline}
          zoomWindow={safeZoomWindow}
          focalPeer={focalPeer}
          onZoomChange={setZoomWindow}
          onResetZoom={() =>
            setZoomWindow({
              start: 0,
              end: Math.max(0, fullMasterTimeline.length - 1),
            })
          }
        />
      )}

      {/* Compact Pane Quick-Jump Strip */}
      {panes.length > 3 && (
        <div
          data-testid="pane-jump-strip"
          aria-label="Jump to chart pane"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 mr-1">
            Panes ({panes.length}):
          </span>
          {panes.map((pane, idx) => {
            const def = getMetricDefinition(pane.metric, customMetrics);
            return (
              <button
                key={`jump-${pane.id}`}
                type="button"
                onClick={() => {
                  const el = document.getElementById(`chart-pane-${pane.id}`);
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-800 dark:hover:text-blue-300 hover:bg-blue-50/50 dark:hover:bg-blue-950/40 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="font-mono text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{def.shortLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Stacked Synchronized Line Chart Panes (Single-Column Full-Width Stack, Strictly Line Charts) */}
      <div
        className="space-y-3"
        data-testid="chart-pane-stack"
        onWheel={handleChartWheel}
      >
        {paneDatasets.map(({ pane, data, hasGuidanceSeries, guidedTickers }, idx) => {
          const metricDef = getMetricDefinition(pane.metric, customMetrics);
          const derivationNote = getMetricDerivationNote(
            pane.metric,
            reportingLagDays,
            customMetrics,
          );
          const isPaneMinimized = collapsedPaneIds.has(pane.id);
          // Sized so 2 chart panes comfortably fill a 1080p desktop viewport while staying agile on mobile
          const paneHeightClass =
            pane.metric === 'stock_price'
              ? 'h-[300px] md:h-[420px]'
              : 'h-[270px] md:h-[405px]';

          const visibleTickers = visiblePeersWithIdx.map(({ peer }) => peer.ticker);
          const bandAnchorTicker =
            activeSoloTicker ??
            (focalTicker && visibleTickers.includes(focalTicker) ? focalTicker : visibleTickers[0] ?? null);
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
            ? computePeerAxisDomains(
                data,
                visibleTickers,
                hasGuidanceSeries ? guidedTickers : null,
              )
            : null;

          const verticalWindow = verticalWindowsByPaneId[pane.id] ?? DEFAULT_VERTICAL_WINDOW;
          const isYZoomed = !isDefaultVerticalWindow(verticalWindow);
          const yZoomLevel = getVerticalZoomLevel(verticalWindow);
          const canYZoomIn = verticalWindow.top - verticalWindow.bottom > MIN_VERTICAL_SPAN + 1e-3;
          const canYPanUp = isYZoomed && verticalWindow.top < 1 - 1e-3;
          const canYPanDown = isYZoomed && verticalWindow.bottom > 1e-3;

          const baseSharedDomain = !useMultiYAxis
            ? computeBaseSharedDomain(
                data,
                visibleTickers,
                hasGuidanceSeries ? guidedTickers : null,
              )
            : null;
          const zoomedSharedDomain =
            isYZoomed && baseSharedDomain
              ? applyVerticalWindowToDomain(baseSharedDomain, verticalWindow)
              : null;
          const sharedDomainSpan = zoomedSharedDomain
            ? zoomedSharedDomain[1] - zoomedSharedDomain[0]
            : undefined;

          // Prioritize up to 4 visible color-coded Y-axis rails (2 left, 2 right)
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

          const boundaryYAxisId =
            useMultiYAxis
              ? (displayedAxisOrder[0] ?? visibleTickers[0])
              : undefined;

          const isBeingDragged = draggedPaneIdx === idx;
          const isDropTarget =
            dragOverPaneIdx === idx && draggedPaneIdx !== null && draggedPaneIdx !== idx;

          const showBoundaryRef =
            hasGuidanceSeries &&
            Boolean(forwardEndMs) &&
            Boolean(lastHistoricalDate) &&
            data.some((r) => r.date === lastHistoricalDate);

          return (
            <div
              key={pane.id}
              id={`chart-pane-${pane.id}`}
              data-testid={`chart-pane-${idx}`}
              data-pane-id={pane.id}
              data-pane-metric={pane.metric}
              data-has-guidance={hasGuidanceSeries ? 'true' : 'false'}
              data-guided-tickers={guidedTickers.join(',')}
              data-y-zoomed={isYZoomed ? 'true' : 'false'}
              data-y-zoom={yZoomLevel.toFixed(2)}
              onDragOver={(e) => {
                if (draggedPaneIdx === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverPaneIdx !== idx) setDragOverPaneIdx(idx);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedPaneIdx !== null && draggedPaneIdx !== idx) {
                  onReorderPanes(draggedPaneIdx, idx);
                }
                setDraggedPaneIdx(null);
                setDragOverPaneIdx(null);
              }}
              className={`scroll-mt-20 bg-white dark:bg-slate-900 border rounded-md overflow-hidden transition-all ${
                isDropTarget
                  ? 'border-blue-500 ring-2 ring-blue-500/30'
                  : 'border-slate-200 dark:border-slate-800'
              } ${isBeingDragged ? 'opacity-60' : ''}`}
            >
              {/* Pane Header with Drag Handle, Parameter Switcher & Reorder Controls */}
              <div
                draggable={panes.length > 1}
                onDragStart={(e) => {
                  const targetEl = e.target as HTMLElement | null;
                  if (targetEl?.closest('button, input, select, [role="combobox"], [role="listbox"]')) {
                    e.preventDefault();
                    return;
                  }
                  setDraggedPaneIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', String(idx));
                }}
                onDragEnd={() => {
                  setDraggedPaneIdx(null);
                  setDragOverPaneIdx(null);
                }}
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
                    onChange={(nextMetric) => handlePaneMetricChangeWithReset(pane.id, nextMetric)}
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
                          onClick={() => resetPaneVerticalWindow(pane.id)}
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
                            updatePaneVerticalWindow(pane.id, (prev) =>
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
                            updatePaneVerticalWindow(pane.id, (prev) =>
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
                            updatePaneVerticalWindow(pane.id, (prev) =>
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
                            updatePaneVerticalWindow(pane.id, (prev) =>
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

                  {panes.length > 1 && (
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
                        disabled={idx === panes.length - 1}
                        aria-label={`Move Chart ${idx + 1} down`}
                        title="Move pane down"
                        className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {panes.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePaneWithReset(pane.id)}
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
                    onClick={() => togglePaneMinimized(pane.id)}
                    aria-label={
                      isPaneMinimized ? `Expand Chart ${idx + 1}` : `Minimize Chart ${idx + 1}`
                    }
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
                    No <strong className="font-semibold text-slate-700 dark:text-slate-200">{metricDef.label}</strong>{' '}
                    data reported in this timeframe for the currently visible{' '}
                    {visibleTickers.length === 1 ? 'stock' : 'peers'}.
                  </span>
                </div>
              ) : (
                <div
                  data-testid={`pane-chart-surface-${idx}`}
                  onWheel={(e) => handlePaneWheel(pane.id, e)}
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
                        const orientation: 'left' | 'right' =
                          slotPos % 2 === 1 ? 'right' : 'left';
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

                    {/* Historical Valuation Bands (Median, +1 SD, -1 SD) */}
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

                    {/* Inline Earnings & Guidance Revision Event Pins */}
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

                    {/* Peer Metric Lines */}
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

                    {/* Per-Peer Dashed Low / Mid / High Guidance Range Lines (peer-colored on fundamental panes) */}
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
                      onChange={(next) => updatePaneVerticalWindow(pane.id, () => next)}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      </>
      )}

      {onSaveCustomMetric && onDeleteCustomMetric && (
        <CustomFormulaModal
          isOpen={isCustomModalOpen}
          peers={peers}
          availableBuiltInOptions={availableMetricOptions.filter((m) => !m.key.startsWith('custom_'))}
          customMetrics={customMetrics}
          reportingLagDays={reportingLagDays}
          onClose={() => setIsCustomModalOpen(false)}
          onSaveCustomMetric={onSaveCustomMetric}
          onDeleteCustomMetric={onDeleteCustomMetric}
          onAddPaneWithMetric={onAddPaneWithMetric}
        />
      )}
    </section>
  );
}
