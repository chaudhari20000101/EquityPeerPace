import { memo } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import {
  HIGH_ROCE_THRESHOLD,
  LARGE_CAP_THRESHOLD_CR,
  LOW_PE_THRESHOLD,
  type FundamentalScreenerFilter,
  type FundamentalScreenerSort,
} from '../../utils/fundamentalScreener.ts';

const FILTER_OPTIONS: Array<{ key: FundamentalScreenerFilter; label: string }> = [
  { key: 'all', label: 'All stocks' },
  { key: 'has_guidance', label: 'Has guidance' },
  { key: 'high_roce', label: `RoCE ≥${HIGH_ROCE_THRESHOLD}%` },
  { key: 'low_pe', label: `P/E ≤${LOW_PE_THRESHOLD}x` },
  { key: 'large_cap', label: `MCap ≥₹${(LARGE_CAP_THRESHOLD_CR / 1000).toFixed(0)}k Cr` },
  { key: 'in_notes', label: 'In Notes' },
];

const SORT_OPTIONS: Array<{ key: FundamentalScreenerSort; label: string }> = [
  { key: 'mcap', label: 'Market cap' },
  { key: 'roce', label: 'Highest RoCE' },
  { key: 'roe', label: 'Highest ROE' },
  { key: 'pe_asc', label: 'Lowest P/E' },
  { key: 'day_change', label: 'Top day move' },
  { key: 'ticker', label: 'Ticker (A → Z)' },
];

interface FundamentalScreenerToolbarProps {
  summary: {
    totalStocks: number;
    highRoceCount: number;
    lowPeCount: number;
    withGuidanceCount: number;
  };
  search: string;
  filter: FundamentalScreenerFilter;
  sort: FundamentalScreenerSort;
  industry: string;
  industryOptions: Array<{ industry: string; count: number }>;
  showCustomFilters: boolean;
  activeCustomCount: number;
  hasAnyFilter: boolean;
  minRoceInput: string;
  minRoeInput: string;
  maxPeInput: string;
  minMcapInput: string;
  onSearchChange: (val: string) => void;
  onFilterChange: (next: FundamentalScreenerFilter) => void;
  onSortChange: (next: FundamentalScreenerSort) => void;
  onIndustryChange: (val: string) => void;
  onToggleCustomFilters: () => void;
  onMinRoceChange: (val: string) => void;
  onMinRoeChange: (val: string) => void;
  onMaxPeChange: (val: string) => void;
  onMinMcapChange: (val: string) => void;
  onResetAllFilters: () => void;
}

export const FundamentalScreenerToolbar = memo(function FundamentalScreenerToolbar({
  summary,
  search,
  filter,
  sort,
  industry,
  industryOptions,
  showCustomFilters,
  activeCustomCount,
  hasAnyFilter,
  minRoceInput,
  minRoeInput,
  maxPeInput,
  minMcapInput,
  onSearchChange,
  onFilterChange,
  onSortChange,
  onIndustryChange,
  onToggleCustomFilters,
  onMinRoceChange,
  onMinRoeChange,
  onMaxPeChange,
  onMinMcapChange,
  onResetAllFilters,
}: FundamentalScreenerToolbarProps) {
  return (
    <>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Cached Universe
          </div>
          <div
            data-testid="fund-screener-kpi-total"
            className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
          >
            {summary.totalStocks.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            RoCE ≥{HIGH_ROCE_THRESHOLD}%
          </div>
          <div
            data-testid="fund-screener-kpi-roce"
            className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
          >
            {summary.highRoceCount.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            P/E ≤{LOW_PE_THRESHOLD}x
          </div>
          <div
            data-testid="fund-screener-kpi-pe"
            className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400 mt-0.5"
          >
            {summary.lowPeCount.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            With Guidance
          </div>
          <div
            data-testid="fund-screener-kpi-guided"
            className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
          >
            {summary.withGuidanceCount.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Filters & Sort */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
            <div className="relative sm:w-60 shrink-0">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                data-testid="fund-screener-search"
                aria-label="Search ticker, company, or industry"
                placeholder="Search ticker, company, industry..."
                className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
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
                    data-testid={`fund-screener-filter-${opt.key}`}
                    className={`h-7 px-2.5 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors ${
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
            <select
              value={industry}
              onChange={(e) => onIndustryChange(e.target.value)}
              aria-label="Filter by sector or industry"
              data-testid="fund-screener-industry"
              className="h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 max-w-[190px]"
            >
              <option value="">All sectors ({industryOptions.length})</option>
              {industryOptions.map((opt) => (
                <option key={opt.industry} value={opt.industry}>
                  {opt.industry} ({opt.count})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onToggleCustomFilters}
              aria-expanded={showCustomFilters}
              data-testid="fund-screener-custom-toggle"
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors ${
                showCustomFilters || activeCustomCount > 0
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ranges</span>
              {activeCustomCount > 0 && (
                <span className="font-mono tabular-nums text-[10px] px-1 py-0.25 rounded bg-blue-700 text-white">
                  {activeCustomCount}
                </span>
              )}
            </button>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              <span>Sort:</span>
              <select
                value={sort}
                onChange={(e) => onSortChange(e.target.value as FundamentalScreenerSort)}
                data-testid="fund-screener-sort"
                className="h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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

        {showCustomFilters && (
          <div
            data-testid="fund-screener-custom-panel"
            className="pt-2.5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 items-end"
          >
            <label className="space-y-1">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Min RoCE (%)
              </span>
              <input
                type="number"
                step="0.5"
                value={minRoceInput}
                onChange={(e) => onMinRoceChange(e.target.value)}
                placeholder="e.g. 20"
                data-testid="fund-screener-min-roce"
                className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Min ROE (%)
              </span>
              <input
                type="number"
                step="0.5"
                value={minRoeInput}
                onChange={(e) => onMinRoeChange(e.target.value)}
                placeholder="e.g. 15"
                data-testid="fund-screener-min-roe"
                className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Max P/E (x)
              </span>
              <input
                type="number"
                step="1"
                min="0"
                value={maxPeInput}
                onChange={(e) => onMaxPeChange(e.target.value)}
                placeholder="e.g. 30"
                data-testid="fund-screener-max-pe"
                className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Min MCap (₹ Cr)
              </span>
              <input
                type="number"
                step="100"
                min="0"
                value={minMcapInput}
                onChange={(e) => onMinMcapChange(e.target.value)}
                placeholder="e.g. 5000"
                data-testid="fund-screener-min-mcap"
                className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>
            <div className="col-span-2 sm:col-span-4 lg:col-span-1 flex lg:justify-end">
              <button
                type="button"
                disabled={!hasAnyFilter}
                onClick={onResetAllFilters}
                data-testid="fund-screener-clear-filters"
                className="inline-flex items-center justify-center gap-1 h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear filters</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
});
