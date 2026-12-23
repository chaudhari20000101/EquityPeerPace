import type {
  GuidanceDriverSector,
  GuidanceMetric,
  GuidanceValueType,
  ManagementGuidance,
} from '../../types/financial.ts';

export type PromptSectorArchetype =
  | 'capital_markets'
  | 'banks_nbfc'
  | 'retail'
  | 'it_tech'
  | 'pharma_healthcare'
  | 'fmcg_staples'
  | 'auto_mobility'
  | 'infra_energy'
  | 'manufacturing'
  | 'general';

export interface SectorTemplateOption {
  value: PromptSectorArchetype | 'auto';
  label: string;
}

export const SECTOR_TEMPLATE_OPTIONS: readonly SectorTemplateOption[] = [
  { value: 'auto', label: 'Auto-Detect Sector' },
  { value: 'capital_markets', label: 'Capital Markets & Exchanges' },
  { value: 'banks_nbfc', label: 'Banks & NBFCs' },
  { value: 'retail', label: 'Retail, QSR & Consumer' },
  { value: 'it_tech', label: 'IT Services & Tech' },
  { value: 'pharma_healthcare', label: 'Pharma, APIs & Hospitals' },
  { value: 'fmcg_staples', label: 'FMCG & Consumer Staples' },
  { value: 'auto_mobility', label: 'Auto & Auto Ancillaries' },
  { value: 'infra_energy', label: 'Infra, Power & Capital Goods' },
  { value: 'manufacturing', label: 'Manufacturing & Chemicals' },
  { value: 'general', label: 'General / Diversified' },
] as const;

export interface PromptTemplateOptions {
  sectorOverride?: PromptSectorArchetype | 'auto';
  includeSimpleMath?: boolean;
  includePast4Q?: boolean;
  horizonYears?: 2 | 3;
  customFocus?: string;
}

export interface PeerSectorProfile {
  archetype: PromptSectorArchetype;
  label: string;
  driverSector: GuidanceDriverSector;
  priorityMetrics: GuidanceMetric[];
  metricsGuidanceLine: string;
  driverExamples: string;
  sampleMetric: GuidanceMetric;
  sampleValueType: GuidanceValueType;
  sampleRawPhrase: string;
  sampleLow: number;
  sampleHigh: number;
  sampleQuote: string;
  sampleDerivedPeriodMetric: GuidanceMetric;
  sampleDerivedBasis: string;
  sampleDriverName: string;
  sampleDriverValue: string;
  sampleDriverMetrics: GuidanceMetric[];
  sampleDriverNote: string;
}

export interface PeerPromptQuarterRow {
  period: string;
  sales: number | null;
  opmPct: number | null;
  netProfit: number | null;
  eps: number | null;
}

export interface PeerPromptContext {
  ticker: string;
  companyName: string;
  latestPrice: number | null;
  ttmSalesCr: number | null;
  ttmOpmPct: number | null;
  ttmNetProfitCr: number | null;
  ttmEps: number | null;
  latestFyLabel: string | null;
  recentQuarters: PeerPromptQuarterRow[];
  primaryForwardYears: [string, string];
  conditionalThirdYear: string;
  targetForwardYears: string[];
  sectorProfile: PeerSectorProfile;
}

export interface ParsedCompanyGuidanceSummary {
  ticker: string;
  companyName: string;
  matchedLoadedPeer: boolean;
  historicalEntryCount: number;
  forwardEntryCount: number;
  revisionCount: number;
  driverCount: number;
  sourceCount: number;
  directCount: number;
  estimatedCount: number;
  verifiedCitationCount: number;
  unverifiedCitationCount: number;
  analystSourceCount: number;
  horizonLabel: string;
}

export interface ParsedExternalGuidanceResult {
  guidanceByTicker: Record<string, ManagementGuidance>;
  importedCount: number;
  summaries: ParsedCompanyGuidanceSummary[];
  warnings: string[];
}
