import type {
  GuidanceBasis,
  GuidanceDriverSector,
  GuidanceFrequency,
  GuidanceMetric,
  GuidanceSourceType,
  GuidanceValueType,
} from '../../types/financial.ts';

export interface NewGuidanceEntryInput {
  metric: GuidanceMetric;
  frequency: GuidanceFrequency;
  periodLabel: string;
  valueType: GuidanceValueType;
  guidanceBasis: GuidanceBasis;
  derivationBasis?: string;
  low: number;
  mid: number;
  high: number;
  rawPhrase?: string;
  asOfQuarter: string;
  reportedDate: string;
  speaker: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceTitle: string;
  sourceUrl?: string;
  quote: string;
  derivedFromDriverIds: string[];
}

export interface NewGuidanceDriverInput {
  sectorType: GuidanceDriverSector;
  driverName: string;
  guidedRangeText: string;
  targetMetrics: GuidanceMetric[];
  derivationNote: string;
  speaker: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceDate: string;
  sourceTitle: string;
  sourceUrl?: string;
}
