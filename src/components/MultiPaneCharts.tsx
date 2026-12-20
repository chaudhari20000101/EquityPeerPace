import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  Calculator,
  ChevronDown,
  ChevronRight,
  FileDown,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  ManagementGuidance,
  MetricKey,
  PriceDataSource,
  SavedChartLayout,
  TimeframeRange,
} from '../types/financial.ts';
import {
  METRIC_CATEGORIES,
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  clampZoomWindow,
  getAvailableMetricOptions,
  getInitialZoomWindowForTimeframe,
  getMetricDefinition,
  zoomWindowAroundCenter,
  type ZoomWindow,
} from '../utils/valuation.ts';
import { isValuationBandSupportedMetric } from '../utils/chartEnhancements.ts';
import {
  loadShowChartEvents,
  saveShowChartEvents,
} from '../utils/valuationScenarios.ts';
import {
  applyMultiPeerGuidanceOverlayToPaneRows,
  getMaxForwardGuidanceDateMsForPeers,
  isGuidanceOverlaySupportedMetric,
} from '../utils/guidance.ts';
import { getPeerColor } from '../utils/formatters.ts';
import { TimelineZoomBar } from './TimelineZoomBar.tsx';
import { CustomFormulaModal } from './CustomFormulaModal.tsx';
import { ChartLayoutsPopover } from './charts/ChartLayoutsPopover.tsx';
import { ChartLegendToolbar } from './charts/ChartLegendToolbar.tsx';
import { ChartPaneCard } from './charts/ChartPaneCard.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import {
  DEFAULT_VERTICAL_WINDOW,
  VERTICAL_ZOOM_IN_FACTOR,
  VERTICAL_ZOOM_OUT_FACTOR,
  isDefaultVerticalWindow,
  panVerticalWindow,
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
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [collapsedPaneIds, setCollapsedPaneIds] = useState<Set<string>>(() => new Set());
  const [verticalWindowsByPaneId, setVerticalWindowsByPaneId] = useState<
    Record<string, VerticalWindow>
  >({});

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

  // Subtle fade & scale pulse when timeframe or peer visibility changes (skips initial mount)
  const hiddenTickersKey = useMemo(
    () => Array.from(hiddenTickers).sort().join(','),
    [hiddenTickers],
  );
  const transitionSignature = `${timeframe}|${soloTicker ?? ''}|${hiddenTickersKey}`;
  const lastTransitionSigRef = useRef<string>(transitionSignature);
  const lastTransitionTimerRef = useRef<number | null>(null);
  const [isPaneTransitioning, setIsPaneTransitioning] = useState(false);

  useEffect(() => {
    if (lastTransitionSigRef.current === transitionSignature) return;
    lastTransitionSigRef.current = transitionSignature;
    setIsPaneTransitioning(true);
    if (lastTransitionTimerRef.current !== null) {
      window.clearTimeout(lastTransitionTimerRef.current);
      lastTransitionTimerRef.current = null;
    }
    const raf = window.requestAnimationFrame(() => {
      const timer = window.setTimeout(() => {
        setIsPaneTransitioning(false);
        lastTransitionTimerRef.current = null;
      }, 170);
      lastTransitionTimerRef.current = timer;
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (lastTransitionTimerRef.current !== null) {
        window.clearTimeout(lastTransitionTimerRef.current);
        lastTransitionTimerRef.current = null;
      }
    };
  }, [transitionSignature]);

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

  const handleToggleEvents = () => {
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
    });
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
  const effectiveFairComparison = isSingleVisible ? false : fairComparison;
  const isMultiYAxisActive = !isSingleVisible && !effectiveFairComparison && multiYAxis;
  const useMultiYAxis = isMultiYAxisActive && visiblePeersWithIdx.length > 0;

  const visiblePeers = useMemo(
    () => visiblePeersWithIdx.map(({ peer }) => peer),
    [visiblePeersWithIdx],
  );
  const visibleTickers = useMemo(
    () => visiblePeersWithIdx.map(({ peer }) => peer.ticker),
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

  const visibleGuidedPeers = useMemo(
    () =>
      visiblePeersWithIdx.filter(
        ({ peer }) => (guidanceByTicker[peer.ticker]?.entries?.length ?? 0) > 0,
      ),
    [visiblePeersWithIdx, guidanceByTicker],
  );
  const hasAnyGuidanceEntries = visibleGuidedPeers.length > 0;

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
          {onApplyLayout && (
            <ChartLayoutsPopover
              savedLayouts={savedLayouts}
              onApplyLayout={onApplyLayout}
              onSaveLayout={onSaveLayout}
              onDeleteLayout={onDeleteLayout}
            />
          )}

          {onSaveCustomMetric && (
            <button
              type="button"
              data-testid="open-custom-ratio-btn"
              onClick={() => setIsCustomModalOpen(true)}
              title="Define custom ratio formulas across metrics (e.g. P/E ÷ ROE or FCF conversion)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Calculator
                className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400"
                aria-hidden="true"
              />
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
          <ChartLegendToolbar
            peers={peers}
            isDark={isDark}
            activeSoloTicker={activeSoloTicker}
            hiddenTickers={hiddenTickers}
            hasAnyValuationPane={hasAnyValuationPane}
            showValuationBands={showValuationBands}
            effectiveFairComparison={effectiveFairComparison}
            showEvents={showEvents}
            hasAnyGuidanceEntries={hasAnyGuidanceEntries}
            visibleGuidedPeers={visibleGuidedPeers}
            showGuidanceOverlay={showGuidanceOverlay}
            onTogglePeerVisibility={onTogglePeerVisibility}
            onToggleValuationBands={() => setShowValuationBands((v) => !v)}
            onToggleEvents={handleToggleEvents}
            onToggleGuidanceOverlay={onToggleGuidanceOverlay}
            onSelectSolo={onSelectSolo}
          />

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

          <div
            className={`space-y-3 origin-top transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
              isPaneTransitioning
                ? 'opacity-85 scale-[0.996]'
                : 'opacity-100 scale-100'
            }`}
            data-testid="chart-pane-stack"
            onWheel={handleChartWheel}
          >
            {paneDatasets.map(({ pane, data, hasGuidanceSeries, guidedTickers }, idx) => (
              <ChartPaneCard
                key={pane.id}
                pane={pane}
                idx={idx}
                totalPanes={panes.length}
                data={data}
                hasGuidanceSeries={hasGuidanceSeries}
                guidedTickers={guidedTickers}
                isDark={isDark}
                isPaneMinimized={collapsedPaneIds.has(pane.id)}
                isBeingDragged={draggedPaneIdx === idx}
                isDropTarget={
                  dragOverPaneIdx === idx && draggedPaneIdx !== null && draggedPaneIdx !== idx
                }
                visiblePeersWithIdx={visiblePeersWithIdx}
                visibleTickers={visibleTickers}
                peerColorByTicker={peerColorByTicker}
                priceSourceByTicker={priceSourceByTicker}
                focalTicker={focalTicker}
                activeSoloTicker={activeSoloTicker}
                effectiveFairComparison={effectiveFairComparison}
                useMultiYAxis={useMultiYAxis}
                showValuationBands={showValuationBands}
                showEvents={showEvents}
                guidanceByTicker={guidanceByTicker}
                reportingLagDays={reportingLagDays}
                forwardEndMs={forwardEndMs}
                lastHistoricalDate={lastHistoricalDate}
                availableCategories={availableCategories}
                customMetrics={customMetrics}
                verticalWindow={verticalWindowsByPaneId[pane.id] ?? DEFAULT_VERTICAL_WINDOW}
                onDragStart={(i) => setDraggedPaneIdx(i)}
                onDragEnd={() => {
                  setDraggedPaneIdx(null);
                  setDragOverPaneIdx(null);
                }}
                onDragOver={(i) => {
                  if (draggedPaneIdx !== null && dragOverPaneIdx !== i) {
                    setDragOverPaneIdx(i);
                  }
                }}
                onDrop={(i) => {
                  if (draggedPaneIdx !== null && draggedPaneIdx !== i) {
                    onReorderPanes(draggedPaneIdx, i);
                  }
                  setDraggedPaneIdx(null);
                  setDragOverPaneIdx(null);
                }}
                onMetricChange={handlePaneMetricChangeWithReset}
                onMovePane={onMovePane}
                onRemovePane={handleRemovePaneWithReset}
                onToggleMinimize={togglePaneMinimized}
                onUpdateVerticalWindow={updatePaneVerticalWindow}
                onResetVerticalWindow={resetPaneVerticalWindow}
                onPaneWheel={handlePaneWheel}
                onOpenGuidanceTrail={onOpenGuidanceTrail}
              />
            ))}
          </div>
        </>
      )}

      {onSaveCustomMetric && onDeleteCustomMetric && (
        <CustomFormulaModal
          isOpen={isCustomModalOpen}
          peers={peers}
          availableBuiltInOptions={availableMetricOptions.filter(
            (m) => !m.key.startsWith('custom_'),
          )}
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
