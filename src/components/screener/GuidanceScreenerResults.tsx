import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  StickyNote,
} from 'lucide-react';
import { formatCrores, formatCurrencyInr } from '../../utils/formatters.ts';
import { hasThesisContent, type ThesisNotesMap } from '../../utils/researchThesis.ts';
import {
  isGuidanceRaised,
  isHighHitRate,
  type GuidanceScreenerRow,
} from '../../utils/guidanceScreener.ts';

function renderTrendBadge(row: GuidanceScreenerRow) {
  if (isGuidanceRaised(row)) {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
        Raised
      </span>
    );
  }
  if (row.netRevisionTrend === 'lowered' || row.latestSalesDirection === 'lowered') {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 whitespace-nowrap">
        <ArrowDownRight className="w-3 h-3" aria-hidden="true" />
        Lowered
      </span>
    );
  }
  if (row.netRevisionTrend === 'steady') {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 whitespace-nowrap">
        <ArrowRight className="w-3 h-3" aria-hidden="true" />
        Steady
      </span>
    );
  }
  return <span className="text-[11px] text-slate-400">—</span>;
}

function formatSalesGuide(row: GuidanceScreenerRow): string {
  if (row.latestSalesGrowthLow === null && row.latestSalesGrowthHigh === null) return '—';
  const lo = row.latestSalesGrowthLow;
  const hi = row.latestSalesGrowthHigh;
  if (lo !== null && hi !== null && lo !== hi) return `${lo}–${hi}%`;
  return `${(lo ?? hi)!}%`;
}

interface GuidanceScreenerResultsProps {
  rows: GuidanceScreenerRow[];
  notes: ThesisNotesMap;
  onOpenTickerInStudy: (ticker: string) => void;
  onAddTickerToNotes: (ticker: string) => void;
}

export function GuidanceScreenerResults({
  rows,
  notes,
  onOpenTickerInStudy,
  onAddTickerToNotes,
}: GuidanceScreenerResultsProps) {
  return (
    <>
      {/* Mobile Cards */}
      <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((row) => {
          const hasNote = Boolean(notes[row.ticker] && hasThesisContent(notes[row.ticker]));
          return (
            <div key={row.ticker} className="p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                      {row.ticker}
                    </span>
                    {renderTrendBadge(row)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {row.companyName}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div
                    className={`text-sm font-bold ${
                      isHighHitRate(row)
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {row.hitRatePct !== null ? `${row.hitRatePct}%` : '—'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {row.evaluatedCount > 0
                      ? `${row.beatCount}B / ${row.inRangeCount}I / ${row.missedCount}M`
                      : 'Unrated'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                <span>CMP {formatCurrencyInr(row.cmp, 0)}</span>
                <span>Sales Guide {formatSalesGuide(row)}</span>
                <span className="font-sans">{row.managementStyle}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenTickerInStudy(row.ticker)}
                  className="flex-1 inline-flex items-center justify-center gap-1 h-9 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Study</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddTickerToNotes(row.ticker)}
                  className="flex-1 inline-flex items-center justify-center gap-1 h-9 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                >
                  <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{hasNote ? 'Edit Note' : 'Add to Notes'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto screener-scroll">
        <table className="w-full text-xs border-collapse">
          <caption className="sr-only">
            Guidance screener results sorted and filtered by trend, hit rate, and market cap
          </caption>
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <th scope="col" className="py-2.5 pl-4 pr-2 text-left font-semibold whitespace-nowrap">
                Stock
              </th>
              <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                Guidance Trend
              </th>
              <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                Hit Rate
              </th>
              <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                Style
              </th>
              <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                Sales Guide
              </th>
              <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                CMP
              </th>
              <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                MCap
              </th>
              <th scope="col" className="py-2.5 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => {
              const hasNote = Boolean(notes[row.ticker] && hasThesisContent(notes[row.ticker]));
              return (
                <tr
                  key={row.ticker}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 pl-4 pr-2">
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {row.ticker}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                      {row.companyName}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 whitespace-nowrap">{renderTrendBadge(row)}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                    <div
                      className={`font-bold ${
                        isHighHitRate(row)
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {row.hitRatePct !== null ? `${row.hitRatePct}%` : '—'}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {row.evaluatedCount > 0
                        ? `${row.beatCount}B/${row.inRangeCount}I/${row.missedCount}M`
                        : 'Unrated'}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {row.managementStyle}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {formatSalesGuide(row)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {formatCurrencyInr(row.cmp, 0)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {formatCrores(row.marketCapCr, 0)}
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`screener-open-study-${row.ticker}`}
                        onClick={() => onOpenTickerInStudy(row.ticker)}
                        className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                      >
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        <span>Open Study</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`screener-add-note-${row.ticker}`}
                        onClick={() => onAddTickerToNotes(row.ticker)}
                        className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                      >
                        <StickyNote className="w-3 h-3" aria-hidden="true" />
                        <span>{hasNote ? 'Edit Note' : 'Add to Notes'}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
