import type {
  FinancialRow,
  GuidanceRevisionDirection,
  ProjectedPeriodColumn,
  ProjectedRangeValue,
} from '../../types/financial.ts';
import { formatIndianNumber, formatPercent } from '../../utils/formatters.ts';

export function directionArrow(dir: GuidanceRevisionDirection | null): {
  symbol: string;
  className: string;
} | null {
  if (dir === 'raised') return { symbol: '↑', className: 'text-emerald-700 dark:text-emerald-400' };
  if (dir === 'lowered') return { symbol: '↓', className: 'text-red-700 dark:text-red-400' };
  if (dir === 'reiterated') return { symbol: '→', className: 'text-slate-500 dark:text-slate-400' };
  if (dir === 'narrowed' || dir === 'widened') {
    return { symbol: '↔', className: 'text-blue-700 dark:text-blue-400' };
  }
  return null;
}

export function getProjectedRangeForPlRow(
  row: Pick<FinancialRow, 'label'>,
  col: ProjectedPeriodColumn,
): { range: ProjectedRangeValue; kind: 'cr' | 'pct' | 'eps' } | null {
  const label = row.label.toLowerCase().trim();

  if (label === 'sales' || label === 'revenue') {
    return { range: col.sales, kind: 'cr' };
  }
  if (label === 'expenses') {
    return { range: col.expenses, kind: 'cr' };
  }
  if (label === 'operating profit' || label === 'financing profit') {
    return { range: col.operatingProfit, kind: 'cr' };
  }
  if (label === 'opm %' || label === 'financing margin %') {
    return { range: col.opmPct, kind: 'pct' };
  }
  if (label === 'net profit') {
    return { range: col.netProfit, kind: 'cr' };
  }
  if (label === 'eps in rs' || label === 'eps') {
    return { range: col.eps, kind: 'eps' };
  }
  return null;
}

export function formatProjectedCellParts(
  range: ProjectedRangeValue,
  kind: 'cr' | 'pct' | 'eps',
): { primary: string; subRange: string | null } {
  if (range.mid === null) return { primary: '—', subRange: null };

  const fmt = (v: number): string => {
    if (kind === 'pct') return formatPercent(v, 1);
    if (kind === 'eps') return formatIndianNumber(v, 2);
    return formatIndianNumber(v, 0);
  };

  const primary = fmt(range.mid);
  const hasSpread =
    range.low !== null &&
    range.high !== null &&
    Math.abs(range.high - range.low) > (kind === 'cr' ? 0.5 : 0.05);

  const subRange = hasSpread
    ? `${fmt(range.low as number)}–${fmt(range.high as number)}`
    : null;

  return { primary, subRange };
}
