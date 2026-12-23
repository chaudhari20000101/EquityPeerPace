import {
  formatCrores,
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
} from '../../utils/formatters.ts';
import type { ValuationGrowthScatterPoint } from '../../utils/valuationScenarios.ts';

function formatAxisVal(value: number, unit: 'x' | '%'): string {
  return unit === 'x' ? `${Math.round(value * 10) / 10}x` : `${Math.round(value * 10) / 10}%`;
}

interface ScatterTooltipCardProps {
  point: ValuationGrowthScatterPoint;
  xLabel: string;
  xUnit: 'x' | '%';
  yLabel: string;
  yUnit: 'x' | '%';
  quadrantLabel: string;
  quadrantToneClass: string;
}

export function ScatterTooltipCard({
  point: pt,
  xLabel,
  xUnit,
  yLabel,
  yUnit,
  quadrantLabel,
  quadrantToneClass,
}: ScatterTooltipCardProps) {
  return (
    <div className="bg-white/98 dark:bg-slate-900/98 border border-slate-200 dark:border-slate-700 shadow-lg rounded-md px-3 py-2.5 text-xs min-w-[220px]">
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
          {pt.ticker}
        </span>
        <span className={`text-[10px] font-semibold ${quadrantToneClass}`}>
          {quadrantLabel}
        </span>
      </div>
      <div className="space-y-1 font-mono tabular-nums text-[11px]">
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-500 dark:text-slate-400">{xLabel}</span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {formatAxisVal(pt.x, xUnit)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-500 dark:text-slate-400">{yLabel}</span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {formatAxisVal(pt.y, yUnit)}
          </span>
        </div>
        <div className="flex justify-between gap-4 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span className="font-sans text-slate-500 dark:text-slate-400">CMP / Mkt Cap</span>
          <span className="text-slate-700 dark:text-slate-300">
            {formatCurrencyInr(pt.cmp, 0)} · {formatCrores(pt.marketCapCr, 0)}
          </span>
        </div>
        {pt.fwdPe !== null && (
          <div className="flex justify-between gap-4">
            <span className="font-sans text-slate-500 dark:text-slate-400">
              Fwd P/E {pt.horizonLabel ? `(${pt.horizonLabel})` : ''}
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              {formatMultiple(pt.fwdPe, 1)}
            </span>
          </div>
        )}
        {pt.fwdSalesGrowthPct !== null && (
          <div className="flex justify-between gap-4">
            <span className="font-sans text-slate-500 dark:text-slate-400">Guided Sales %</span>
            <span className="text-slate-700 dark:text-slate-300">
              {formatPercent(pt.fwdSalesGrowthPct, 1, true)}
            </span>
          </div>
        )}
        {pt.hitRatePct !== null && (
          <div className="flex justify-between gap-4">
            <span className="font-sans text-slate-500 dark:text-slate-400">Hit Rate</span>
            <span className="text-slate-700 dark:text-slate-300">{pt.hitRatePct}%</span>
          </div>
        )}
      </div>
    </div>
  );
}
