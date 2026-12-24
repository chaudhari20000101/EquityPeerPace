import { RotateCcw } from 'lucide-react';
import {
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
  getPeerColor,
} from '../../utils/formatters.ts';
import type {
  PeerScenarioOverride,
  PeerScenarioRow,
  ScenarioMultipleMode,
} from '../../utils/valuationScenarios.ts';

function upsideClass(pct: number): string {
  if (pct >= 10) return 'text-emerald-700 dark:text-emerald-400';
  if (pct >= 0) return 'text-emerald-600/80 dark:text-emerald-400/80';
  if (pct <= -10) return 'text-red-700 dark:text-red-400';
  return 'text-red-600/80 dark:text-red-400/80';
}

interface ScenarioTableRowProps {
  row: PeerScenarioRow;
  mode: ScenarioMultipleMode;
  isFocal: boolean;
  isDark: boolean;
  onFocusPeer: (ticker: string) => void;
  onUpdateField: (ticker: string, field: keyof PeerScenarioOverride, raw: string) => void;
  onResetPeer: (ticker: string) => void;
}

export function ScenarioTableRow({
  row: r,
  mode,
  isFocal,
  isDark,
  onFocusPeer,
  onUpdateField,
  onResetPeer,
}: ScenarioTableRowProps) {
  const minP = Math.min(r.bear.impliedPrice, r.cmp);
  const maxP = Math.max(r.bull.impliedPrice, r.cmp);
  const span = Math.max(1, maxP - minP);
  const cmpPos = ((r.cmp - minP) / span) * 100;
  const bearPos = ((r.bear.impliedPrice - minP) / span) * 100;
  const bullPos = ((r.bull.impliedPrice - minP) / span) * 100;
  const basePos = ((r.base.impliedPrice - minP) / span) * 100;

  const sourceLabel =
    r.source === 'custom'
      ? 'Custom'
      : r.source === 'guided'
        ? 'Guided'
        : '3Y Est.';

  return (
    <tr
      className={
        isFocal
          ? 'bg-blue-50/40 dark:bg-blue-950/30'
          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
      }
    >
      <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onFocusPeer(r.ticker)}
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded px-1 -mx-1"
          >
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{ backgroundColor: getPeerColor(r.peerIndex, isDark) }}
            />
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
              {r.ticker}
            </span>
          </button>
          {r.hasCustomOverride && (
            <button
              type="button"
              onClick={() => onResetPeer(r.ticker)}
              title={`Reset ${r.ticker} assumptions`}
              aria-label={`Reset ${r.ticker} assumptions`}
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded p-0.5"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
          {r.horizonLabel} ·{' '}
          <span
            className={
              r.source === 'guided'
                ? 'text-blue-700 dark:text-blue-400 font-semibold'
                : r.source === 'custom'
                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                  : ''
            }
          >
            {sourceLabel}
          </span>
        </div>
      </td>

      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
        {formatCurrencyInr(r.cmp, 0)}
      </td>

      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
        <div>
          {mode === 'pe'
            ? `₹${r.baseTtmMetric.toFixed(1)}`
            : `₹${Math.round(r.baseTtmMetric).toLocaleString('en-IN')}Cr`}
        </div>
        <div className="text-[10px] text-slate-500 dark:text-slate-400">
          {formatMultiple(r.currentMultiple, 1)}
        </div>
      </td>

      {(['bear', 'base', 'bull'] as const).map((tier) => {
        const sc = r[tier];
        const gField = `${tier}GrowthPct` as keyof PeerScenarioOverride;
        const mField = `${tier}Multiple` as keyof PeerScenarioOverride;
        return (
          <td
            key={tier}
            className="py-2 px-2.5 border-l border-slate-100 dark:border-slate-800 whitespace-nowrap"
          >
            <div className="flex items-center justify-center gap-1">
              <label className="sr-only" htmlFor={`${r.ticker}-${tier}-g`}>
                {r.ticker} {tier} growth %
              </label>
              <input
                id={`${r.ticker}-${tier}-g`}
                type="number"
                step="1"
                value={sc.growthPct}
                onChange={(e) => onUpdateField(r.ticker, gField, e.target.value)}
                title={`${tier} earnings growth %`}
                className="w-[52px] h-9 sm:h-6 px-1 text-right font-mono text-[11px] tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
              <span className="text-[10px] text-slate-400">%</span>
              <label className="sr-only" htmlFor={`${r.ticker}-${tier}-m`}>
                {r.ticker} {tier} exit multiple
              </label>
              <input
                id={`${r.ticker}-${tier}-m`}
                type="number"
                step="0.5"
                min="1"
                value={sc.targetMultiple}
                onChange={(e) => onUpdateField(r.ticker, mField, e.target.value)}
                title={`${tier} exit ${mode === 'pe' ? 'P/E' : 'EV/EBITDA'} multiple`}
                className="w-[50px] h-9 sm:h-6 px-1 text-right font-mono text-[11px] tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
              <span className="text-[10px] text-slate-400">x</span>
            </div>
            <div className="text-center font-mono tabular-nums mt-1">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                ₹{sc.impliedPrice.toLocaleString('en-IN')}
              </span>{' '}
              <span className={`text-[10px] font-semibold ${upsideClass(sc.upsidePct)}`}>
                ({formatPercent(sc.upsidePct, 1, true)})
              </span>
            </div>
          </td>
        );
      })}

      <td className="py-2.5 pl-3 pr-4 border-l border-slate-100 dark:border-slate-800 whitespace-nowrap">
        <div className="relative h-2.5 w-32 bg-slate-100 dark:bg-slate-800 rounded-full overflow-visible my-1">
          <div
            className="absolute top-0.5 h-1.5 rounded-full bg-gradient-to-r from-red-400 via-slate-400 to-emerald-500 opacity-75"
            style={{
              left: `${Math.min(bearPos, bullPos)}%`,
              width: `${Math.max(4, Math.abs(bullPos - bearPos))}%`,
            }}
          />
          <div
            className="absolute -top-0.5 w-1 h-3.5 rounded-xs bg-blue-600 dark:bg-blue-400"
            style={{ left: `${basePos}%` }}
            title={`Base target ₹${r.base.impliedPrice}`}
          />
          <div
            className="absolute -top-1 w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-white border-2 border-white dark:border-slate-900 shadow-xs"
            style={{ left: `calc(${cmpPos}% - 5px)` }}
            title={`CMP ₹${Math.round(r.cmp)}`}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
          <span>CMP pin</span>
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            {r.riskRewardRatio !== null ? `R/R ${r.riskRewardRatio.toFixed(1)}x` : 'R/R —'}
          </span>
        </div>
      </td>
    </tr>
  );
}
