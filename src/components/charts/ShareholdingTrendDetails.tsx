import type {
  PeerShareholdingSummary,
  ShareholdingCategory,
  ShareholdingQuarterPoint,
} from '../../utils/shareholdingTrend.ts';
import { getShareholdingCategoryLabel } from '../../utils/shareholdingTrend.ts';
import { formatIndianNumber } from '../../utils/formatters.ts';

function formatHoldingPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val.toFixed(2)}%`;
}

function formatPpDelta(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val >= 0 ? '+' : ''}${val.toFixed(2)}pp`;
}

function deltaToneClass(val: number | null): string {
  if (val === null || Math.abs(val) < 0.01) return 'text-slate-500 dark:text-slate-400';
  return val > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400';
}

export function ShareholdingPeerTooltip({
  active,
  payload,
  label,
  category,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ dataKey?: string | number; value?: number | null; color?: string }>;
  label?: string;
  category: ShareholdingCategory;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const rows = payload.filter((p) => typeof p.value === 'number' && Number.isFinite(p.value));
  if (rows.length === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg px-3 py-2 text-xs">
      <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
        {label} · {getShareholdingCategoryLabel(category)}
      </div>
      <div className="space-y-0.5 font-mono tabular-nums">
        {rows.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              {String(entry.dataKey)}
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatHoldingPct(entry.value ?? null)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ShareholdingCompositionTooltip({
  active,
  payload,
  ticker,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: ShareholdingQuarterPoint }>;
  ticker: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const items: Array<[string, number | null, string]> = [
    ['Promoters', pt.promoters, '#1d4ed8'],
    ['FIIs', pt.fii, '#0f766e'],
    ['DIIs', pt.dii, '#7c3aed'],
    ['Govt', pt.govt, '#b45309'],
    ['Public', pt.public, '#64748b'],
    ['Others', pt.others, '#94a3b8'],
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg px-3 py-2 text-xs">
      <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
        {ticker} · {pt.periodLabel}
      </div>
      <div className="space-y-0.5 font-mono tabular-nums">
        {items.map(([name, val, color]) =>
          val !== null ? (
            <div key={name} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                {name}
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {formatHoldingPct(val)}
              </span>
            </div>
          ) : null,
        )}
        {pt.shareholders !== null && (
          <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>Shareholders</span>
            <span>{formatIndianNumber(pt.shareholders, 0)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ShareholdingSummaryTable({
  summaries,
  focalTicker,
  onSelectFocalTicker,
}: {
  summaries: PeerShareholdingSummary[];
  focalTicker: string | null;
  onSelectFocalTicker?: (ticker: string) => void;
}) {
  return (
    <div className="overflow-x-auto screener-scroll border-t border-slate-200 dark:border-slate-800">
      <table className="w-full text-xs border-collapse">
        <caption className="sr-only">
          Latest promoter, FII, DII, and institutional shareholding summary with QoQ and YoY changes
        </caption>
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
            <th scope="col" className="text-left px-3 py-2 sticky left-0 bg-slate-50 dark:bg-slate-800/60">
              Company
            </th>
            <th scope="col" className="text-right px-2.5 py-2 whitespace-nowrap">
              Quarter
            </th>
            <th scope="col" className="text-right px-2.5 py-2 whitespace-nowrap">
              Promoters
            </th>
            <th scope="col" className="text-right px-2.5 py-2 whitespace-nowrap">
              YoY Δ
            </th>
            <th scope="col" className="text-right px-2.5 py-2 whitespace-nowrap">
              FIIs
            </th>
            <th scope="col" className="text-right px-2.5 py-2 whitespace-nowrap">
              YoY Δ
            </th>
            <th scope="col" className="text-right px-2.5 py-2 whitespace-nowrap">
              DIIs
            </th>
            <th scope="col" className="text-right px-2.5 py-2 whitespace-nowrap">
              YoY Δ
            </th>
            <th scope="col" className="text-right px-2.5 py-2 whitespace-nowrap">
              FII+DII
            </th>
            <th scope="col" className="text-right px-3 py-2 whitespace-nowrap">
              Shareholders
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {summaries.map((s) => {
            const isFocal = s.ticker === focalTicker;
            return (
              <tr
                key={s.ticker}
                className={
                  isFocal
                    ? 'bg-blue-50/60 dark:bg-blue-950/30'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                }
              >
                <td className="px-3 py-2 sm:py-1.5 sticky left-0 bg-inherit">
                  <button
                    type="button"
                    aria-pressed={isFocal}
                    onClick={() => onSelectFocalTicker?.(s.ticker)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 font-mono font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded px-1 -mx-1"
                  >
                    <span>{s.ticker}</span>
                  </button>
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {s.latestPeriodLabel ?? '—'}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatHoldingPct(s.latestPromoters)}
                </td>
                <td className={`px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-medium ${deltaToneClass(s.promotersDelta4qPp)}`}>
                  {formatPpDelta(s.promotersDelta4qPp)}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {formatHoldingPct(s.latestFii)}
                </td>
                <td className={`px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-medium ${deltaToneClass(s.fiiDelta4qPp)}`}>
                  {formatPpDelta(s.fiiDelta4qPp)}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {formatHoldingPct(s.latestDii)}
                </td>
                <td className={`px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-medium ${deltaToneClass(s.diiDelta4qPp)}`}>
                  {formatPpDelta(s.diiDelta4qPp)}
                </td>
                <td className="px-2.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatHoldingPct(s.latestInstitutional)}
                </td>
                <td className="px-3 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {s.latestShareholders !== null ? formatIndianNumber(s.latestShareholders, 0) : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
