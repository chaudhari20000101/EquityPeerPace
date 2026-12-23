import type {
  GuidanceFrequency,
  GuidanceMetric,
  GuidanceSourceType,
  GuidanceValueType,
  MetricUnit,
} from '../../types/financial.ts';

export const GUIDANCE_STORAGE_KEY = 'equitypeerpace:guidance:v2';
export const LEGACY_GUIDANCE_STORAGE_KEYS = [
  'peerpace:guidance:v2',
  'peerlens:guidance:v2',
] as const;
export const LEGACY_GUIDANCE_STORAGE_KEY = LEGACY_GUIDANCE_STORAGE_KEYS[0];
export const GUIDANCE_SCHEMA_VERSION = 2;

export const ROUND2 = (v: number): number => Math.round(v * 100) / 100;
export const ROUND1 = (v: number): number => Math.round(v * 10) / 10;

export interface GuidanceMetricMetadata {
  metric: GuidanceMetric;
  label: string;
  shortLabel: string;
  group: 'Core P&L' | 'Capital & Balance Sheet' | 'Asset Quality & Efficiency';
  defaultValueType: GuidanceValueType;
  allowedValueTypes: GuidanceValueType[];
  defaultFrequency: GuidanceFrequency;
  lowerIsBetter: boolean;
  unit: MetricUnit;
  color: string;
}

export const CORE_GUIDANCE_METRICS: readonly GuidanceMetric[] = [
  'sales',
  'opm',
  'net_profit',
  'eps',
] as const;

export const ALL_GUIDANCE_METRICS: readonly GuidanceMetric[] = [
  'sales',
  'opm',
  'ebitda',
  'net_profit',
  'eps',
  'capex',
  'borrowings',
  'gross_npa',
  'net_npa',
  'inventory_days',
] as const;

export const GUIDANCE_METRIC_META: Record<GuidanceMetric, GuidanceMetricMetadata> = {
  sales: {
    metric: 'sales',
    label: 'Sales / Revenue',
    shortLabel: 'Sales',
    group: 'Core P&L',
    defaultValueType: 'growth_pct',
    allowedValueTypes: ['growth_pct', 'absolute_cr'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'Cr',
    color: '#2563EB',
  },
  opm: {
    metric: 'opm',
    label: 'OPM / NIM (%)',
    shortLabel: 'OPM %',
    group: 'Core P&L',
    defaultValueType: 'margin_pct',
    allowedValueTypes: ['margin_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: '%',
    color: '#059669',
  },
  ebitda: {
    metric: 'ebitda',
    label: 'EBITDA / Operating Profit',
    shortLabel: 'EBITDA',
    group: 'Core P&L',
    defaultValueType: 'absolute_cr',
    allowedValueTypes: ['absolute_cr', 'growth_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'Cr',
    color: '#0891B2',
  },
  net_profit: {
    metric: 'net_profit',
    label: 'Net Profit (PAT)',
    shortLabel: 'Net Profit',
    group: 'Core P&L',
    defaultValueType: 'growth_pct',
    allowedValueTypes: ['growth_pct', 'absolute_cr'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'Cr',
    color: '#D97706',
  },
  eps: {
    metric: 'eps',
    label: 'EPS (₹)',
    shortLabel: 'EPS',
    group: 'Core P&L',
    defaultValueType: 'eps_inr',
    allowedValueTypes: ['eps_inr', 'growth_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'INR',
    color: '#7C3AED',
  },
  capex: {
    metric: 'capex',
    label: 'Capex / CWIP',
    shortLabel: 'Capex',
    group: 'Capital & Balance Sheet',
    defaultValueType: 'absolute_cr',
    allowedValueTypes: ['absolute_cr', 'growth_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'Cr',
    color: '#EA580C',
  },
  borrowings: {
    metric: 'borrowings',
    label: 'Borrowings / Debt',
    shortLabel: 'Borrowings',
    group: 'Capital & Balance Sheet',
    defaultValueType: 'absolute_cr',
    allowedValueTypes: ['absolute_cr', 'growth_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: true,
    unit: 'Cr',
    color: '#DC2626',
  },
  gross_npa: {
    metric: 'gross_npa',
    label: 'Gross NPA (%)',
    shortLabel: 'GNPA %',
    group: 'Asset Quality & Efficiency',
    defaultValueType: 'margin_pct',
    allowedValueTypes: ['margin_pct'],
    defaultFrequency: 'quarterly',
    lowerIsBetter: true,
    unit: '%',
    color: '#E11D48',
  },
  net_npa: {
    metric: 'net_npa',
    label: 'Net NPA (%)',
    shortLabel: 'NNPA %',
    group: 'Asset Quality & Efficiency',
    defaultValueType: 'margin_pct',
    allowedValueTypes: ['margin_pct'],
    defaultFrequency: 'quarterly',
    lowerIsBetter: true,
    unit: '%',
    color: '#9333EA',
  },
  inventory_days: {
    metric: 'inventory_days',
    label: 'Inventory Days',
    shortLabel: 'Inv. Days',
    group: 'Asset Quality & Efficiency',
    defaultValueType: 'days',
    allowedValueTypes: ['days'],
    defaultFrequency: 'yearly',
    lowerIsBetter: true,
    unit: 'days',
    color: '#0D9488',
  },
};

export const GUIDANCE_SOURCE_LABELS: Record<GuidanceSourceType, string> = {
  concall: 'Concall',
  ppt: 'Investor PPT',
  business_update: 'Business Update',
  quarterly_report: 'Quarterly Report',
  annual_report: 'Annual Report',
  filing: 'Exchange Filing',
  analyst: 'Analyst Note',
};

export function isLowerBetterMetric(metric: GuidanceMetric): boolean {
  return Boolean(GUIDANCE_METRIC_META[metric]?.lowerIsBetter);
}

export function getGuidanceMetricLabel(metric: GuidanceMetric): string {
  return GUIDANCE_METRIC_META[metric]?.label ?? metric;
}

export function getGuidanceMetricShortLabel(metric: GuidanceMetric): string {
  return GUIDANCE_METRIC_META[metric]?.shortLabel ?? metric;
}

export function getGuidanceSourceLabel(sourceType: GuidanceSourceType): string {
  return GUIDANCE_SOURCE_LABELS[sourceType] ?? sourceType;
}

export {
  parseSpeakerAttribution,
  formatSpeakerAttribution,
  normalizeHalfYearPeriodLabel,
  normalizeGuidanceRange,
  parseQualitativeGuidancePhrase,
  classifyRevisionDirection,
  recomputeRevisionDirections,
} from './guidanceTextParsers.ts';
