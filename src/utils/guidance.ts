export {
  GUIDANCE_STORAGE_KEY,
  LEGACY_GUIDANCE_STORAGE_KEYS,
  LEGACY_GUIDANCE_STORAGE_KEY,
  GUIDANCE_SCHEMA_VERSION,
  CORE_GUIDANCE_METRICS,
  ALL_GUIDANCE_METRICS,
  GUIDANCE_METRIC_META,
  GUIDANCE_SOURCE_LABELS,
  isLowerBetterMetric,
  getGuidanceMetricLabel,
  getGuidanceMetricShortLabel,
  getGuidanceSourceLabel,
  parseSpeakerAttribution,
  formatSpeakerAttribution,
  normalizeHalfYearPeriodLabel,
  normalizeGuidanceRange,
  parseQualitativeGuidancePhrase,
  classifyRevisionDirection,
  recomputeRevisionDirections,
  type GuidanceMetricMetadata,
} from './guidance/guidanceMeta.ts';

export {
  resolveGuidancePeriodDate,
  toScreenerMonthYear,
  getScreenerTableForGuidanceMetric,
  lookupActualValueForPeriod,
  resolveEntryToAbsoluteRange,
  evaluateEntryPromiseVsDelivery,
  computeGuidanceCredibility,
  computeGuidanceReliabilityHeatmap,
  computeGuidanceDriftSeries,
  buildCrossPeerGuidanceScorecard,
} from './guidance/guidanceScoring.ts';

export {
  computeProjectedColumnsFromGuidance,
  computePeerForwardValuation,
} from './guidance/guidanceProjection.ts';

export {
  isGuidanceOverlaySupportedMetric,
  getGuidanceMappingForChartMetric,
  getMaxForwardGuidanceDateMs,
  applyGuidanceOverlayToPaneRows,
  getPeerGuidanceDataKeys,
  isGuidanceDataKey,
  getMaxForwardGuidanceDateMsForPeers,
  applyMultiPeerGuidanceOverlayToPaneRows,
} from './guidance/guidanceChartOverlays.ts';

export {
  syncGuidanceSummaryFromEntries,
  normalizeManagementGuidance,
  mergeManagementGuidance,
  replaceAiGuidancePreservingManual,
  restoreAiGuidanceSnapshot,
  loadStoredGuidanceMap,
  saveStoredGuidanceMap,
  createGuidanceExportJson,
  parseImportedGuidancePayload,
  type GuidanceExportBundle,
} from './guidance/guidanceStorage.ts';
