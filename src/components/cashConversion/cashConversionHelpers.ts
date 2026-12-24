import type { PeerCashConversionSummary } from '../../utils/cashWorkingCapital.ts';

export type CashConversionSortKey =
  | 'ticker'
  | 'cfoCr'
  | 'capexCr'
  | 'fcfCr'
  | 'cfoToEbitdaPct'
  | 'cfoToPatPct'
  | 'avg3yCfoToPatPct'
  | 'fcfToPatPct'
  | 'debtorDays'
  | 'inventoryDays'
  | 'daysPayable'
  | 'cashConversionCycle'
  | 'workingCapitalDays';

export const CASH_CONVERSION_COLUMNS: Array<
  [CashConversionSortKey, string, 'left' | 'right', string]
> = [
  ['ticker', 'Company', 'left', 'pl-4 pr-2'],
  ['cfoCr', 'CFO', 'right', 'px-2'],
  ['capexCr', 'Capex*', 'right', 'px-2'],
  ['fcfCr', 'FCF', 'right', 'px-2'],
  ['cfoToEbitdaPct', 'CFO/EBITDA', 'right', 'px-2 border-l border-slate-200 dark:border-slate-800'],
  ['cfoToPatPct', 'CFO/PAT', 'right', 'px-2'],
  ['avg3yCfoToPatPct', '3Y CFO/PAT', 'right', 'px-2'],
  ['fcfToPatPct', 'FCF/PAT', 'right', 'px-2'],
  ['debtorDays', 'Debtor', 'right', 'px-2 border-l border-slate-200 dark:border-slate-800'],
  ['inventoryDays', 'Inventory', 'right', 'px-2'],
  ['daysPayable', 'Payable', 'right', 'px-2'],
  ['cashConversionCycle', 'CCC (YoY)', 'right', 'px-2'],
  ['workingCapitalDays', 'WC Days', 'right', 'pl-2 pr-4'],
];

export function fmtPct(v: number | null): string {
  return v !== null && Number.isFinite(v) ? `${v.toFixed(0)}%` : '—';
}

export function fmtDays(v: number | null): string {
  return v !== null && Number.isFinite(v) ? `${Math.round(v)}d` : '—';
}

export function pctTone(v: number | null): string {
  if (v === null) return 'text-slate-400 dark:text-slate-500';
  if (v >= 85) return 'text-emerald-700 dark:text-emerald-400 font-semibold';
  if (v >= 55) return 'text-slate-800 dark:text-slate-200';
  return 'text-amber-700 dark:text-amber-400 font-semibold';
}

export function sortCashConversionSummaries(
  summaries: PeerCashConversionSummary[],
  sortKey: CashConversionSortKey,
  sortDir: 'asc' | 'desc',
): PeerCashConversionSummary[] {
  const copy = [...summaries];
  copy.sort((a, b) => {
    if (sortKey === 'ticker') {
      return sortDir === 'asc'
        ? a.ticker.localeCompare(b.ticker)
        : b.ticker.localeCompare(a.ticker);
    }
    const av = a[sortKey];
    const bv = b[sortKey];
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return sortDir === 'asc' ? av - bv : bv - av;
  });
  return copy;
}

export function buildBarComparisonData(summaries: PeerCashConversionSummary[]) {
  return summaries
    .filter((s) => !s.isBank && (s.cfoToPatPct !== null || s.fcfToPatPct !== null))
    .map((s) => ({
      ticker: s.ticker,
      cfoToPatPct: s.cfoToPatPct !== null ? Math.max(-100, Math.min(250, s.cfoToPatPct)) : null,
      fcfToPatPct: s.fcfToPatPct !== null ? Math.max(-100, Math.min(250, s.fcfToPatPct)) : null,
    }));
}
