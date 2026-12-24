import { BookmarkPlus, Database, Filter, Play, RotateCcw, Search, X } from 'lucide-react';

interface CachedStocksToolbarProps {
  totalCount: number;
  filteredCount: number;
  activeFilterCount: number;
  globalSearch: string;
  showColumnFilters: boolean;
  selectedTickers: string[];
  onGlobalSearchChange: (value: string) => void;
  onToggleColumnFilters: () => void;
  onResetAllFilters: () => void;
  onOpenSelected: () => void;
  onSaveSelectedAsList: () => void;
  onClearSelected: () => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900';

export function CachedStocksToolbar({
  totalCount,
  filteredCount,
  activeFilterCount,
  globalSearch,
  showColumnFilters,
  selectedTickers,
  onGlobalSearchChange,
  onToggleColumnFilters,
  onResetAllFilters,
  onOpenSelected,
  onSaveSelectedAsList,
  onClearSelected,
}: CachedStocksToolbarProps) {
  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Database
          className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0"
          aria-hidden="true"
        />
        <div>
          <h2
            id="cached-library-heading"
            className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
          >
            Shared Cached Stocks{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300">
              ({activeFilterCount > 0 ? `${filteredCount} / ${totalCount}` : totalCount})
            </span>
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Already stored in the shared database. Sort, filter any column, or pick stocks across
            pages to open instantly with zero upstream fetches.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search stock, industry, group..."
            aria-label="Search cached stocks across all columns"
            data-testid="cached-stocks-global-search"
            className={`min-h-[38px] sm:min-h-0 h-9 sm:h-8 w-60 pl-8 pr-9 sm:pr-7 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 ${FOCUS_RING}`}
          />
          {globalSearch && (
            <button
              type="button"
              onClick={() => onGlobalSearchChange('')}
              aria-label="Clear cached stocks search"
              className={`absolute right-0.5 sm:right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer ${FOCUS_RING}`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleColumnFilters}
          data-testid="cached-stocks-toggle-filters-btn"
          aria-expanded={showColumnFilters}
          className={`inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${FOCUS_RING} ${
            showColumnFilters || activeFilterCount > 0
              ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200'
              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
        >
          <Filter className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 text-[10px] font-mono font-bold rounded-sm bg-blue-700 text-white">
              {activeFilterCount}
            </span>
          )}
        </button>

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onResetAllFilters}
            data-testid="cached-stocks-reset-filters-btn"
            className={`inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer ${FOCUS_RING}`}
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}

        {selectedTickers.length > 0 && (
          <>
            <button
              type="button"
              onClick={onOpenSelected}
              data-testid="open-selected-cached-btn"
              className={`inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer ${FOCUS_RING}`}
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Instant ({selectedTickers.length})</span>
            </button>
            <button
              type="button"
              onClick={onSaveSelectedAsList}
              data-testid="save-selected-cached-btn"
              className={`inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer ${FOCUS_RING}`}
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save as List</span>
            </button>
            <button
              type="button"
              onClick={onClearSelected}
              data-testid="clear-selected-cached-btn"
              className={`inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md cursor-pointer ${FOCUS_RING}`}
              title="Clear all picked stocks"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
