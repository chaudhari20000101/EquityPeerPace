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
