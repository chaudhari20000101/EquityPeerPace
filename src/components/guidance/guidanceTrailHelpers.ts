import type {
  GuidanceMetric,
  GuidanceRevisionDirection,
  GuidanceSourceType,
  GuidanceValueType,
  GuidanceVerdict,
} from '../../types/financial.ts';
import { isLowerBetterMetric } from '../../utils/guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatPercent,
} from '../../utils/formatters.ts';

export const SOURCE_TYPE_OPTIONS: GuidanceSourceType[] = [
  'concall',
  'ppt',
  'business_update',
  'quarterly_report',
  'annual_report',
  'filing',
  'analyst',
];

export function formatRangeValue(val: number, valueType: GuidanceValueType): string {
  if (valueType === 'growth_pct') return formatPercent(val, 1, true);
  if (valueType === 'margin_pct') return formatPercent(val, 1);
  if (valueType === 'eps_inr') return formatCurrencyInr(val, 1);
  if (valueType === 'days') return `${formatIndianNumber(val, 0)} d`;
  return formatCrores(val, 0);
}

export function formatAbsoluteByMetric(val: number, metric: GuidanceMetric): string {
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return formatPercent(val, 1);
  }
  if (metric === 'eps') return formatCurrencyInr(val, 1);
  if (metric === 'inventory_days') return `${formatIndianNumber(val, 0)} days`;
  return formatCrores(val, 0);
}

export function directionMeta(
  dir: GuidanceRevisionDirection,
  metric: GuidanceMetric,
): {
  label: string;
  className: string;
  symbol: string;
} {
  const lowerBetter = isLowerBetterMetric(metric);
  switch (dir) {
    case 'raised':
      return {
        label: 'Raised',
        className: lowerBetter
          ? 'text-red-700 dark:text-red-400'
          : 'text-emerald-700 dark:text-emerald-400',
        symbol: '↑',
      };
    case 'lowered':
      return {
        label: 'Lowered',
        className: lowerBetter
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
        symbol: '↓',
      };
    case 'narrowed':
      return { label: 'Narrowed', className: 'text-blue-700 dark:text-blue-400', symbol: '↔' };
    case 'widened':
      return { label: 'Widened', className: 'text-amber-700 dark:text-amber-400', symbol: '↔' };
    case 'reiterated':
      return { label: 'Reiterated', className: 'text-slate-600 dark:text-slate-400', symbol: '→' };
    default:
      return { label: 'Initial', className: 'text-slate-500 dark:text-slate-400', symbol: '•' };
  }
}

export function verdictMeta(verdict: GuidanceVerdict): { label: string; className: string } {
  switch (verdict) {
    case 'beat':
      return { label: 'Beat Guidance', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'in_range':
      return { label: 'Within Range', className: 'text-blue-700 dark:text-blue-400' };
    case 'missed':
      return { label: 'Missed Guidance', className: 'text-red-700 dark:text-red-400' };
    default:
      return { label: 'Forward Target', className: 'text-slate-600 dark:text-slate-400' };
  }
}
