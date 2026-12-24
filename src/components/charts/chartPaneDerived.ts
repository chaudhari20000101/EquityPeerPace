import type {
  CompanyPeerData,
  ManagementGuidance,
  MetricKey,
} from '../../types/financial.ts';
import {
  computePeerAxisDomains,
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

export function computeChartPaneDerived(params: {
  paneMetric: MetricKey;
  data: AlignedChartRow[];
  hasGuidanceSeries: boolean;
  guidedTickers: string[];
  visiblePeersWithIdx: Array<{ peer: CompanyPeerData; peerIdx: number }>;
  visibleTickers: string[];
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
  verticalWindow: VerticalWindow;
}) {
  const {
    paneMetric,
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
  } = params;

  const bandAnchorTicker =
    activeSoloTicker ??
    (focalTicker && visibleTickers.includes(focalTicker)
      ? focalTicker
      : (visibleTickers[0] ?? null));
  const valuationBandStats =
    showValuationBands && !effectiveFairComparison && bandAnchorTicker
      ? computeValuationBandStats(data, bandAnchorTicker, paneMetric)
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

  return {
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
  };
}
