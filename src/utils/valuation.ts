export {
  METRIC_CATEGORIES,
  METRIC_OPTIONS,
  BUILTIN_METRIC_KEYS,
  toMetricDefinitionFromCustom,
  getMetricDefinition,
  getMetricDerivationNote,
  DEFAULT_CHART_METRIC_KEYS,
  buildDefaultChartPanes,
  reconcileChartPanesForAvailable,
  isLegacyOrCanonicalDefaultPaneMetrics,
  shouldAdoptSavedChartPanes,
} from './valuation/metricSpecs.ts';

export {
  parsePeriodEndMs,
  applyReportingLag,
  clampZoomWindow,
  getInitialZoomWindowForTimeframe,
  zoomWindowAroundCenter,
  panZoomWindow,
  buildMasterWeeklyTimeline,
  type AlignedChartRow,
  type TimelineSlot,
  type ZoomWindow,
} from './valuation/timelineAndZoom.ts';

export {
  findRowByKeywords,
  interpolateSeriesAtTimestamp,
  getLatestTtmBaseline,
  isBankOrFinancePeer,
  getLatestBorrowingsCr,
} from './valuation/tableHelpers.ts';

export {
  computeWeeklyPeSeries,
  computeGuidanceProjection,
  computeValuationSeriesForPeer,
  getAvailableMetricOptions,
  buildAlignedPaneData,
  computePeerAxisDomains,
  computePeerRadarMetrics,
  computeTrailingEvEbitda,
} from './valuation/valuationSeries.ts';
