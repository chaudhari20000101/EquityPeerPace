import { memo } from 'react';
import { Check, Download, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  HIGH_ROCE_THRESHOLD,
  LARGE_CAP_THRESHOLD_CR,
  LOW_PE_THRESHOLD,
  type FundamentalScreenerFilter,
  type FundamentalScreenerSort,
} from '../../utils/fundamentalScreener.ts';
import {
  FundamentalScreenerCustomRanges,
  FundamentalScreenerKpiStrip,
} from './ScreenerKpiAndRanges.tsx';
import { ScreenerStrategyPresetsBar } from './ScreenerStrategyPresetsBar.tsx';
import type { ScreenerStrategyPreset } from '../../utils/fundamentalScreenerPresets.ts';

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
  { key: 'opm', label: 'Highest OPM' },
  { key: 'sales_cagr_3y', label: '3Y Sales CAGR' },
  { key: 'pat_cagr_3y', label: '3Y PAT CAGR' },
  { key: 'pe_asc', label: 'Lowest P/E' },
  { key: 'ev_ebitda_asc', label: 'Lowest EV/EBITDA' },
  { key: 'div_yield', label: 'Highest Div Yield' },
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
  minOpmInput: string;
  maxEvEbitdaInput: string;
  minDivYieldInput: string;
  minSalesCagrInput: string;
  filteredCount: number;
  csvExported: boolean;
  activePresetId: ScreenerStrategyPreset['id'] | null;
  onApplyPreset: (preset: ScreenerStrategyPreset) => void;
  onSearchChange: (val: string) => void;
  onFilterChange: (next: FundamentalScreenerFilter) => void;
  onSortChange: (next: FundamentalScreenerSort) => void;
  onIndustryChange: (val: string) => void;
  onToggleCustomFilters: () => void;
  onMinRoceChange: (val: string) => void;
  onMinRoeChange: (val: string) => void;
  onMaxPeChange: (val: string) => void;
  onMinMcapChange: (val: string) => void;
  onMinOpmChange: (val: string) => void;
  onMaxEvEbitdaChange: (val: string) => void;
  onMinDivYieldChange: (val: string) => void;
  onMinSalesCagrChange: (val: string) => void;
  onResetAllFilters: () => void;
  onExportCsv: () => void;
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
  minOpmInput,
  maxEvEbitdaInput,
  minDivYieldInput,
  minSalesCagrInput,
  filteredCount,
  csvExported,
  activePresetId,
  onApplyPreset,
  onSearchChange,
  onFilterChange,
  onSortChange,
  onIndustryChange,
  onToggleCustomFilters,
  onMinRoceChange,
  onMinRoeChange,
  onMaxPeChange,
  onMinMcapChange,
  onMinOpmChange,
  onMaxEvEbitdaChange,
  onMinDivYieldChange,
  onMinSalesCagrChange,
  onResetAllFilters,
  onExportCsv,
}: FundamentalScreenerToolbarProps) {
  return (
    <>
      <FundamentalScreenerKpiStrip summary={summary} />

      {/* Filters & Sort */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2.5">
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
            <div className="relative sm:w-72 shrink-0">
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
                placeholder="Ticker, company, industry..."
                className="w-full h-9 sm:h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 absolute right-0 sm:right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0 flex-wrap">
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onFilterChange(opt.key)}
                    aria-pressed={active}
                    data-testid={`fund-screener-filter-${opt.key}`}
                    className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={industry}
                onChange={(e) => onIndustryChange(e.target.value)}
                aria-label="Filter by sector or industry"
                data-testid="fund-screener-industry"
                className="min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 max-w-[220px]"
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
                className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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

              <button
                type="button"
                onClick={onExportCsv}
                disabled={filteredCount === 0}
                data-testid="fundamental-screener-export-csv-btn"
                title={`Export ${filteredCount} filtered stocks to CSV`}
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
                    <span>CSV ({filteredCount})</span>
                  </>
                )}
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              <span>Sort:</span>
              <select
                value={sort}
                onChange={(e) => onSortChange(e.target.value as FundamentalScreenerSort)}
                data-testid="fund-screener-sort"
                className="min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <ScreenerStrategyPresetsBar
            activePresetId={activePresetId}
            onApplyPreset={onApplyPreset}
          />
        </div>

        {showCustomFilters && (
          <FundamentalScreenerCustomRanges
            hasAnyFilter={hasAnyFilter}
            minRoceInput={minRoceInput}
            minRoeInput={minRoeInput}
            maxPeInput={maxPeInput}
            minMcapInput={minMcapInput}
            minOpmInput={minOpmInput}
            maxEvEbitdaInput={maxEvEbitdaInput}
            minDivYieldInput={minDivYieldInput}
            minSalesCagrInput={minSalesCagrInput}
            onMinRoceChange={onMinRoceChange}
            onMinRoeChange={onMinRoeChange}
            onMaxPeChange={onMaxPeChange}
            onMinMcapChange={onMinMcapChange}
            onMinOpmChange={onMinOpmChange}
            onMaxEvEbitdaChange={onMaxEvEbitdaChange}
            onMinDivYieldChange={onMinDivYieldChange}
            onMinSalesCagrChange={onMinSalesCagrChange}
            onResetAllFilters={onResetAllFilters}
          />
        )}
      </div>
    </>
  );
});
