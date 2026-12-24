import type {
  GuidanceMetric,
  GuidanceRevisionDirection,
  GuidanceVerdict,
  MetricUnit,
  PriceDataSource,
} from '../../types/financial.ts';
import type { AlignedChartRow } from '../../utils/valuation.ts';
import { isLowerBetterMetric } from '../../utils/guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatMultiple,
  formatPercent,
} from '../../utils/formatters.ts';

export interface CustomTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
  payload?: AlignedChartRow;
}

export function formatTooltipValue(
  value: number,
  unit: MetricUnit,
  fairComparison: boolean,
): string {
  if (fairComparison) return formatPercent(value, 1, true);
  if (unit === 'INR') return formatCurrencyInr(value, 1);
  if (unit === 'Cr') return formatCrores(value, 0);
  if (unit === '%') return formatPercent(value, 1);
  if (unit === 'days') return `${formatIndianNumber(value, 0)} days`;
  if (unit === 'count') return formatIndianNumber(Math.round(value), 0);
  return formatMultiple(value, 1);
}

export function getMarkerVerdictColor(verdict: GuidanceVerdict, isDark = false): string {
  switch (verdict) {
    case 'beat':
      return isDark ? '#34D399' : '#15803D';
    case 'missed':
      return isDark ? '#F87171' : '#DC2626';
    case 'in_range':
    default:
      return isDark ? '#60A5FA' : '#1D4ED8';
  }
}

export function formatVerdictLabel(verdict: GuidanceVerdict): { text: string; className: string } {
  switch (verdict) {
    case 'beat':
      return { text: 'Beat', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'in_range':
      return { text: 'In-Range', className: 'text-blue-700 dark:text-blue-400' };
    case 'missed':
      return { text: 'Missed', className: 'text-red-700 dark:text-red-400' };
    default:
      return { text: 'Forward Target', className: 'text-blue-700 dark:text-blue-400' };
  }
}

export function formatDirectionSummary(
  dir: GuidanceRevisionDirection,
  metric?: GuidanceMetric,
): {
  text: string;
  className: string;
} {
  const lowerBetter = metric ? isLowerBetterMetric(metric) : false;
  switch (dir) {
    case 'raised':
      return {
        text: '↑ Raised',
        className: lowerBetter
          ? 'text-red-700 dark:text-red-400'
          : 'text-emerald-700 dark:text-emerald-400',
      };
    case 'lowered':
      return {
        text: '↓ Lowered',
        className: lowerBetter
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
      };
    case 'narrowed':
      return { text: '↔ Narrowed', className: 'text-blue-700 dark:text-blue-400' };
    case 'widened':
      return { text: '↔ Widened', className: 'text-amber-700 dark:text-amber-400' };
    case 'reiterated':
      return { text: '→ Reiterated', className: 'text-slate-600 dark:text-slate-400' };
    default:
      return { text: '• Initial', className: 'text-slate-600 dark:text-slate-400' };
  }
}

export function formatBackupPriceSourceLabel(source?: PriceDataSource): string | null {
  switch (source) {
    case 'moneycontrol':
      return 'Moneycontrol';
    case 'groww':
      return 'Groww';
    case 'csv':
      return 'CSV';
    default:
      return null;
  }
}
