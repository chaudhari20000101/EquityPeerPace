import type {
  GuidanceBasis,
  GuidanceDriverSector,
  GuidanceFrequency,
  GuidanceMetric,
  GuidanceSourceType,
  GuidanceValueType,
} from '../../src/types/financial.ts';

export interface RawGeminiRevision {
  asOfQuarter?: string;
  reportedDate?: string;
  low?: number | string | null;
  mid?: number | string | null;
  high?: number | string | null;
  rawPhrase?: string;
  guidanceBasis?: string;
  derivationBasis?: string;
  speaker?: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  quote?: string;
}

export interface RawGeminiEntry {
  metric?: string;
  frequency?: string;
  periodLabel?: string;
  valueType?: string;
  low?: number | string | null;
  mid?: number | string | null;
  high?: number | string | null;
  rawPhrase?: string;
  guidanceBasis?: string;
  derivationBasis?: string;
  isHistorical?: boolean;
  revisions?: RawGeminiRevision[];
}

export interface RawGeminiDriver {
  sectorType?: string;
  driverName?: string;
  guidedRangeText?: string;
  targetMetrics?: string[];
  derivationNote?: string;
  speaker?: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType?: string;
  sourceDate?: string;
  sourceTitle?: string;
  sourceUrl?: string;
}

export interface RawGeminiGuidanceJson {
  horizonLabel?: string;
  salesGrowthPct?: number | null;
  opmPct?: number | null;
  netProfitGrowthPct?: number | null;
  epsTarget?: number | null;
  statements?: string[];
  sourceSummary?: string;
  entries?: RawGeminiEntry[];
  drivers?: RawGeminiDriver[];
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string') {
    const n = Number.parseFloat(value.replace(/%/g, '').trim());
    if (Number.isFinite(n)) return Math.round(n * 100) / 100;
  }
  return null;
}

export function extractJsonBlock(text: string): RawGeminiGuidanceJson | null {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();

  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;

  try {
    return JSON.parse(candidate.slice(start, end + 1)) as RawGeminiGuidanceJson;
  } catch {
    return null;
  }
}

export function coerceMetric(raw: unknown): GuidanceMetric | null {
  const s = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (s === 'sales' || s === 'revenue' || s === 'topline' || s === 'top_line') return 'sales';
  if (
    s === 'opm' ||
    s === 'opm_pct' ||
    s === 'nim' ||
    s === 'ebitda_margin' ||
    s === 'operating_margin' ||
    s === 'margin'
  ) {
    return 'opm';
  }
  if (s === 'ebitda' || s === 'operating_profit' || s === 'op' || s === 'ebit') return 'ebitda';
  if (s === 'net_profit' || s === 'pat' || s === 'profit_after_tax' || s === 'net_income') {
    return 'net_profit';
  }
  if (s === 'eps' || s === 'diluted_eps' || s === 'eps_inr') return 'eps';
  if (s === 'capex' || s === 'cwip' || s === 'capital_expenditure') return 'capex';
  if (s === 'gross_npa' || s === 'gnpa' || s === 'gross_npa_pct') return 'gross_npa';
  if (s === 'net_npa' || s === 'nnpa' || s === 'net_npa_pct') return 'net_npa';
  if (s === 'inventory_days' || s === 'inventory' || s === 'inv_days') return 'inventory_days';
  if (s === 'borrowings' || s === 'borrowing' || s === 'debt' || s === 'total_debt') {
    return 'borrowings';
  }
  return null;
}

export function coerceFrequency(raw: unknown, periodLabel: string): GuidanceFrequency {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'quarterly' || s === 'quarter' || s === 'half_yearly' || s === 'half-yearly') {
    return 'quarterly';
  }
  if (s === 'yearly' || s === 'annual') return 'yearly';
  if (/^(Q[1-4]|H[12])|^(Jan|Feb|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}/i.test(periodLabel)) {
    return 'quarterly';
  }
  return 'yearly';
}

export function coerceValueType(raw: unknown, metric: GuidanceMetric): GuidanceValueType {
  const s = String(raw || '').toLowerCase().trim();
  if (
    s === 'growth_pct' ||
    s === 'absolute_cr' ||
    s === 'margin_pct' ||
    s === 'eps_inr' ||
    s === 'days'
  ) {
    return s;
  }
  if (s.includes('day')) return 'days';
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') return 'margin_pct';
  if (metric === 'inventory_days') return 'days';
  if (metric === 'eps') return 'eps_inr';
  if (metric === 'ebitda' || metric === 'capex' || metric === 'borrowings') return 'absolute_cr';
  return 'growth_pct';
}

export function coerceGuidanceBasis(raw: unknown, derivationBasis?: string): GuidanceBasis {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'estimated' || s === 'derived' || s === 'implied' || s === 'inferred') {
    return 'estimated';
  }
  if (s === 'direct' || s === 'explicit') return 'direct';
  if (derivationBasis && derivationBasis.trim().length > 0) return 'estimated';
  return 'direct';
}

export function coerceSourceType(raw: unknown): GuidanceSourceType {
  const s = String(raw || '').toLowerCase().trim();
  if (
    s === 'concall' ||
    s === 'ppt' ||
    s === 'business_update' ||
    s === 'quarterly_report' ||
    s === 'annual_report' ||
    s === 'filing' ||
    s === 'analyst'
  ) {
    return s;
  }
  if (s.includes('annual') || s.includes('yearly report')) return 'annual_report';
  if (s.includes('quarterly')) return 'quarterly_report';
  if (s.includes('present') || s.includes('ppt') || s.includes('deck')) return 'ppt';
  if (s.includes('update')) return 'business_update';
  if (s.includes('fil') || s.includes('exchange') || s.includes('bse') || s.includes('nse')) return 'filing';
  if (s.includes('analyst') || s.includes('broker')) return 'analyst';
  return 'concall';
}

export function coerceSectorType(raw: unknown): GuidanceDriverSector {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'retail' || s === 'manufacturing' || s === 'it_banks' || s === 'general') {
    return s;
  }
  if (s.includes('retail') || s.includes('store') || s.includes('sssg')) return 'retail';
  if (s.includes('manuf') || s.includes('chem') || s.includes('ems') || s.includes('capex')) return 'manufacturing';
  if (s.includes('it') || s.includes('bank') || s.includes('nbfc') || s.includes('nim')) return 'it_banks';
  return 'general';
}

export function coerceIsoDate(raw: unknown, fallbackDate: string): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return fallbackDate;
}
