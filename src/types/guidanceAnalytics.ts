import type { MetricUnit } from './charts.ts';
import type {
  GuidanceBasis,
  GuidanceMetric,
  GuidanceRange,
  GuidanceRevisionDirection,
  GuidanceSourceType,
  GuidanceValueType,
  GuidanceVerdict,
  ManagementStyle,
} from './guidanceCore.ts';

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
