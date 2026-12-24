import type { RadarMatrixSortKey } from '../../utils/peerRadarMatrix.ts';

export interface RadarMatrixTableColumn {
  key: RadarMatrixSortKey;
  label: string;
  align: 'left' | 'right';
  title?: string;
  padClass: string;
}

export const RADAR_MATRIX_TABLE_COLUMNS: RadarMatrixTableColumn[] = [
  { key: 'ticker', label: 'Company', align: 'left', padClass: 'pl-4 pr-2' },
  {
    key: 'compositeScore',
    label: 'Composite',
    align: 'right',
    title: 'Weighted normalized score across rated pillars (0–100)',
    padClass: 'px-2',
  },
  {
    key: 'valuationScore',
    label: 'Valuation',
    align: 'right',
    title: 'Basket percentile rank combining P/E & EV/EBITDA (higher = cheaper)',
    padClass: 'px-2 border-l border-slate-100 dark:border-slate-800',
  },
  {
    key: 'stockPE',
    label: 'P/E · EV/EB',
    align: 'right',
    title: 'Current Stock P/E and Trailing EV/EBITDA multiples',
    padClass: 'px-2',
  },
  {
    key: 'capitalReturnScore',
    label: 'Return Score',
    align: 'right',
    title: 'Basket percentile rank combining RoCE % & ROE %',
    padClass: 'px-2 border-l border-slate-100 dark:border-slate-800',
  },
  {
    key: 'rocePct',
    label: 'RoCE / ROE',
    align: 'right',
    title: 'Return on Capital Employed and Return on Equity (%)',
    padClass: 'px-2',
  },
  {
    key: 'marginTrendScore',
    label: 'Margin Score',
    align: 'right',
    title: 'Basket percentile rank combining TTM OPM % and YoY OPM change (pp)',
    padClass: 'px-2 border-l border-slate-100 dark:border-slate-800',
  },
  {
    key: 'opmDeltaYoYPp',
    label: 'OPM & Δ YoY',
    align: 'right',
    title: 'TTM Operating Margin (%) and YoY expansion/compression in percentage points',
    padClass: 'px-2',
  },
  {
    key: 'guidanceScore',
    label: 'Guidance Hit',
    align: 'right',
    title: 'Management guidance hit rate (Beat + In-Range % across evaluated periods)',
    padClass: 'px-2 border-l border-slate-100 dark:border-slate-800',
  },
  {
    key: 'hitRatePct',
    label: 'Track Record',
    align: 'right',
    title: 'Evaluated Beat + In-Range count and inferred management style',
    padClass: 'pl-2 pr-4',
  },
];

export function RadarScoreBarCell({
  score,
  fallbackLabel,
}: {
  score: number | null;
  fallbackLabel?: string;
}) {
  if (score === null || !Number.isFinite(score)) {
    return (
      <span className="font-mono text-slate-400 dark:text-slate-500">
        {fallbackLabel ?? '—'}
      </span>
    );
  }
  const rounded = Math.round(score);
  const barTone =
    rounded >= 70
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : rounded >= 40
        ? 'bg-blue-600 dark:bg-blue-500'
        : 'bg-amber-600 dark:bg-amber-500';
  const textTone =
    rounded >= 70
      ? 'text-emerald-700 dark:text-emerald-400'
      : rounded >= 40
        ? 'text-slate-800 dark:text-slate-200'
        : 'text-amber-700 dark:text-amber-400';

  return (
    <div className="inline-flex flex-col items-end gap-1 min-w-[46px]">
      <span className={`font-mono tabular-nums font-semibold ${textTone}`}>{rounded}</span>
      <span className="w-11 h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <span
          className={`block h-full rounded-full ${barTone}`}
          style={{ width: `${Math.max(4, Math.min(100, rounded))}%` }}
        />
      </span>
    </div>
  );
}

export function fmtRadarMult(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)}x`;
}

export function fmtRadarPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val.toFixed(1)}%`;
}

export function fmtRadarPp(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}pp`;
}
