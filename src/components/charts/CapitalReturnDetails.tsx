import type { PeerCapitalReturnSummary } from '../../utils/capitalReturnTrend.ts';

interface TooltipPayloadItem {
  name?: string;
  value?: number | null;
  color?: string;
}

interface CapitalReturnTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
}

export function CapitalReturnTooltip({
  active,
  label,
  payload,
}: CapitalReturnTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg px-3 py-2 text-[11px] min-w-[160px]">
      <div className="font-bold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-1 mb-1">
        {label}
      </div>
      <div className="space-y-0.5">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.name ?? 'item'}-${idx}`}
            className="flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#64748B' }}
              />
              {entry.name}
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {typeof entry.value === 'number' && Number.isFinite(entry.value)
                ? `${entry.value.toFixed(1)}%`
                : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val.toFixed(1)}%`;
}

function formatDeltaPp(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)} pp`;
}

function deltaToneClass(val: number | null): string {
  if (val === null || val === 0) return 'text-slate-500 dark:text-slate-400';
  return val > 0
    ? 'text-emerald-700 dark:text-emerald-400'
    : 'text-rose-700 dark:text-rose-400';
}

interface CapitalReturnSummaryTableProps {
  summaries: PeerCapitalReturnSummary[];
  focalTicker: string | null;
  onSelectFocalTicker?: (ticker: string) => void;
}

export function CapitalReturnSummaryTable({
  summaries,
  focalTicker,
  onSelectFocalTicker,
}: CapitalReturnSummaryTableProps) {
  return (
    <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800">
      <table className="w-full text-[11px] border-collapse">
        <caption className="sr-only">
          Summary of latest ROCE and ROE percentages, 1-year changes, 3-year and 5-year averages, and ROCE minus ROE spread across active peers
        </caption>
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
            <th scope="col" className="text-left px-3 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              Peer
            </th>
            <th scope="col" className="text-left px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              Period
            </th>
            <th scope="col" className="text-right px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROCE %
            </th>
            <th scope="col" className="text-right px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROCE 1Y
            </th>
            <th scope="col" className="text-right px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROCE 3Y Avg
            </th>
            <th scope="col" className="text-right px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROCE 5Y Avg
            </th>
            <th scope="col" className="text-right px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROE %
            </th>
            <th scope="col" className="text-right px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROE 1Y
            </th>
            <th scope="col" className="text-right px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROE 3Y Avg
            </th>
            <th scope="col" className="text-right px-2.5 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROE 5Y Avg
            </th>
            <th scope="col" className="text-right px-3 py-2 sm:py-1.5 font-semibold whitespace-nowrap">
              ROCE−ROE
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {summaries.map((s) => {
            const isFocal = s.ticker === focalTicker;
            return (
              <tr
                key={s.ticker}
                className={
                  isFocal
                    ? 'bg-blue-50/60 dark:bg-blue-950/30'
                    : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                }
              >
                <td className="px-3 py-2 sm:py-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    aria-pressed={isFocal}
                    onClick={() => onSelectFocalTicker?.(s.ticker)}
                    className={`inline-flex items-center min-h-[36px] sm:min-h-0 font-mono font-semibold text-left rounded px-1.5 sm:px-1 -mx-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isFocal
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-300'
                    }`}
                  >
                    {s.ticker}
                  </button>
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {s.latestPeriodLabel ?? '—'}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatPct(s.latestRoce)}
                </td>
                <td className={`px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums ${deltaToneClass(s.roceDelta1yPp)}`}>
                  {formatDeltaPp(s.roceDelta1yPp)}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {formatPct(s.roceAvg3y)}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {formatPct(s.roceAvg5y)}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatPct(s.latestRoe)}
                </td>
                <td className={`px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums ${deltaToneClass(s.roeDelta1yPp)}`}>
                  {formatDeltaPp(s.roeDelta1yPp)}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {formatPct(s.roeAvg3y)}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {formatPct(s.roeAvg5y)}
                </td>
                <td className={`px-3 py-2 sm:py-1.5 text-right font-mono tabular-nums ${deltaToneClass(s.spreadPp)}`}>
                  {formatDeltaPp(s.spreadPp)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
