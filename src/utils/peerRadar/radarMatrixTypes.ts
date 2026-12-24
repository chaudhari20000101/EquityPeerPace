import type { GuidanceRevisionDirection, ManagementStyle } from '../../types/financial.ts';

export type RadarMatrixPillarKey =
  | 'valuation'
  | 'capital_return'
  | 'margin_trend'
  | 'guidance';

export type RadarMatrixSubAxisKey =
  | 'pe_value'
  | 'ev_ebitda_value'
  | 'roce'
  | 'roe'
  | 'opm_level'
  | 'opm_trend'
  | 'guidance_hit';

export type RadarMatrixAxisGranularity = 'pillars' | 'sub_metrics';

export type RadarMatrixSortKey =
  | 'ticker'
  | 'compositeScore'
  | 'valuationScore'
  | 'capitalReturnScore'
  | 'marginTrendScore'
  | 'guidanceScore'
  | 'stockPE'
  | 'rocePct'
  | 'opmDeltaYoYPp'
  | 'hitRatePct';

export type RadarMatrixPillarWeights = Record<RadarMatrixPillarKey, number>;

export type RadarWeightPresetId =
  | 'equal'
  | 'quality_moat'
  | 'value_bias'
  | 'guidance_focus';

export interface RadarWeightPreset {
  id: RadarWeightPresetId;
  label: string;
  shortLabel: string;
  description: string;
  weights: RadarMatrixPillarWeights;
}

export const DEFAULT_RADAR_PILLAR_WEIGHTS: RadarMatrixPillarWeights = {
  valuation: 25,
  capital_return: 25,
  margin_trend: 25,
  guidance: 25,
};

export const RADAR_WEIGHT_PRESETS: ReadonlyArray<RadarWeightPreset> = [
  {
    id: 'equal',
    label: 'Equal (25/25/25/25)',
    shortLabel: 'Equal',
    description: 'Balanced 25% weight across all 4 pillars',
    weights: { valuation: 25, capital_return: 25, margin_trend: 25, guidance: 25 },
  },
  {
    id: 'quality_moat',
    label: 'Quality & Moat',
    shortLabel: 'Quality & Moat',
    description: 'Emphasizes Return on Capital (40%) and Margin Trends (30%)',
    weights: { valuation: 15, capital_return: 40, margin_trend: 30, guidance: 15 },
  },
  {
    id: 'value_bias',
    label: 'Value Bias',
    shortLabel: 'Value Bias',
    description: 'Emphasizes Valuation attractiveness (45%) with Capital Return (25%)',
    weights: { valuation: 45, capital_return: 25, margin_trend: 15, guidance: 15 },
  },
  {
    id: 'guidance_focus',
    label: 'Guidance Focus',
    shortLabel: 'Guidance Focus',
    description: 'Emphasizes Management Guidance Reliability (40%) and Margin Trends (25%)',
    weights: { valuation: 15, capital_return: 20, margin_trend: 25, guidance: 40 },
  },
];

export interface RadarPillarMeta {
  key: RadarMatrixPillarKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const RADAR_MATRIX_PILLARS: ReadonlyArray<RadarPillarMeta> = [
  {
    key: 'valuation',
    label: 'Valuation',
    shortLabel: 'Valuation',
    description: 'Basket-relative P/E and EV/EBITDA attractiveness (lower multiple = higher score)',
  },
  {
    key: 'capital_return',
    label: 'Return on Capital',
    shortLabel: 'RoCE / ROE',
    description: 'Basket-relative RoCE % and ROE % capital efficiency',
  },
  {
    key: 'margin_trend',
    label: 'Margin Trends',
    shortLabel: 'Margin Trend',
    description: 'Blended TTM OPM % level and YoY operating margin expansion (pp)',
  },
  {
    key: 'guidance',
    label: 'Guidance Reliability',
    shortLabel: 'Guidance',
    description: 'Historical management guidance hit rate (beat + in-range % across evaluated periods)',
  },
];

export const RADAR_MATRIX_SUB_AXES: ReadonlyArray<{
  key: RadarMatrixSubAxisKey;
  pillar: RadarMatrixPillarKey;
  label: string;
  shortLabel: string;
}> = [
  { key: 'pe_value', pillar: 'valuation', label: 'P/E Value Rank', shortLabel: 'P/E Value' },
  { key: 'ev_ebitda_value', pillar: 'valuation', label: 'EV/EBITDA Rank', shortLabel: 'EV/EB Val' },
  { key: 'roce', pillar: 'capital_return', label: 'RoCE % Rank', shortLabel: 'RoCE %' },
  { key: 'roe', pillar: 'capital_return', label: 'ROE % Rank', shortLabel: 'ROE %' },
  { key: 'opm_level', pillar: 'margin_trend', label: 'TTM OPM % Rank', shortLabel: 'OPM %' },
  { key: 'opm_trend', pillar: 'margin_trend', label: 'OPM YoY Expansion Rank', shortLabel: 'OPM Δ' },
  { key: 'guidance_hit', pillar: 'guidance', label: 'Guidance Hit Rate %', shortLabel: 'Guid Hit %' },
];

export interface MarginTrendMetrics {
  ttmOpmPct: number | null;
  priorOpmPct: number | null;
  opmDeltaYoYPp: number | null;
  opmPeriodBasis: string | null;
}

export interface PeerRadarMatrixRow {
  ticker: string;
  companyName: string;
  peerIndex: number;
  stockPE: number | null;
  trailingEvEbitda: number | null;
  forwardPEMid: number | null;
  rocePct: number | null;
  roePct: number | null;
  roceAvg3y: number | null;
  roceDelta1yPp: number | null;
  ttmOpmPct: number | null;
  priorOpmPct: number | null;
  opmDeltaYoYPp: number | null;
  opmPeriodBasis: string | null;
  evaluatedCount: number;
  beatCount: number;
  inRangeCount: number;
  missedCount: number;
  hitRatePct: number | null;
  managementStyle: ManagementStyle;
  netRevisionTrend: 'raised' | 'steady' | 'lowered' | 'none';
  latestSalesGrowthRangeMid: number | null;
  latestSalesDirection: GuidanceRevisionDirection | null;
  valuationScore: number | null;
  capitalReturnScore: number | null;
  marginTrendScore: number | null;
  guidanceScore: number | null;
  subScores: Record<RadarMatrixSubAxisKey, number | null>;
  compositeScore: number | null;
  ratedPillarCount: number;
}

export interface RadarChartAxisDatum {
  axisKey: string;
  label: string;
  shortLabel: string;
  benchmarkScore: number | null;
  [ticker: string]: unknown;
}

export interface PeerRadarMatrixResult {
  rows: PeerRadarMatrixRow[];
  isSinglePeer: boolean;
  weights: RadarMatrixPillarWeights;
  normalizedWeightShares: RadarMatrixPillarWeights;
  pillarBenchmarks: Record<RadarMatrixPillarKey, number | null>;
  subAxisBenchmarks: Record<RadarMatrixSubAxisKey, number | null>;
  pillarAxes: RadarChartAxisDatum[];
  subMetricAxes: RadarChartAxisDatum[];
  hasAnyData: boolean;
}
