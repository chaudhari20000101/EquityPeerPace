import type {
  CompanyPeerData,
  GuidanceFrequency,
  GuidanceMetric,
} from '../../types/financial.ts';
import { findRowByKeywords, parsePeriodEndMs } from '../valuation.ts';
import { normalizeHalfYearPeriodLabel } from './guidanceMeta.ts';

export function resolveGuidancePeriodDate(
  periodLabel: string,
  frequency: GuidanceFrequency,
): string {
  const clean = periodLabel.trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  const qFyMatch = clean.match(/^Q([1-4])\s*FY\s*'?(\d{2,4})E?$/i);
  if (qFyMatch) {
    const q = Number.parseInt(qFyMatch[1], 10);
    const rawYear = Number.parseInt(qFyMatch[2], 10);
    const fyYear = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (q === 1) return `${fyYear - 1}-06-30`;
    if (q === 2) return `${fyYear - 1}-09-30`;
    if (q === 3) return `${fyYear - 1}-12-31`;
    return `${fyYear}-03-31`;
  }

  const halfYear = normalizeHalfYearPeriodLabel(clean);
  if (halfYear) {
    return halfYear.periodEndDate;
  }

  const fyMatch = clean.match(/^FY\s*'?(\d{2,4})E?$/i);
  if (fyMatch) {
    const rawYear = Number.parseInt(fyMatch[1], 10);
    const fyYear = rawYear < 100 ? 2000 + rawYear : rawYear;
    return `${fyYear}-03-31`;
  }

  const parsedMs = parsePeriodEndMs(clean);
  if (parsedMs !== null) {
    return new Date(parsedMs).toISOString().slice(0, 10);
  }

  const now = new Date();
  const targetYear =
    frequency === 'yearly' ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  return `${targetYear}-03-31`;
}

export function toScreenerMonthYear(isoDate: string): string {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ms)) return isoDate;
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function getLatestHistoricalPriceDateMs(peer: CompanyPeerData): number {
  if (peer.weeklyPrices.length > 0) {
    return peer.weeklyPrices[peer.weeklyPrices.length - 1].timestamp;
  }
  return Date.now();
}

export function getLatestReportedPeriodMs(
  peer: CompanyPeerData,
  frequency: GuidanceFrequency,
): number {
  const table =
    frequency === 'quarterly' ? peer.screener.quarters : peer.screener.profitLoss;
  let latest = 0;
  for (const col of table.columns) {
    const ms = parsePeriodEndMs(col);
    if (ms !== null && ms > latest) latest = ms;
  }
  return latest > 0 ? latest : getLatestHistoricalPriceDateMs(peer);
}

export function getKeywordsForGuidanceMetric(metric: GuidanceMetric): string[] {
  switch (metric) {
    case 'sales':
      return ['sales', 'revenue'];
    case 'opm':
      return ['opm %', 'financing margin %'];
    case 'ebitda':
      return ['operating profit', 'financing profit'];
    case 'net_profit':
      return ['net profit'];
    case 'eps':
      return ['eps in rs', 'eps'];
    case 'capex':
      return ['cwip'];
    case 'gross_npa':
      return ['gross npa %'];
    case 'net_npa':
      return ['net npa %'];
    case 'inventory_days':
      return ['inventory days'];
    case 'borrowings':
      return ['borrowings'];
  }
}

export function getScreenerTableForGuidanceMetric(
  peer: CompanyPeerData,
  metric: GuidanceMetric,
  frequency: GuidanceFrequency,
) {
  switch (metric) {
    case 'gross_npa':
    case 'net_npa':
      return peer.screener.quarters;
    case 'capex':
    case 'borrowings':
      return peer.screener.balanceSheet;
    case 'inventory_days':
      return peer.screener.ratios;
    default:
      return frequency === 'quarterly' ? peer.screener.quarters : peer.screener.profitLoss;
  }
}

export function lookupActualValueForPeriod(
  peer: CompanyPeerData,
  metric: GuidanceMetric,
  frequency: GuidanceFrequency,
  periodEndDate: string,
): number | null {
  const targetMs = Date.parse(`${periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return null;

  const table = getScreenerTableForGuidanceMetric(peer, metric, frequency);
  const row = findRowByKeywords(table, getKeywordsForGuidanceMetric(metric));
  if (!row) return null;

  let bestIdx = -1;
  let bestDiff = Infinity;
  const maxToleranceMs = 20 * 24 * 60 * 60 * 1000;

  for (let i = 0; i < table.columns.length; i++) {
    const colMs = parsePeriodEndMs(table.columns[i]);
    if (colMs === null) continue;
    const diff = Math.abs(colMs - targetMs);
    if (diff <= maxToleranceMs && diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }

  if (bestIdx < 0) return null;
  const val = row.values[bestIdx];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}
