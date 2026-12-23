import { useEffect, useMemo, useState, type WheelEvent as ReactWheelEvent } from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  ManagementGuidance,
  PriceDataSource,
  TimeframeRange,
} from '../types/financial.ts';
import {
  METRIC_CATEGORIES,
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  clampZoomWindow,
  getAvailableMetricOptions,
  getInitialZoomWindowForTimeframe,
  zoomWindowAroundCenter,
  type ZoomWindow,
} from '../utils/valuation.ts';
import { isValuationBandSupportedMetric } from '../utils/chartEnhancements.ts';
import {
  applyMultiPeerGuidanceOverlayToPaneRows,
  getMaxForwardGuidanceDateMsForPeers,
  isGuidanceOverlaySupportedMetric,
} from '../utils/guidance.ts';
import { getPeerColor } from '../utils/formatters.ts';

interface UseMultiPaneDataParams {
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
  customMetrics: CustomFormulaMetric[];
  isDark: boolean;
}

export function useMultiPaneData({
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
  isDark,
}: UseMultiPaneDataParams) {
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

  return {
    activeSoloTicker,
    visiblePeersWithIdx,
    visiblePeers,
    visibleTickers,
    isSingleVisible,
    effectiveFairComparison,
    useMultiYAxis,
    peerColorByTicker,
    priceSourceByTicker,
    visibleGuidedPeers,
    hasAnyGuidanceEntries,
    forwardEndMs,
    fullMasterTimeline,
    lastHistoricalDate,
    setZoomWindow,
    safeZoomWindow,
    focalPeer,
    paneDatasets,
    handleChartWheel,
    availableMetricOptions,
    hasAnyValuationPane,
    availableCategories,
  };
}
