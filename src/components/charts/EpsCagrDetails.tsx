import type { EpsCagrPeerEntry } from '../../utils/epsCagrComparison.ts';
import { formatPercent } from '../../utils/formatters.ts';

interface EpsCagrTooltipProps {
  entry: EpsCagrPeerEntry;
  bar3yColor: string;
  bar5yColor: string;
}

export function EpsCagrTooltip({ entry, bar3yColor, bar5yColor }: EpsCagrTooltipProps) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg px-3 py-2.5 text-xs space-y-1.5 min-w-[210px]">
      <div className="border-b border-slate-100 dark:border-slate-800 pb-1">
        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
          {entry.ticker}
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
          {entry.companyName}
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: bar3yColor }} />
          3Y CAGR
        </span>
        <strong className="text-slate-900 dark:text-slate-100">
          {entry.cagr3yPct !== null ? formatPercent(entry.cagr3yPct, 1, true) : '—'}
        </strong>
      </div>
      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 pl-3.5">
        {entry.cagr3yPct !== null && entry.startYearLabel3y && entry.endYearLabel
          ? `₹${entry.startEps3y?.toFixed(1)} (${entry.startYearLabel3y}) → ₹${entry.endEps?.toFixed(1)} (${entry.endYearLabel})`
          : (entry.unavailableReason3y ?? 'Unavailable')}
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums pt-0.5">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: bar5yColor }} />
          5Y CAGR
        </span>
        <strong className="text-slate-900 dark:text-slate-100">
          {entry.cagr5yPct !== null ? formatPercent(entry.cagr5yPct, 1, true) : '—'}
        </strong>
      </div>
      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 pl-3.5">
        {entry.cagr5yPct !== null && entry.startYearLabel5y && entry.endYearLabel
          ? `₹${entry.startEps5y?.toFixed(1)} (${entry.startYearLabel5y}) → ₹${entry.endEps?.toFixed(1)} (${entry.endYearLabel})`
          : (entry.unavailableReason5y ?? 'Unavailable')}
      </div>
      {entry.accelDeltaPct !== null && (
        <div className="border-t border-slate-100 dark:border-slate-800 pt-1 flex items-center justify-between font-mono text-[11px]">
          <span className="text-slate-500 dark:text-slate-400">3Y vs 5Y</span>
          <span
            className={
              entry.accelDeltaPct > 0
                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                : entry.accelDeltaPct < 0
                  ? 'font-semibold text-red-700 dark:text-red-400'
                  : 'text-slate-600 dark:text-slate-300'
            }
          >
            {entry.accelDeltaPct > 0 ? '+' : ''}
            {entry.accelDeltaPct.toFixed(1)} pp
          </span>
        </div>
      )}
    </div>
  );
}

interface EpsCagrSummaryTableProps {
  entries: EpsCagrPeerEntry[];
  focalTicker: string | null;
  onSelectFocalTicker?: (ticker: string) => void;
}

export function EpsCagrSummaryTable({
  entries,
  focalTicker,
  onSelectFocalTicker,
}: EpsCagrSummaryTableProps) {
  return (
    <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded">
      <table className="w-full text-[11px] font-mono tabular-nums">
        <caption className="sr-only">
          Side-by-side 3-year and 5-year EPS CAGR comparison across active peer stocks
        </caption>
        <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
          <tr>
            <th scope="col" className="text-left px-3 py-1.5 font-semibold">Ticker</th>
            <th scope="col" className="text-right px-3 py-1.5 font-semibold">Latest EPS</th>
            <th scope="col" className="text-right px-3 py-1.5 font-semibold text-blue-700 dark:text-blue-400">3Y CAGR</th>
            <th scope="col" className="text-right px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-400">5Y CAGR</th>
            <th scope="col" className="text-right px-3 py-1.5 font-semibold">3Y vs 5Y</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {entries.map((entry) => {
            const isFocal = focalTicker === entry.ticker;
            return (
              <tr
                key={entry.ticker}
                tabIndex={onSelectFocalTicker ? 0 : undefined}
                role={onSelectFocalTicker ? 'button' : undefined}
                aria-pressed={onSelectFocalTicker ? isFocal : undefined}
                onClick={() => onSelectFocalTicker?.(entry.ticker)}
                onKeyDown={(e) => {
                  if (!onSelectFocalTicker) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectFocalTicker(entry.ticker);
                  }
                }}
                className={`transition-colors ${
                  onSelectFocalTicker
                    ? 'cursor-pointer hover:bg-blue-50/50 dark:hover:bg-blue-950/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500'
                    : ''
                } ${isFocal ? 'bg-blue-50/70 dark:bg-blue-950/40' : ''}`}
              >
                <td className="px-3 py-2 sm:py-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  {entry.ticker}
                </td>
                <td className="px-3 py-2 sm:py-1.5 text-right text-slate-600 dark:text-slate-300">
                  {entry.endEps !== null
                    ? `₹${entry.endEps.toFixed(1)}${entry.endYearLabel ? ` (${entry.endYearLabel})` : ''}`
                    : '—'}
                </td>
                <td className="px-3 py-2 sm:py-1.5 text-right font-semibold text-blue-700 dark:text-blue-400">
                  {entry.cagr3yPct !== null ? formatPercent(entry.cagr3yPct, 1, true) : '—'}
                </td>
                <td className="px-3 py-2 sm:py-1.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                  {entry.cagr5yPct !== null ? formatPercent(entry.cagr5yPct, 1, true) : '—'}
                </td>
                <td
                  className={`px-3 py-2 sm:py-1.5 text-right font-semibold ${
                    entry.accelDeltaPct === null
                      ? 'text-slate-400 dark:text-slate-500'
                      : entry.accelDeltaPct > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : entry.accelDeltaPct < 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {entry.accelDeltaPct !== null
                    ? `${entry.accelDeltaPct > 0 ? '+' : ''}${entry.accelDeltaPct.toFixed(1)} pp`
                    : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
