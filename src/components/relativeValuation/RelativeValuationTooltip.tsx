import type { RelativeRatioPoint } from '../../utils/relativeValuation.ts';

export function formatZScore(z: number | null): string {
  if (z === null || !Number.isFinite(z)) return '—';
  return `${z >= 0 ? '+' : ''}${z.toFixed(2)}σ`;
}

export function formatPctDelta(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

interface RelativeValuationTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: RelativeRatioPoint }>;
  tickerA: string;
  tickerB: string;
  metricLabel: string;
}

export function RelativeValuationTooltip({
  active,
  payload,
  tickerA,
  tickerB,
  metricLabel,
}: RelativeValuationTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg px-3 py-2 text-xs">
      <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
        {pt.periodLabel}{' '}
        <span className="font-mono font-normal text-[10px] text-slate-500">
          ({pt.dateLabel})
        </span>
      </div>
      <div className="space-y-0.5 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">
            {tickerA} {metricLabel}:
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {pt.multipleA.toFixed(2)}x
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">
            {tickerB} {metricLabel}:
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {pt.multipleB.toFixed(2)}x
          </span>
        </div>
        <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <span className="text-blue-700 dark:text-blue-400 font-semibold">
            Ratio (A ÷ B):
          </span>
          <span className="font-bold text-blue-700 dark:text-blue-400">
            {pt.ratio.toFixed(2)}x
          </span>
        </div>
        {pt.pctVsMedian !== null && (
          <div className="flex items-center justify-between gap-4 text-[11px]">
            <span className="text-slate-500">vs Median:</span>
            <span
              className={
                pt.pctVsMedian >= 0
                  ? 'text-red-700 dark:text-red-400 font-semibold'
                  : 'text-emerald-700 dark:text-emerald-400 font-semibold'
              }
            >
              {formatPctDelta(pt.pctVsMedian)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
