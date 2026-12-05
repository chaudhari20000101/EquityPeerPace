import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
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
import { formatCurrencyInr } from '../utils/formatters.ts';
import { formatFetchDateShort } from '../utils/localWorkspaceDb.ts';
import {
  DEFAULT_CACHED_STOCK_FILTERS,
  DEFAULT_CACHED_STOCK_SORT,
  type CachedStockColumnFilters,
  type CachedStockFetchedFilter,
  type CachedStockGuidanceFilter,
  type CachedStockSortColumn,
  type CachedStockSortState,
  buildCachedStockRows,
  getNextCachedStockSort,
  queryCachedStocks,
} from '../utils/cachedStocksTable.ts';

const PAGE_SIZE_OPTIONS = [25, 50, 100, 200] as const;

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

  // Drop stale selections if a stock is ever removed from cache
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

  // Reset to page 1 whenever filters, sort, or page size change
  useEffect(() => {
    setPage(1);
  }, [filters, sort, pageSize]);

  // Keep page jump input synced with clamped active page
  useEffect(() => {
    setPageJumpInput(String(query.page));
  }, [query.page]);

  if (allRows.length === 0) {
    return null;
  }

  const updateFilter = <K extends keyof CachedStockColumnFilters>(
    key: K,
    value: CachedStockColumnFilters[K],
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetAllFilters = () => {
    setFilters(DEFAULT_CACHED_STOCK_FILTERS);
    setPage(1);
  };

  const handleSortClick = (column: CachedStockSortColumn) => {
    setSort((prev) => getNextCachedStockSort(prev, column));
  };

  const toggleTicker = (ticker: string) => {
    setSelectedTickers((prev) =>
      prev.includes(ticker) ? prev.filter((t) => t !== ticker) : [...prev, ticker],
    );
  };

  const pageTickers = query.pageRows.map((row) => row.ticker);
  const allOnPageSelected =
    pageTickers.length > 0 && pageTickers.every((ticker) => selectedSet.has(ticker));
  const someOnPageSelected =
    !allOnPageSelected && pageTickers.some((ticker) => selectedSet.has(ticker));

  const handleToggleSelectPage = () => {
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
  };

  const handlePageJumpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(pageJumpInput, 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(Math.max(1, parsed), query.totalPages);
      setPage(clamped);
      setPageJumpInput(String(clamped));
    } else {
      setPageJumpInput(String(query.page));
    }
  };

  const renderSortIcon = (column: CachedStockSortColumn) => {
    if (sort.column !== column) {
      return <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" aria-hidden="true" />;
    }
    return sort.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown
        className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0"
        aria-hidden="true"
      />
    );
  };

  const getAriaSort = (
    column: CachedStockSortColumn,
  ): 'ascending' | 'descending' | 'none' => {
    if (sort.column !== column) return 'none';
    return sort.direction === 'asc' ? 'ascending' : 'descending';
  };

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
          {/* Global search across all text columns */}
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

      {/* Autocomplete datalists for Basic Industry & Peer Group column filters */}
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
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700">
            {/* Row 1: Sortable Column Headers */}
            <tr className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="w-10 px-3 py-2 text-center font-semibold">
                <button
                  type="button"
                  onClick={handleToggleSelectPage}
                  aria-label={
                    allOnPageSelected
                      ? 'Deselect all stocks on current page'
                      : 'Select all stocks on current page'
                  }
                  title={
                    allOnPageSelected
                      ? 'Deselect all stocks on this page'
                      : 'Select all stocks on this page'
                  }
                  data-testid="cached-select-page-btn"
                  className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border cursor-pointer transition-colors ${
                    allOnPageSelected || someOnPageSelected
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                  }`}
                >
                  {allOnPageSelected ? (
                    <Check className="w-3 h-3" aria-hidden="true" />
                  ) : someOnPageSelected ? (
                    <span className="block w-2 h-0.5 bg-white" />
                  ) : null}
                </button>
              </th>

              <th
                className="min-w-[180px] px-3 py-2 text-left font-semibold"
                aria-sort={getAriaSort('stock')}
              >
                <button
                  type="button"
                  onClick={() => handleSortClick('stock')}
                  data-testid="cached-sort-stock"
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  <span>Stock</span>
                  {renderSortIcon('stock')}
                </button>
              </th>

              <th
                className="min-w-[170px] px-3 py-2 text-left font-semibold"
                aria-sort={getAriaSort('basicIndustry')}
              >
                <button
                  type="button"
                  onClick={() => handleSortClick('basicIndustry')}
                  data-testid="cached-sort-basicIndustry"
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  <span>Basic Industry</span>
                  {renderSortIcon('basicIndustry')}
                </button>
              </th>

              <th
                className="min-w-[185px] px-3 py-2 text-left font-semibold"
                aria-sort={getAriaSort('peerGroup')}
              >
                <button
                  type="button"
                  onClick={() => handleSortClick('peerGroup')}
                  data-testid="cached-sort-peerGroup"
                  className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  <span>Peer Group</span>
                  {renderSortIcon('peerGroup')}
                </button>
              </th>

              <th
                className="min-w-[110px] px-3 py-2 text-right font-semibold"
                aria-sort={getAriaSort('cmp')}
              >
                <button
                  type="button"
                  onClick={() => handleSortClick('cmp')}
                  data-testid="cached-sort-cmp"
                  className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  <span>CMP</span>
                  {renderSortIcon('cmp')}
                </button>
              </th>

              <th
                className="min-w-[125px] px-3 py-2 text-right font-semibold"
                aria-sort={getAriaSort('marketCapCr')}
              >
                <button
                  type="button"
                  onClick={() => handleSortClick('marketCapCr')}
                  data-testid="cached-sort-marketCapCr"
                  className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  <span>MCap (Cr)</span>
                  {renderSortIcon('marketCapCr')}
                </button>
              </th>

              <th
                className="min-w-[115px] px-3 py-2 text-right font-semibold"
                aria-sort={getAriaSort('latestQuarter')}
              >
                <button
                  type="button"
                  onClick={() => handleSortClick('latestQuarter')}
                  data-testid="cached-sort-latestQuarter"
                  className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <span>Latest Qtr</span>
                  {renderSortIcon('latestQuarter')}
                </button>
              </th>

              <th
                className="min-w-[105px] px-3 py-2 text-right font-semibold"
                aria-sort={getAriaSort('guidance')}
              >
                <button
                  type="button"
                  onClick={() => handleSortClick('guidance')}
                  data-testid="cached-sort-guidance"
                  className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  <span>Guidance</span>
                  {renderSortIcon('guidance')}
                </button>
              </th>

              <th
                className="min-w-[115px] px-3 py-2 text-right font-semibold"
                aria-sort={getAriaSort('fetchedAt')}
              >
                <button
                  type="button"
                  onClick={() => handleSortClick('fetchedAt')}
                  data-testid="cached-sort-fetchedAt"
                  className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <span>Last Fetched</span>
                  {renderSortIcon('fetchedAt')}
                </button>
              </th>
            </tr>

            {/* Row 2: Per-Column Inline Filters */}
            {showColumnFilters && (
              <tr
                className="bg-slate-100/80 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-700/80"
                data-testid="cached-stocks-filter-row"
              >
                <th className="px-1.5 py-1.5 text-center font-normal">
                  <button
                    type="button"
                    onClick={() =>
                      updateFilter('picked', filters.picked === 'picked' ? 'all' : 'picked')
                    }
                    aria-pressed={filters.picked === 'picked'}
                    aria-label={
                      filters.picked === 'picked'
                        ? 'Showing picked stocks only — click to show all'
                        : 'Filter picked stocks only'
                    }
                    title={
                      filters.picked === 'picked'
                        ? 'Showing picked stocks only (click to show all)'
                        : 'Show picked stocks only'
                    }
                    data-testid="cached-filter-picked"
                    className={`inline-flex items-center justify-center w-6 h-6 rounded border cursor-pointer transition-colors ${
                      filters.picked === 'picked'
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <Check className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>

                <th className="px-2 py-1.5 font-normal">
                  <input
                    type="text"
                    value={filters.stock}
                    onChange={(e) => updateFilter('stock', e.target.value)}
                    placeholder="Ticker / name…"
                    aria-label="Filter Stock column"
                    data-testid="cached-filter-stock"
                    className="h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </th>

                <th className="px-2 py-1.5 font-normal">
                  <input
                    type="text"
                    list="cached-basic-industry-options"
                    value={filters.basicIndustry}
                    onChange={(e) => updateFilter('basicIndustry', e.target.value)}
                    placeholder="Filter industry…"
                    aria-label="Filter Basic Industry column"
                    data-testid="cached-filter-basicIndustry"
                    className="h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </th>

                <th className="px-2 py-1.5 font-normal">
                  <input
                    type="text"
                    list="cached-peer-group-options"
                    value={filters.peerGroup}
                    onChange={(e) => updateFilter('peerGroup', e.target.value)}
                    placeholder="Filter peer group…"
                    aria-label="Filter Peer Group column"
                    data-testid="cached-filter-peerGroup"
                    className="h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </th>

                <th className="px-2 py-1.5 font-normal">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={filters.cmpMin}
                      onChange={(e) => updateFilter('cmpMin', e.target.value)}
                      placeholder="Min"
                      aria-label="Minimum CMP"
                      data-testid="cached-filter-cmp-min"
                      className="h-6 w-14 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={filters.cmpMax}
                      onChange={(e) => updateFilter('cmpMax', e.target.value)}
                      placeholder="Max"
                      aria-label="Maximum CMP"
                      data-testid="cached-filter-cmp-max"
                      className="h-6 w-14 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                </th>

                <th className="px-2 py-1.5 font-normal">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={filters.marketCapMin}
                      onChange={(e) => updateFilter('marketCapMin', e.target.value)}
                      placeholder="Min"
                      aria-label="Minimum Market Cap in Crores"
                      data-testid="cached-filter-mcap-min"
                      className="h-6 w-16 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={filters.marketCapMax}
                      onChange={(e) => updateFilter('marketCapMax', e.target.value)}
                      placeholder="Max"
                      aria-label="Maximum Market Cap in Crores"
                      data-testid="cached-filter-mcap-max"
                      className="h-6 w-16 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                </th>

                <th className="px-2 py-1.5 font-normal">
                  <select
                    value={filters.latestQuarter}
                    onChange={(e) => updateFilter('latestQuarter', e.target.value)}
                    aria-label="Filter Latest Quarter column"
                    data-testid="cached-filter-latestQuarter"
                    className="h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    <option value="">All qtrs</option>
                    {query.facets.latestQuarters.map((qtr) => (
                      <option key={qtr} value={qtr}>
                        {qtr}
                      </option>
                    ))}
                  </select>
                </th>

                <th className="px-2 py-1.5 font-normal">
                  <select
                    value={filters.guidance}
                    onChange={(e) =>
                      updateFilter('guidance', e.target.value as CachedStockGuidanceFilter)
                    }
                    aria-label="Filter Guidance column"
                    data-testid="cached-filter-guidance"
                    className="h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    <option value="all">All</option>
                    <option value="has">Has (&gt;0)</option>
                    <option value="none">None (0)</option>
                    <option value="3plus">3+ entries</option>
                    <option value="5plus">5+ entries</option>
                  </select>
                </th>

                <th className="px-2 py-1.5 font-normal">
                  <select
                    value={filters.fetchedRange}
                    onChange={(e) =>
                      updateFilter('fetchedRange', e.target.value as CachedStockFetchedFilter)
                    }
                    aria-label="Filter Last Fetched column"
                    data-testid="cached-filter-fetchedRange"
                    className="h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  >
                    <option value="all">Any time</option>
                    <option value="24h">Last 24h</option>
                    <option value="7d">Last 7d</option>
                    <option value="30d">Last 30d</option>
                    <option value="older">Older (&gt;30d)</option>
                  </select>
                </th>
              </tr>
            )}
          </thead>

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
              query.pageRows.map((row) => {
                const isPicked = selectedSet.has(row.ticker);
                const primaryIndustry = row.basicIndustries[0] ?? '';
                const extraIndustries = row.basicIndustries.length - 1;
                const primaryGroup = row.peerGroups[0] ?? '';
                const extraGroups = row.peerGroups.length - 1;

                return (
                  <tr
                    key={row.ticker}
                    onClick={() => toggleTicker(row.ticker)}
                    data-testid={`cached-stock-row-${row.ticker}`}
                    className={`cursor-pointer transition-colors ${
                      isPicked
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isPicked}
                        aria-label={`Pick ${row.ticker} (${row.companyName})`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTicker(row.ticker);
                        }}
                        className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border cursor-pointer ${
                          isPicked
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {isPicked && <Check className="w-3 h-3" aria-hidden="true" />}
                      </button>
                    </td>

                    <td className="px-3 py-2 max-w-[240px]">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                          {row.ticker}
                        </span>
                        <span
                          className="text-slate-500 dark:text-slate-400 truncate"
                          title={row.companyName}
                        >
                          {row.companyName}
                        </span>
                      </div>
                    </td>

                    <td className="px-3 py-2 max-w-[210px]">
                      {primaryIndustry ? (
                        <div className="flex items-center gap-1 min-w-0" title={row.basicIndustry}>
                          <span className="text-slate-700 dark:text-slate-300 truncate">
                            {primaryIndustry}
                          </span>
                          {extraIndustries > 0 && (
                            <span className="shrink-0 px-1 py-0.5 text-[10px] font-mono rounded-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              +{extraIndustries}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>

                    <td className="px-3 py-2 max-w-[230px]">
                      {primaryGroup ? (
                        <div className="flex items-center gap-1 min-w-0" title={row.peerGroup}>
                          <span className="text-slate-800 dark:text-slate-200 truncate">
                            {primaryGroup}
                          </span>
                          {extraGroups > 0 && (
                            <span className="shrink-0 px-1 py-0.5 text-[10px] font-mono rounded-xs bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                              +{extraGroups}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>

                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {row.cmp != null ? formatCurrencyInr(row.cmp, 0) : '—'}
                    </td>

                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.marketCapCr != null
                        ? row.marketCapCr.toLocaleString('en-IN', {
                            maximumFractionDigits: 0,
                          })
                        : '—'}
                    </td>

                    <td className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {row.latestQuarterLabel}
                    </td>

                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {row.guidanceCount > 0 ? `${row.guidanceCount} entries` : '—'}
                    </td>

                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatFetchDateShort(row.fetchedAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar (Built for 1,000+ cached stocks) */}
      <div
        className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400"
        data-testid="cached-stocks-pagination"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span data-testid="cached-stocks-showing-summary" className="font-mono tabular-nums">
            Showing {showingFrom}–{showingTo} of {query.filteredCount}{' '}
            {query.filteredCount === 1 ? 'stock' : 'stocks'}
          </span>
          {query.activeFilterCount > 0 && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              ({query.totalCount} total cached)
            </span>
          )}
          {selectedTickers.length > 0 && (
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              · {selectedTickers.length} picked
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 text-[11px]">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="Cached stocks rows per page"
              data-testid="cached-stocks-page-size"
              className="h-7 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600 cursor-pointer"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={query.page <= 1}
              onClick={() => setPage(1)}
              aria-label="First page of cached stocks"
              title="Jump to first page (Page 1)"
              data-testid="cached-page-first"
              className="hidden sm:inline-flex items-center justify-center gap-1 h-7 px-2 mr-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronsLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>First</span>
            </button>
            <button
              type="button"
              disabled={query.page <= 1}
              onClick={() => setPage(Math.max(1, query.page - 1))}
              aria-label="Previous page of cached stocks"
              title="Previous page (-1)"
              data-testid="cached-page-prev"
              className="inline-flex items-center justify-center gap-1 h-8 sm:h-7 px-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-xs sm:text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>

            <form onSubmit={handlePageJumpSubmit} className="inline-flex items-center gap-1 px-1">
              <span className="text-[11px]">Page</span>
              <input
                type="number"
                min={1}
                max={query.totalPages}
                value={pageJumpInput}
                onChange={(e) => setPageJumpInput(e.target.value)}
                onBlur={() => {
                  const parsed = Number.parseInt(pageJumpInput, 10);
                  if (Number.isFinite(parsed)) {
                    const clamped = Math.min(Math.max(1, parsed), query.totalPages);
                    setPage(clamped);
                    setPageJumpInput(String(clamped));
                  } else {
                    setPageJumpInput(String(query.page));
                  }
                }}
                aria-label="Jump to page number"
                data-testid="cached-page-jump-input"
                className="h-7 w-12 px-1.5 text-center text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
              <span className="text-[11px] font-mono tabular-nums" data-testid="cached-page-total">
                of {query.totalPages}
              </span>
            </form>

            <button
              type="button"
              disabled={query.page >= query.totalPages}
              onClick={() => setPage(Math.min(query.totalPages, query.page + 1))}
              aria-label="Next page of cached stocks"
              title="Next page (+1)"
              data-testid="cached-page-next"
              className="inline-flex items-center justify-center gap-1 h-8 sm:h-7 px-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-xs sm:text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={query.page >= query.totalPages}
              onClick={() => setPage(query.totalPages)}
              aria-label="Last page of cached stocks"
              title={`Jump to last page (Page ${query.totalPages})`}
              data-testid="cached-page-last"
              className="hidden sm:inline-flex items-center justify-center gap-1 h-7 px-2 ml-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Last</span>
              <ChevronsRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
