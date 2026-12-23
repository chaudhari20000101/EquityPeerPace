import type {
  CompanyPeerData,
  GuidanceBasis,
  GuidanceDriverSector,
  GuidanceFrequency,
  GuidanceMetric,
  GuidanceSourceType,
  GuidanceValueType,
} from '../../types/financial.ts';
import { getScreenerTableForGuidanceMetric } from '../guidance.ts';
import { parsePeriodEndMs } from '../valuation.ts';

export function isPlaceholderUrlString(url: string): boolean {
  const lower = url.trim().toLowerCase();
  if (!lower) return true;
  if (
    lower === 'https://...' ||
    lower === 'http://...' ||
    lower.includes('...') ||
    lower.includes('your-url') ||
    lower.includes('<url>') ||
    lower.includes('placeholder')
  ) {
    return true;
  }
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'example.com' ||
      host.endsWith('.example.com') ||
      host === 'example.org' ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return true;
  }
}

export function isSafeHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isVerifiedPrimaryHttpUrl(rawUrl: unknown): rawUrl is string {
  return isSafeHttpUrl(rawUrl) && !isPlaceholderUrlString(rawUrl);
}

export function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[₹,%]/g, '').replace(/,/g, '').trim();
    if (!cleaned) return null;
    const n = Number.parseFloat(cleaned);
    if (Number.isFinite(n)) return Math.round(n * 100) / 100;
  }
  return null;
}

export function sanitizeTickerToken(raw: unknown): string {
  return String(raw ?? '')
    .toUpperCase()
    .trim()
    .replace(/\.(NS|BO)$/i, '');
}

export function isValidTickerToken(ticker: string): boolean {
  return /^[A-Z0-9&-]{1,20}$/.test(ticker);
}

export function coerceMetric(raw: unknown): GuidanceMetric | null {
  const s = String(raw ?? '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (s === 'sales' || s === 'revenue' || s === 'topline' || s === 'top_line' || s === 'income') {
    return 'sales';
  }
  if (
    s === 'opm' ||
    s === 'opm_pct' ||
    s === 'opm_%' ||
    s === 'nim' ||
    s === 'nim_pct' ||
    s === 'ebitda_margin' ||
    s === 'operating_margin' ||
    s === 'financing_margin' ||
    s === 'margin'
  ) {
    return 'opm';
  }
  if (
    s === 'ebitda' ||
    s === 'operating_profit' ||
    s === 'op' ||
    s === 'ebit' ||
    s === 'financing_profit'
  ) {
    return 'ebitda';
  }
  if (
    s === 'net_profit' ||
    s === 'pat' ||
    s === 'profit_after_tax' ||
    s === 'net_income'
  ) {
    return 'net_profit';
  }
  if (s === 'eps' || s === 'diluted_eps' || s === 'eps_inr') {
    return 'eps';
  }
  if (s === 'capex' || s === 'cwip' || s === 'capital_expenditure' || s === 'capex_cr') {
    return 'capex';
  }
  if (s === 'gross_npa' || s === 'gnpa' || s === 'gross_npa_%' || s === 'gross_npa_pct') {
    return 'gross_npa';
  }
  if (s === 'net_npa' || s === 'nnpa' || s === 'net_npa_%' || s === 'net_npa_pct') {
    return 'net_npa';
  }
  if (s === 'inventory_days' || s === 'inventory' || s === 'inv_days') {
    return 'inventory_days';
  }
  if (s === 'borrowings' || s === 'borrowing' || s === 'debt' || s === 'total_debt' || s === 'net_debt') {
    return 'borrowings';
  }
  return null;
}

export function coerceFrequency(raw: unknown, periodLabel: string): GuidanceFrequency {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'quarterly' || s === 'quarter' || s === 'q' || s === 'half_yearly' || s === 'half-yearly') {
    return 'quarterly';
  }
  if (s === 'yearly' || s === 'annual' || s === 'fy' || s === 'year') return 'yearly';
  if (/^(Q[1-4]|H[12])|^(Jan|Feb|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}/i.test(periodLabel.trim())) {
    return 'quarterly';
  }
  return 'yearly';
}

export function coerceValueType(raw: unknown, metric: GuidanceMetric): GuidanceValueType {
  const s = String(raw ?? '').toLowerCase().trim();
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
  if (s.includes('growth') || s.includes('yoy')) return 'growth_pct';
  if (s.includes('margin') || s.includes('opm') || s.includes('nim') || s.includes('npa') || s === 'pct' || s === '%') {
    return 'margin_pct';
  }
  if (s.includes('abs') || s.includes('cr') || s.includes('crore')) return 'absolute_cr';
  if (s.includes('eps') || s.includes('inr') || s.includes('rs')) return 'eps_inr';
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') return 'margin_pct';
  if (metric === 'inventory_days') return 'days';
  if (metric === 'eps') return 'eps_inr';
  if (metric === 'ebitda' || metric === 'capex' || metric === 'borrowings') return 'absolute_cr';
  return 'growth_pct';
}

export function coerceGuidanceBasis(raw: unknown, derivationBasis?: string): GuidanceBasis {
  const s = String(raw ?? '').toLowerCase().trim();
  if (
    s === 'estimated' ||
    s === 'derived' ||
    s === 'implied' ||
    s === 'inferred' ||
    s === 'guessed' ||
    s === 'estimate'
  ) {
    return 'estimated';
  }
  if (s === 'direct' || s === 'explicit' || s === 'stated') return 'direct';
  if (derivationBasis && derivationBasis.trim().length > 0) return 'estimated';
  return 'direct';
}

export function coerceSourceType(raw: unknown): GuidanceSourceType {
  const s = String(raw ?? '').toLowerCase().trim();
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
  if (s.includes('annual') || s.includes('yearly report') || s === 'ar') return 'annual_report';
  if (s.includes('quarterly') || s.includes('q1 report') || s.includes('q2 report') || s.includes('q3 report') || s.includes('q4 report')) {
    return 'quarterly_report';
  }
  if (s.includes('present') || s.includes('ppt') || s.includes('deck') || s.includes('slide')) {
    return 'ppt';
  }
  if (s.includes('update')) return 'business_update';
  if (s.includes('fil') || s.includes('exchange') || s.includes('bse') || s.includes('nse')) {
    return 'filing';
  }
  if (s.includes('analyst') || s.includes('broker')) {
    return 'analyst';
  }
  return 'concall';
}

export function coerceSectorType(raw: unknown): GuidanceDriverSector {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'retail' || s === 'manufacturing' || s === 'it_banks' || s === 'general') {
    return s;
  }
  if (s.includes('retail') || s.includes('store') || s.includes('sssg')) return 'retail';
  if (s.includes('manuf') || s.includes('chem') || s.includes('ems') || s.includes('capex')) {
    return 'manufacturing';
  }
  if (s.includes('it') || s.includes('bank') || s.includes('nbfc') || s.includes('nim')) {
    return 'it_banks';
  }
  return 'general';
}

export function coerceIsoDate(raw: unknown, fallbackDate: string): string {
  const s = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return fallbackDate;
}

export function inferIsHistorical(
  peer: CompanyPeerData | undefined,
  metric: GuidanceMetric,
  periodEndDate: string,
  frequency: GuidanceFrequency,
): boolean {
  const targetMs = Date.parse(`${periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return false;

  if (peer) {
    const table = getScreenerTableForGuidanceMetric(peer, metric, frequency);
    let maxReportedMs = 0;
    for (const col of table.columns) {
      const ms = parsePeriodEndMs(col);
      if (ms !== null && ms > maxReportedMs) maxReportedMs = ms;
    }
    if (maxReportedMs > 0) {
      return targetMs <= maxReportedMs + 15 * 24 * 60 * 60 * 1000;
    }
  }

  return targetMs <= Date.now();
}
