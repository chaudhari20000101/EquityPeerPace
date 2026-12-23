import type { MetricUnit } from './charts.ts';

export interface GuidanceSourceCitation {
  title: string;
  url: string;
}

export interface GuidanceTargets {
  salesGrowthPct: number | null;
  opmPct: number | null;
  netProfitGrowthPct: number | null;
  epsTarget: number | null;
}

export type GuidanceMetric =
  | 'sales'
  | 'opm'
  | 'ebitda'
  | 'net_profit'
  | 'eps'
  | 'capex'
  | 'gross_npa'
  | 'net_npa'
  | 'inventory_days'
  | 'borrowings';

export type GuidanceFrequency = 'quarterly' | 'yearly';

export type GuidanceValueType =
  | 'growth_pct'
  | 'margin_pct'
  | 'absolute_cr'
  | 'eps_inr'
  | 'days';

export type GuidanceBasis = 'direct' | 'estimated';

export type GuidanceRevisionDirection =
  | 'initial'
  | 'raised'
  | 'reiterated'
  | 'lowered'
  | 'narrowed'
  | 'widened';

export type GuidanceSourceType =
  | 'concall'
  | 'ppt'
  | 'business_update'
  | 'quarterly_report'
  | 'annual_report'
  | 'filing'
  | 'analyst';

export type GuidanceDriverSector = 'retail' | 'manufacturing' | 'it_banks' | 'general';

export type GuidanceVerdict = 'beat' | 'in_range' | 'missed' | 'pending';

export type ManagementStyle =
  | 'Conservative'
  | 'Accurate'
  | 'Aggressive'
  | 'Mixed'
  | 'Unrated';

export interface GuidanceRange {
  low: number;
  mid: number;
  high: number;
  rawPhrase?: string;
}

export interface GuidanceRevisionSnapshot {
  id: string;
  asOfQuarter: string; // e.g. "Q1 FY26", "Q2 FY26"
  reportedDate: string; // ISO YYYY-MM-DD
  low: number;
  mid: number;
  high: number;
  rawPhrase?: string;
  speaker?: string; // Backward-compatible combined speaker string, e.g. "P. Venkatesalu, MD & CEO"
  speakerName?: string; // Structured name, e.g. "P. Venkatesalu"
  speakerDesignation?: string; // Structured role, e.g. "MD & CEO"
  guidanceBasis?: GuidanceBasis; // 'direct' | 'estimated'
  derivationBasis?: string; // Explains how an estimated range was derived and from what data
  sourceType: GuidanceSourceType;
  sourceTitle: string;
  sourceUrl?: string;
  quote: string;
  direction: GuidanceRevisionDirection;
}

export type GuidanceOrigin = 'ai_web' | 'manual' | 'document';

export interface GuidanceDriverReference {
  id: string;
  sectorType: GuidanceDriverSector;
  driverName: string; // e.g. "Zudio Store Additions", "Capex & Asset Turn", "Deal TCV"
  guidedRangeText: string; // e.g. "40–50 stores / FY27"
  targetMetrics: GuidanceMetric[];
  derivationNote: string; // Explains how unit driver feeds Sales / OPM / EBITDA / PAT / Capex etc.
  speaker: string; // Backward-compatible combined speaker string
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceDate: string;
  sourceTitle: string;
  sourceUrl?: string;
  origin?: GuidanceOrigin;
}

export interface GuidancePeriodEntry {
  id: string;
  metric: GuidanceMetric;
  frequency: GuidanceFrequency;
  periodLabel: string; // e.g. "Sep 2025", "Dec 2025", "FY26E", "FY27E", "FY28E"
  periodEndDate: string; // ISO YYYY-MM-DD
  valueType: GuidanceValueType;
  currentRange: GuidanceRange;
  guidanceBasis?: GuidanceBasis; // Defaults to 'direct' when omitted in legacy records
  derivationBasis?: string; // Documented methodology & source inputs for 'estimated' entries
  isHistorical: boolean;
  derivedFromDriverIds: string[];
  revisions: GuidanceRevisionSnapshot[];
  origin?: GuidanceOrigin;
}

export interface ManagementGuidance {
  ticker: string;
  companyName: string;
  horizonLabel: string; // e.g. "FY27E" or "FY26E–FY28E"
  targets: GuidanceTargets;
  entries: GuidancePeriodEntry[];
  drivers: GuidanceDriverReference[];
  statements: string[];
  sources: GuidanceSourceCitation[];
  sourceSummary: string;
  extractedAt: string;
  aiFetchedAt?: string | null;
  isUserCustomized?: boolean;
}

export interface GuidanceArchiveSnapshot {
  id: string;
  ticker: string;
  aiFetchedAt: string | null;
  archivedAt: string;
  entryCount: number;
  reason: string;
  horizonLabel?: string;
  sourceSummary?: string;
  entries: GuidancePeriodEntry[];
  drivers: GuidanceDriverReference[];
  statements: string[];
  sources: GuidanceSourceCitation[];
}

export interface GuidanceCredibilitySummary {
  evaluatedCount: number;
  beatCount: number;
  inRangeCount: number;
  missedCount: number;
  hitRatePct: number | null;
  managementStyle: ManagementStyle;
  netRevisionTrend: 'raised' | 'steady' | 'lowered' | 'none';
  latestSalesGrowthRange: GuidanceRange | null;
  latestSalesDirection: GuidanceRevisionDirection | null;
}

export type HeatmapCellStatus = GuidanceVerdict | 'untracked';

export type HeatmapQuarterStatus =
  | 'in_range'
  | 'beat'
  | 'missed'
  | 'mixed'
  | 'pending'
  | 'untracked';

export type ReliabilityTier = 'High' | 'Moderate' | 'Low' | 'Unrated';

export interface GuidanceHeatmapCell {
  metric: GuidanceMetric;
  quarterLabel: string;
  quarterEndDate: string;
  status: HeatmapCellStatus;
  entryId: string | null;
  valueType: GuidanceValueType | null;
  guidanceBasis?: GuidanceBasis;
  rawPhrase?: string;
  guidedRange: GuidanceRange | null;
  resolvedRange: GuidanceRange | null;
  actual: number | null;
  variancePct: number | null;
}

export interface GuidanceHeatmapQuarterSummary {
  quarterLabel: string;
  shortLabel: string; // e.g. "Sep '25"
  quarterEndDate: string;
  status: HeatmapQuarterStatus;
  evaluatedCount: number;
  inRangeCount: number;
  beatCount: number;
  missedCount: number;
}

export interface GuidanceHeatmapMetricRow {
  metric: GuidanceMetric;
  label: string;
  cells: GuidanceHeatmapCell[];
  evaluatedCount: number;
  inRangeCount: number;
  beatCount: number;
  missedCount: number;
}

export interface GuidanceReliabilityHeatmapData {
  quarters: GuidanceHeatmapQuarterSummary[];
  rows: GuidanceHeatmapMetricRow[];
  evaluatedCount: number;
  inRangeCount: number;
  beatCount: number;
  missedCount: number;
  strictInRangePct: number | null; // % strictly inside [low, high]
  withinOrBeatPct: number | null; // % in_range or beat (met/exceeded floor)
  reliabilityTier: ReliabilityTier;
}

export interface ProjectedRangeValue {
  low: number | null;
  mid: number | null;
  high: number | null;
}

export interface ProjectedPeriodColumn {
  horizonLabel: string;
  periodEndDate: string;
  basisNote: string;
  sales: ProjectedRangeValue;
  expenses: ProjectedRangeValue;
  operatingProfit: ProjectedRangeValue;
  opmPct: ProjectedRangeValue;
  netProfit: ProjectedRangeValue;
  eps: ProjectedRangeValue;
  salesGrowthRange: ProjectedRangeValue;
  latestDirection: GuidanceRevisionDirection | null;
}

export interface ChartGuidanceMarkerMeta {
  entryId: string;
  ticker: string;
  metric: GuidanceMetric;
  periodLabel: string;
  isHistorical: boolean;
  guidanceBasis?: GuidanceBasis;
  derivationBasis?: string;
  rawPhrase?: string;
  valueType: GuidanceValueType;
  originalLow: number;
  originalMid: number;
  originalHigh: number;
  low: number; // Chart-native unit value (₹ Cr, %, ₹, days)
  mid: number;
  high: number;
  actual: number | null;
  verdict: GuidanceVerdict;
  variancePct: number | null;
  revisionCount: number;
  latestDirection: GuidanceRevisionDirection;
  latestAsOfQuarter: string;
  latestSpeaker?: string;
  latestSourceType?: GuidanceSourceType;
  latestQuote?: string;
  unit: MetricUnit;
}

export interface ForwardValuationRange {
  low: number;
  mid: number;
  high: number;
}

export interface ForwardValuationHorizon {
  horizonLabel: string;
  periodEndDate: string;
  forwardPe: ForwardValuationRange | null;
  forwardEvEbitda: ForwardValuationRange | null;
  projectedEpsMid: number | null;
  projectedNetProfitMid: number | null;
  projectedEbitdaMid: number | null;
  basisNote: string;
}

export interface PeerForwardValuationSummary {
  horizonLabel: string | null;
  forwardPe: ForwardValuationRange | null;
  forwardEvEbitda: ForwardValuationRange | null;
  trailingEvEbitda: number | null;
  marketCapCr: number | null;
  enterpriseValueCr: number | null;
  horizons: ForwardValuationHorizon[];
}

export interface CrossPeerScorecardMetricCell {
  evaluated: number;
  hits: number;
  missed: number;
  latestVerdict: GuidanceVerdict;
  latestEntryId: string | null;
  latestPeriodLabel: string | null;
}

export interface CrossPeerScorecardRow {
  ticker: string;
  companyName: string;
  horizonLabel: string | null;
  evaluatedCount: number;
  beatCount: number;
  inRangeCount: number;
  missedCount: number;
  hitRatePct: number | null;
  strictInRangePct: number | null;
  avgDriftPct: number | null;
  managementStyle: ManagementStyle;
  reliabilityTier: ReliabilityTier;
  netRevisionTrend: 'raised' | 'steady' | 'lowered' | 'none';
  latestSalesRange: GuidanceRange | null;
  metricVerdicts: Partial<
    Record<'sales' | 'opm' | 'ebitda' | 'net_profit' | 'eps', CrossPeerScorecardMetricCell>
  >;
  quarterVerdicts: {
    quarterLabel: string;
    shortLabel: string;
    quarterEndDate: string;
    status: HeatmapQuarterStatus;
    hits: number;
    evaluated: number;
    primaryEntryId: string | null;
  }[];
}

export interface GuidanceDriftMetricDetail {
  metric: GuidanceMetric;
  entryId: string;
  valueType: GuidanceValueType;
  guidanceBasis?: GuidanceBasis;
  rawPhrase?: string;
  guidedLow: number;
  guidedMid: number;
  guidedHigh: number;
  actual: number;
  driftPct: number | null;
  verdict: GuidanceVerdict;
}

export interface GuidanceDriftQuarterPoint {
  quarterLabel: string;
  shortLabel: string;
  quarterEndDate: string;
  sales: number | null;
  opm: number | null;
  ebitda?: number | null;
  net_profit: number | null;
  eps: number | null;
  capex?: number | null;
  gross_npa?: number | null;
  net_npa?: number | null;
  inventory_days?: number | null;
  borrowings?: number | null;
  details: Partial<Record<GuidanceMetric, GuidanceDriftMetricDetail>>;
}

export interface GuidanceDriftMetricSummary {
  metric: GuidanceMetric;
  label: string;
  shortLabel: string;
  color: string;
  evaluatedQuarters: number;
  avgDriftPct: number | null;
  bias: 'Conservative' | 'Aggressive' | 'Aligned' | 'Unrated';
}

export interface GuidanceDriftSeriesData {
  points: GuidanceDriftQuarterPoint[];
  summaries: Record<GuidanceMetric, GuidanceDriftMetricSummary>;
  activeMetrics: GuidanceMetric[];
  totalEvaluatedPoints: number;
  overallAvgDriftPct: number | null;
}
