import { ExternalLink, Filter, RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import type {
  ScreenerIndustryDetailResponse,
  ScreenerMarketCompany,
} from '../../types/financial.ts';
import type {
  MarketCompanySort,
  MarketNumericColumnKey,
} from '../../utils/screenerMarketFilter.ts';
import type { MinMarketCapFilter } from './marketExplorerUtils.ts';

interface MarketFilterToolbarProps {
  industryDetail: ScreenerIndustryDetailResponse;
  filteredCompanies: ScreenerMarketCompany[];
  companySearch: string;
  minMcap: MinMarketCapFilter;
  nseOnly: boolean;
  companySort: MarketCompanySort | null;
  showColumnFilters: boolean;
  activeRangeChips: { key: MarketNumericColumnKey; label: string }[];
  hasAnyActiveFilter: boolean;
  onCompanySearchChange: (value: string) => void;
  onMinMcapChange: (value: MinMarketCapFilter) => void;
  onNseOnlyChange: (value: boolean) => void;
  onToggleShowColumnFilters: () => void;
  onClearColumnRange: (column: MarketNumericColumnKey) => void;
  onResetAllFilters: () => void;
  onSelectTopVisible: (count: number) => void;
  onLoadIndustry: (path: string, page: number, forceRefresh: boolean) => void;
}

export function MarketFilterToolbar({
  industryDetail,
  filteredCompanies,
  companySearch,
  minMcap,
  nseOnly,
  companySort,
  showColumnFilters,
  activeRangeChips,
  hasAnyActiveFilter,
  onCompanySearchChange,
  onMinMcapChange,
  onNseOnlyChange,
  onToggleShowColumnFilters,
  onClearColumnRange,
  onResetAllFilters,
  onSelectTopVisible,
  onLoadIndustry,
}: MarketFilterToolbarProps) {
  return (
    <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            {industryDetail.industryName}
          </h3>
          <span
            className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0"
            data-testid="market-shown-count"
            aria-live="polite"
          >
            ({filteredCompanies.length} of {industryDetail.companies.length})
          </span>
          {industryDetail.breadcrumbs.length > 0 && (
            <span className="hidden xl:inline text-[11px] text-slate-400 dark:text-slate-500 truncate">
              · {industryDetail.breadcrumbs.slice(1).map((b) => b.label).join(' › ')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {industryDetail.industryUrl.startsWith('https://www.screener.in/market/') && (
            <a
              href={industryDetail.industryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <span>Screener.in</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() =>
              onLoadIndustry(industryDetail.industryPath, industryDetail.page, true)
            }
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Single-Row Compact Filter & Quick-Select Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search
              className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={companySearch}
              onChange={(e) => onCompanySearchChange(e.target.value)}
              placeholder="Company / ticker..."
              data-testid="market-company-search"
              className="h-9 sm:h-7 w-36 pl-6 pr-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>

          <div
            className="inline-flex items-center rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-[11px]"
            role="group"
            aria-label="Minimum market cap filter"
          >
            {(
              [
                { val: 0, label: 'All' },
                { val: 500, label: '>500Cr' },
                { val: 1000, label: '>1kCr' },
                { val: 5000, label: '>5kCr' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.val}
                type="button"
                aria-pressed={minMcap === opt.val}
                onClick={() => onMinMcapChange(opt.val)}
                className={`min-h-[36px] sm:min-h-0 px-2 sm:px-1.5 py-1 sm:py-0.5 rounded font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  minMcap === opt.val
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer select-none px-1">
            <input
              type="checkbox"
              checked={nseOnly}
              onChange={(e) => onNseOnlyChange(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            <span>NSE only</span>
          </label>

          <button
            type="button"
            onClick={onToggleShowColumnFilters}
            data-testid="toggle-column-filters-btn"
            aria-expanded={showColumnFilters}
            className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 sm:px-2 text-[11px] font-semibold rounded border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              showColumnFilters || activeRangeChips.length > 0
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-300'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Filter className="w-3 h-3" aria-hidden="true" />
            <span>
              Column Filters
              {activeRangeChips.length > 0 ? ` (${activeRangeChips.length})` : ''}
            </span>
          </button>

          {(hasAnyActiveFilter || companySort !== null) && (
            <button
              type="button"
              onClick={onResetAllFilters}
              data-testid="reset-column-filters-btn"
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 sm:px-2 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectTopVisible(5)}
            data-testid="market-select-top-5"
            title="Add the top 5 rows from the current sorted & filtered list"
            className="min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            + Top 5
          </button>
          <button
            type="button"
            onClick={() => onSelectTopVisible(10)}
            data-testid="market-select-top-10"
            title="Add the top 10 rows from the current sorted & filtered list"
            className="min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            + Top 10
          </button>
        </div>
      </div>

      {/* Active Column Filter Chips Summary */}
      {activeRangeChips.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5 pt-0.5"
          data-testid="active-column-filter-chips"
        >
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Active column filters:
          </span>
          {activeRangeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 text-[11px] font-mono bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 rounded"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={() => onClearColumnRange(chip.key)}
                aria-label={`Remove ${chip.label} filter`}
                className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 text-blue-500 hover:text-blue-900 dark:hover:text-blue-100 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
