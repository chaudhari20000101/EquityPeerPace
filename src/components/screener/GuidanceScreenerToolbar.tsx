import { Check, Download, ExternalLink, Search, X } from 'lucide-react';
import {
  HIGH_HIT_RATE_THRESHOLD,
  type GuidanceScreenerFilter,
  type GuidanceScreenerSort,
  type GuidanceScreenerSummary,
} from '../../utils/guidanceScreener.ts';

const FILTER_OPTIONS: Array<{ key: GuidanceScreenerFilter; label: string }> = [
  { key: 'all', label: 'All guided' },
  { key: 'raised', label: 'Guidance raised' },
  { key: 'high_hit', label: `High hit rate (≥${HIGH_HIT_RATE_THRESHOLD}%)` },
  { key: 'raised_and_high', label: 'Raised + High hit' },
  { key: 'conservative', label: 'Conservative' },
  { key: 'lowered', label: 'Guidance lowered' },
];

const SORT_OPTIONS: Array<{ key: GuidanceScreenerSort; label: string }> = [
  { key: 'raised_first', label: 'Raised first' },
  { key: 'hit_rate', label: 'Highest hit rate' },
  { key: 'evaluated', label: 'Most evaluated' },
  { key: 'mcap', label: 'Market cap' },
  { key: 'updated', label: 'Recently updated' },
  { key: 'ticker', label: 'Ticker (A → Z)' },
];

interface GuidanceScreenerToolbarProps {
  summary: GuidanceScreenerSummary;
  visibleCount: number;
  csvExported: boolean;
  search: string;
  filter: GuidanceScreenerFilter;
  sort: GuidanceScreenerSort;
  onSearchChange: (value: string) => void;
  onFilterChange: (value: GuidanceScreenerFilter) => void;
  onSortChange: (value: GuidanceScreenerSort) => void;
  onOpenFilteredStudy: () => void;
  onExportCsv: () => void;
}

export function GuidanceScreenerToolbar({
  summary,
  visibleCount,
  csvExported,
  search,
  filter,
  sort,
  onSearchChange,
  onFilterChange,
  onSortChange,
  onOpenFilteredStudy,
  onExportCsv,
}: GuidanceScreenerToolbarProps) {
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Guided Stocks
          </div>
          <div
            data-testid="screener-kpi-total"
            className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
          >
            {summary.totalGuided}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Guidance Raised
          </div>
          <div
            data-testid="screener-kpi-raised"
            className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
          >
            {summary.raisedCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            High Hit Rate (≥{HIGH_HIT_RATE_THRESHOLD}%)
          </div>
          <div
            data-testid="screener-kpi-high-hit"
            className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400 mt-0.5"
          >
            {summary.highHitCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Raised + High Hit
          </div>
          <div
            data-testid="screener-kpi-combo"
            className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
          >
            {summary.raisedAndHighCount}
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
          <div className="relative sm:w-64 shrink-0">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              data-testid="screener-search"
              placeholder="Search ticker, company, style..."
              className="w-full h-9 sm:h-8 pl-8 pr-8 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 absolute right-0 sm:right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onFilterChange(opt.key)}
                  aria-pressed={active}
                  data-testid={`screener-filter-${opt.key}`}
                  className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenFilteredStudy}
            disabled={visibleCount === 0}
            data-testid="guidance-screener-open-visible-btn"
            title="Compare up to 16 filtered stocks side-by-side in Peer Study"
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-semibold text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 rounded cursor-pointer whitespace-nowrap disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Study ({Math.min(visibleCount, 16)})</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={visibleCount === 0}
            data-testid="guidance-screener-export-csv-btn"
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded cursor-pointer whitespace-nowrap disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {csvExported ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Exported</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>CSV</span>
              </>
            )}
          </button>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            <span>Sort:</span>
            <select
              value={sort}
              onChange={(e) => onSortChange(e.target.value as GuidanceScreenerSort)}
              data-testid="screener-sort"
              className="h-9 sm:h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </>
  );
}
