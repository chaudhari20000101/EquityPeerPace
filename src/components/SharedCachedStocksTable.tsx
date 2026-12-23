import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookmarkPlus,
  Database,
  Filter,
  Play,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  ManagementGuidance,
  SavedPeerList,
} from '../types/financial.ts';
import {
  DEFAULT_CACHED_STOCK_FILTERS,
  DEFAULT_CACHED_STOCK_SORT,
  type CachedStockColumnFilters,
  type CachedStockSortColumn,
  type CachedStockSortState,
  buildCachedStockRows,
  getNextCachedStockSort,
  queryCachedStocks,
} from '../utils/cachedStocksTable.ts';
import { CachedStocksHeaderRow } from './cachedStocks/CachedStocksHeaderRow.tsx';
import { CachedStocksPagination } from './cachedStocks/CachedStocksPagination.tsx';
import { CachedStocksTableRow } from './cachedStocks/CachedStocksTableRow.tsx';

interface SharedCachedStocksTableProps {
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists: SavedPeerList[];
  publicPeerLists: SavedPeerList[];
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onSaveAsList: (tickers: string[], suggestedName: string) => void;
}

export function SharedCachedStocksTable({
  cachedPeersByTicker,
  guidanceByTicker,
  savedPeerLists,
  publicPeerLists,
  onOpenStudyList,
  onSaveAsList,
}: SharedCachedStocksTableProps) {
  const [filters, setFilters] = useState<CachedStockColumnFilters>(DEFAULT_CACHED_STOCK_FILTERS);
  const [sort, setSort] = useState<CachedStockSortState>(DEFAULT_CACHED_STOCK_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [pageJumpInput, setPageJumpInput] = useState('1');
  const [showColumnFilters, setShowColumnFilters] = useState(true);
  const [selectedTickers, setSelectedTickers] = useState<string[]>([]);

  const allRows = useMemo(
    () =>
      buildCachedStockRows(
        cachedPeersByTicker,
        guidanceByTicker,
        savedPeerLists,
        publicPeerLists,
      ),
    [cachedPeersByTicker, guidanceByTicker, savedPeerLists, publicPeerLists],
  );

  useEffect(() => {
    setSelectedTickers((prev) => {
      const next = prev.filter((ticker) => Boolean(cachedPeersByTicker[ticker]));
      return next.length === prev.length ? prev : next;
    });
  }, [cachedPeersByTicker]);

  const selectedSet = useMemo(() => new Set(selectedTickers), [selectedTickers]);

  const query = useMemo(
    () =>
      queryCachedStocks(allRows, {
        filters,
        sort,
        selectedTickers: selectedSet,
        page,
        pageSize,
      }),
    [allRows, filters, sort, selectedSet, page, pageSize],
  );

  useEffect(() => {
    setPage(1);
  }, [filters, sort, pageSize]);

  useEffect(() => {
    setPageJumpInput(String(query.page));
  }, [query.page]);

  const updateFilter = useCallback(
    <K extends keyof CachedStockColumnFilters>(key: K, value: CachedStockColumnFilters[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const resetAllFilters = useCallback(() => {
    setFilters(DEFAULT_CACHED_STOCK_FILTERS);
    setPage(1);
  }, []);

  const handleSortClick = useCallback((column: CachedStockSortColumn) => {
    setSort((prev) => getNextCachedStockSort(prev, column));
  }, []);

  const toggleTicker = useCallback((ticker: string) => {
    setSelectedTickers((prev) =>
      prev.includes(ticker) ? prev.filter((t) => t !== ticker) : [...prev, ticker],
    );
  }, []);

  const pageTickers = useMemo(() => query.pageRows.map((row) => row.ticker), [query.pageRows]);
  const allOnPageSelected =
    pageTickers.length > 0 && pageTickers.every((ticker) => selectedSet.has(ticker));
  const someOnPageSelected =
    !allOnPageSelected && pageTickers.some((ticker) => selectedSet.has(ticker));

  const handleToggleSelectPage = useCallback(() => {
    if (allOnPageSelected) {
      const pageSet = new Set(pageTickers);
      setSelectedTickers((prev) => prev.filter((t) => !pageSet.has(t)));
    } else {
      setSelectedTickers((prev) => {
        const next = new Set(prev);
        for (const t of pageTickers) next.add(t);
        return Array.from(next);
      });
    }
  }, [allOnPageSelected, pageTickers]);

  const handlePageJumpSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const parsed = Number.parseInt(pageJumpInput, 10);
      if (Number.isFinite(parsed)) {
        const clamped = Math.min(Math.max(1, parsed), query.totalPages);
        setPage(clamped);
        setPageJumpInput(String(clamped));
      } else {
        setPageJumpInput(String(query.page));
      }
    },
    [pageJumpInput, query.page, query.totalPages],
  );

  if (allRows.length === 0) {
    return null;
  }

  const showingFrom = query.filteredCount === 0 ? 0 : query.startIndex + 1;
  const showingTo = query.endIndex;

  return (
    <section
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
      aria-labelledby="cached-library-heading"
      data-testid="cached-stock-library"
    >
      {/* Top Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <div>
            <h2
              id="cached-library-heading"
              className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
            >
              Shared Cached Stocks{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300">
                (
                {query.activeFilterCount > 0
                  ? `${query.filteredCount} / ${query.totalCount}`
                  : query.totalCount}
                )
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
              value={filters.globalSearch}
              onChange={(e) => updateFilter('globalSearch', e.target.value)}
              placeholder="Search stock, industry, group..."
              aria-label="Search cached stocks across all columns"
              data-testid="cached-stocks-global-search"
              className="h-8 w-60 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
            {filters.globalSearch && (
              <button
                type="button"
                onClick={() => updateFilter('globalSearch', '')}
                aria-label="Clear cached stocks search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowColumnFilters((prev) => !prev)}
            data-testid="cached-stocks-toggle-filters-btn"
            aria-expanded={showColumnFilters}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
              showColumnFilters || query.activeFilterCount > 0
                ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Filters</span>
            {query.activeFilterCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 text-[10px] font-mono font-bold rounded-sm bg-blue-700 text-white">
                {query.activeFilterCount}
              </span>
            )}
          </button>

          {query.activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              data-testid="cached-stocks-reset-filters-btn"
              className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}

          {selectedTickers.length > 0 && (
            <>
              <button
                type="button"
                onClick={() =>
                  onOpenStudyList({
                    tickers: selectedTickers,
                    listId: null,
                    mode: 'cached-only',
                  })
                }
                data-testid="open-selected-cached-btn"
                className="inline-flex items-center gap-1 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open Instant ({selectedTickers.length})</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveAsList(selectedTickers, `Cached Study (${selectedTickers.length})`)
                }
                data-testid="save-selected-cached-btn"
                className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save as List</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedTickers([])}
                data-testid="clear-selected-cached-btn"
                className="inline-flex items-center gap-1 h-8 px-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                title="Clear all picked stocks"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </>
          )}
        </div>
      </div>

      <datalist id="cached-basic-industry-options">
        {query.facets.basicIndustries.map((ind) => (
          <option key={ind} value={ind} />
        ))}
        <option value="Unassigned" />
      </datalist>
      <datalist id="cached-peer-group-options">
        {query.facets.peerGroups.map((grp) => (
          <option key={grp} value={grp} />
        ))}
        <option value="Unassigned" />
      </datalist>

      {/* Main Scrollable Table */}
      <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
        <table className="w-full text-xs border-collapse" data-testid="cached-stocks-table">
          <caption className="sr-only">
            Shared cached stocks table with per-column filters, sorting, and multi-select actions
          </caption>
          <CachedStocksHeaderRow
            sort={sort}
            filters={filters}
            showColumnFilters={showColumnFilters}
            allOnPageSelected={allOnPageSelected}
            someOnPageSelected={someOnPageSelected}
            latestQuarters={query.facets.latestQuarters}
            onToggleSelectPage={handleToggleSelectPage}
            onSortClick={handleSortClick}
            onUpdateFilter={updateFilter}
          />

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {query.pageRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      No cached stocks match your current filters.
                    </p>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="inline-flex items-center gap-1 h-7 px-3 text-xs font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-950 rounded-md cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Reset all filters</span>
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              query.pageRows.map((row) => (
                <CachedStocksTableRow
                  key={row.ticker}
                  row={row}
                  isPicked={selectedSet.has(row.ticker)}
                  onToggleTicker={toggleTicker}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      <CachedStocksPagination
        showingFrom={showingFrom}
        showingTo={showingTo}
        filteredCount={query.filteredCount}
        totalCount={query.totalCount}
        activeFilterCount={query.activeFilterCount}
        selectedCount={selectedTickers.length}
        page={query.page}
        totalPages={query.totalPages}
        pageSize={pageSize}
        pageJumpInput={pageJumpInput}
        onPageSizeChange={setPageSize}
        onPageChange={setPage}
        onPageJumpInputChange={setPageJumpInput}
        onPageJumpSubmit={handlePageJumpSubmit}
      />
    </section>
  );
}
