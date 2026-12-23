import type {
  FundamentalCagrMetric,
  FundamentalCagrPeerEntry,
} from '../../utils/fundamentalCagrComparison.ts';
import { formatPercent } from '../../utils/formatters.ts';

function formatCrore(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  const formatted =
    abs >= 1000
      ? Math.round(val).toLocaleString('en-IN')
      : val.toFixed(abs >= 100 ? 0 : 1);
  return `₹${formatted} Cr`;
}

interface FundamentalCagrTooltipProps {
  entry: FundamentalCagrPeerEntry;
  metricLabelShort: string;
  bar3yColor: string;
  bar5yColor: string;
}

export function FundamentalCagrTooltip({
  entry,
  metricLabelShort,
  bar3yColor,
  bar5yColor,
}: FundamentalCagrTooltipProps) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg px-3 py-2.5 text-xs space-y-1.5 min-w-[220px]">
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
          3Y {metricLabelShort} CAGR
        </span>
        <strong className="text-slate-900 dark:text-slate-100">
          {entry.cagr3yPct !== null ? formatPercent(entry.cagr3yPct, 1, true) : '—'}
        </strong>
      </div>
      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 pl-3.5">
        {entry.cagr3yPct !== null && entry.startYearLabel3y && entry.endYearLabel
          ? `${formatCrore(entry.startValue3yCr)} (${entry.startYearLabel3y}) → ${formatCrore(entry.endValueCr)} (${entry.endYearLabel})`
          : (entry.unavailableReason3y ?? 'Unavailable')}
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums pt-0.5">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: bar5yColor }} />
          5Y {metricLabelShort} CAGR
        </span>
        <strong className="text-slate-900 dark:text-slate-100">
          {entry.cagr5yPct !== null ? formatPercent(entry.cagr5yPct, 1, true) : '—'}
        </strong>
      </div>
      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 pl-3.5">
        {entry.cagr5yPct !== null && entry.startYearLabel5y && entry.endYearLabel
          ? `${formatCrore(entry.startValue5yCr)} (${entry.startYearLabel5y}) → ${formatCrore(entry.endValueCr)} (${entry.endYearLabel})`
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

interface FundamentalCagrTableProps {
  entries: FundamentalCagrPeerEntry[];
  metric: FundamentalCagrMetric;
  metricLabel: { short: string; full: string };
  focalTicker: string | null;
  omittedNotes: string[];
  onSelectFocalTicker?: (ticker: string) => void;
}

export function FundamentalCagrTable({
  entries,
  metric,
  metricLabel,
  focalTicker,
  omittedNotes,
  onSelectFocalTicker,
}: FundamentalCagrTableProps) {
  const cagr3yClass =
    metric === 'revenue'
      ? 'text-violet-700 dark:text-violet-400'
      : 'text-amber-700 dark:text-amber-400';
  const cagr5yClass =
    metric === 'revenue'
      ? 'text-teal-700 dark:text-teal-400'
      : 'text-sky-700 dark:text-sky-400';

  return (
    <>
      <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded">
        <table className="w-full min-w-[440px] text-[11px] font-mono tabular-nums">
          <caption className="sr-only">
            Side-by-side 3-year and 5-year {metricLabel.full} CAGR comparison across active peer stocks
          </caption>
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
            <tr>
              <th scope="col" className="text-left px-3 py-1.5 font-semibold">Ticker</th>
              <th scope="col" className="text-right px-3 py-1.5 font-semibold">
                Latest {metricLabel.short}
              </th>
              <th scope="col" className={`text-right px-3 py-1.5 font-semibold ${cagr3yClass}`}>
                3Y CAGR
              </th>
              <th scope="col" className={`text-right px-3 py-1.5 font-semibold ${cagr5yClass}`}>
                5Y CAGR
              </th>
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
                    {entry.endValueCr !== null
                      ? `${formatCrore(entry.endValueCr)}${entry.endYearLabel ? ` (${entry.endYearLabel})` : ''}`
                      : '—'}
                  </td>
                  <td className={`px-3 py-2 sm:py-1.5 text-right font-semibold ${cagr3yClass}`}>
                    {entry.cagr3yPct !== null ? formatPercent(entry.cagr3yPct, 1, true) : '—'}
                  </td>
                  <td className={`px-3 py-2 sm:py-1.5 text-right font-semibold ${cagr5yClass}`}>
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

      {omittedNotes.length > 0 && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Omitted / N/A: {omittedNotes.slice(0, 6).join(' · ')}
          {omittedNotes.length > 6 ? ` · +${omittedNotes.length - 6} more` : ''}
        </p>
      )}
    </>
  );
}
