import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { BookmarkPlus, Check, ExternalLink, X } from 'lucide-react';
import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import type { ThesisNotesMap } from '../utils/researchThesis.ts';
import {
  areAllPageRowsSelected,
  buildDefaultBasketName,
  buildFundamentalIndustryOptions,
  buildFundamentalScreenerRows,
  computeFundamentalScreenerSummary,
  countActiveCustomFilters,
  filterAndSortFundamentalScreenerRows,
  FUNDAMENTAL_PAGE_SIZE,
  paginateFundamentalRows,
  parseOptionalFilterNumber,
  togglePageSelection,
  toggleSelectedTicker,
  type FundamentalCustomFilters,
  type FundamentalScreenerFilter,
  type FundamentalScreenerSort,
} from '../utils/fundamentalScreener.ts';
import { FundamentalScreenerToolbar } from './fundamentalScreener/FundamentalScreenerToolbar.tsx';
import { FundamentalScreenerResults } from './fundamentalScreener/FundamentalScreenerResults.tsx';

interface FundamentalScreenerViewProps {
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidedTickers: Set<string>;
  notes: ThesisNotesMap;
  onOpenTickerInStudy: (ticker: string) => void;
  onOpenTickersInStudy?: (tickers: string[]) => void;
  onSavePeerList?: (payload: {
    name: string;
    tickers: string[];
    sectorTag?: string;
  }) => SavedPeerList | null | void;
  onAddTickerToNotes: (ticker: string) => void;
}

export function FundamentalScreenerView({
  cachedPeersByTicker,
  guidedTickers,
  notes,
  onOpenTickerInStudy,
  onOpenTickersInStudy,
  onSavePeerList,
  onAddTickerToNotes,
}: FundamentalScreenerViewProps) {
  const [filter, setFilter] = useState<FundamentalScreenerFilter>('all');
  const [sort, setSort] = useState<FundamentalScreenerSort>('mcap');
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [minRoceInput, setMinRoceInput] = useState('');
  const [minRoeInput, setMinRoeInput] = useState('');
  const [maxPeInput, setMaxPeInput] = useState('');
  const [minMcapInput, setMinMcapInput] = useState('');
  const [showCustomFilters, setShowCustomFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedTickers, setSelectedTickers] = useState<Set<string>>(() => new Set());
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [basketName, setBasketName] = useState('');
  const [savedNotice, setSavedNotice] = useState<{
    name: string;
    tickers: string[];
  } | null>(null);

  const allRows = useMemo(
    () => buildFundamentalScreenerRows(cachedPeersByTicker, { guidedTickers, notes }),
    [cachedPeersByTicker, guidedTickers, notes],
  );

  const industryOptions = useMemo(() => buildFundamentalIndustryOptions(allRows), [allRows]);

  const customFilters = useMemo<FundamentalCustomFilters>(
    () => ({
      industry: industry || undefined,
      minRoce: parseOptionalFilterNumber(minRoceInput),
      minRoe: parseOptionalFilterNumber(minRoeInput),
      maxPe: parseOptionalFilterNumber(maxPeInput),
      minMcapCr: parseOptionalFilterNumber(minMcapInput),
    }),
    [industry, minRoceInput, minRoeInput, maxPeInput, minMcapInput],
  );

  const activeCustomCount = useMemo(() => countActiveCustomFilters(customFilters), [customFilters]);
  const hasAnyFilter = filter !== 'all' || Boolean(search.trim()) || activeCustomCount > 0;

  const summary = useMemo(() => computeFundamentalScreenerSummary(allRows), [allRows]);

  const filteredRows = useMemo(
    () =>
      filterAndSortFundamentalScreenerRows(allRows, {
        filter,
        sort,
        search,
        custom: customFilters,
      }),
    [allRows, filter, sort, search, customFilters],
  );

  const pageData = useMemo(
    () => paginateFundamentalRows(filteredRows, page, FUNDAMENTAL_PAGE_SIZE),
    [filteredRows, page],
  );

  const allPageSelected = useMemo(
    () => areAllPageRowsSelected(selectedTickers, pageData.items),
    [selectedTickers, pageData.items],
  );

  const selectedList = useMemo(() => Array.from(selectedTickers), [selectedTickers]);

  const updateFilter = useCallback((next: FundamentalScreenerFilter) => {
    setFilter(next);
    setPage(1);
  }, []);

  const updateSort = useCallback((next: FundamentalScreenerSort) => {
    setSort(next);
    setPage(1);
  }, []);

  const updateSearch = useCallback((next: string) => {
    setSearch(next);
    setPage(1);
  }, []);

  const updateIndustry = useCallback((next: string) => {
    setIndustry(next);
    setPage(1);
  }, []);

  const updateMinRoce = useCallback((next: string) => {
    setMinRoceInput(next);
    setPage(1);
  }, []);

  const updateMinRoe = useCallback((next: string) => {
    setMinRoeInput(next);
    setPage(1);
  }, []);

  const updateMaxPe = useCallback((next: string) => {
    setMaxPeInput(next);
    setPage(1);
  }, []);

  const updateMinMcap = useCallback((next: string) => {
    setMinMcapInput(next);
    setPage(1);
  }, []);

  const handleToggleCustomFilters = useCallback(() => {
    setShowCustomFilters((prev) => !prev);
  }, []);

  const handleResetAllFilters = useCallback(() => {
    setFilter('all');
    setSearch('');
    setIndustry('');
    setMinRoceInput('');
    setMinRoeInput('');
    setMaxPeInput('');
    setMinMcapInput('');
    setPage(1);
  }, []);

  const handleToggleRow = useCallback((ticker: string) => {
    setSelectedTickers((prev) => toggleSelectedTicker(prev, ticker));
    setSavedNotice(null);
  }, []);

  const handleTogglePage = useCallback(() => {
    setSelectedTickers((prev) => togglePageSelection(prev, pageData.items));
    setSavedNotice(null);
  }, [pageData.items]);

  const handleClearSelection = () => {
    setSelectedTickers(new Set());
    setShowSaveForm(false);
    setBasketName('');
  };

  const handleOpenSelected = (tickersToOpen: string[]) => {
    if (tickersToOpen.length === 0) return;
    if (onOpenTickersInStudy) {
      onOpenTickersInStudy(tickersToOpen);
    } else {
      onOpenTickerInStudy(tickersToOpen[0]);
    }
  };

  const handleOpenSaveForm = () => {
    if (!showSaveForm) {
      setBasketName(buildDefaultBasketName(filter, selectedTickers.size, search, industry));
    }
    setShowSaveForm((prev) => !prev);
  };

  const handleConfirmSave = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = basketName.trim();
    if (!cleanName || selectedList.length === 0 || !onSavePeerList) return;
    onSavePeerList({
      name: cleanName,
      tickers: selectedList,
      sectorTag: 'Screener Basket',
    });
    setSavedNotice({ name: cleanName, tickers: selectedList });
    setShowSaveForm(false);
    setSelectedTickers(new Set());
    setBasketName('');
  };

  return (
    <div data-testid="fundamental-screener-view" className="space-y-4">
      <FundamentalScreenerToolbar
        summary={summary}
        search={search}
        filter={filter}
        sort={sort}
        industry={industry}
        industryOptions={industryOptions}
        showCustomFilters={showCustomFilters}
        activeCustomCount={activeCustomCount}
        hasAnyFilter={hasAnyFilter}
        minRoceInput={minRoceInput}
        minRoeInput={minRoeInput}
        maxPeInput={maxPeInput}
        minMcapInput={minMcapInput}
        onSearchChange={updateSearch}
        onFilterChange={updateFilter}
        onSortChange={updateSort}
        onIndustryChange={updateIndustry}
        onToggleCustomFilters={handleToggleCustomFilters}
        onMinRoceChange={updateMinRoce}
        onMinRoeChange={updateMinRoe}
        onMaxPeChange={updateMaxPe}
        onMinMcapChange={updateMinMcap}
        onResetAllFilters={handleResetAllFilters}
      />

      {/* Multi-Select Custom Basket Action Bar */}
      {selectedTickers.size > 0 && (
        <div
          data-testid="fund-screener-selection-bar"
          className="bg-blue-50/90 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-md px-3.5 py-2.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-blue-950 dark:text-blue-100 font-mono tabular-nums">
              {selectedTickers.size} selected
              <span className="font-sans font-normal text-blue-800/80 dark:text-blue-300 ml-2 hidden sm:inline">
                {selectedList.slice(0, 5).join(', ')}
                {selectedList.length > 5 ? ` +${selectedList.length - 5} more` : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="fund-screener-open-selected-btn"
                onClick={() => handleOpenSelected(selectedList)}
                className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                <span>Open Study ({selectedTickers.size})</span>
              </button>
              {onSavePeerList && (
                <button
                  type="button"
                  data-testid="fund-screener-save-basket-btn"
                  onClick={handleOpenSaveForm}
                  className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                  <span>Save as Peer List</span>
                </button>
              )}
              <button
                type="button"
                data-testid="fund-screener-clear-selected-btn"
                onClick={handleClearSelection}
                className="inline-flex items-center gap-1 h-7 px-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {showSaveForm && onSavePeerList && (
            <form
              onSubmit={handleConfirmSave}
              className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-blue-200/80 dark:border-blue-800/80"
            >
              <input
                type="text"
                value={basketName}
                onChange={(e) => setBasketName(e.target.value)}
                data-testid="fund-screener-basket-name"
                aria-label="Custom peer list name"
                placeholder="Peer list name..."
                maxLength={140}
                autoFocus
                className="flex-1 min-w-0 h-8 px-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-blue-300 dark:border-blue-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="submit"
                  disabled={!basketName.trim()}
                  data-testid="fund-screener-basket-confirm"
                  className="inline-flex items-center gap-1 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSaveForm(false)}
                  className="h-8 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="fund-screener-saved-banner"
          className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200"
        >
          <span>
            Saved peer list <strong>“{savedNotice.name}”</strong> ({savedNotice.tickers.length}{' '}
            {savedNotice.tickers.length === 1 ? 'stock' : 'stocks'}).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenSelected(savedNotice.tickers)}
              className="h-7 px-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
            >
              Open Study
            </button>
            <button
              type="button"
              onClick={() => setSavedNotice(null)}
              aria-label="Dismiss saved notice"
              className="p-0.5 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <FundamentalScreenerResults
        allRowsLength={allRows.length}
        filteredRowsLength={filteredRows.length}
        pageData={pageData}
        sort={sort}
        selectedTickers={selectedTickers}
        allPageSelected={allPageSelected}
        onSortChange={updateSort}
        onToggleRow={handleToggleRow}
        onTogglePage={handleTogglePage}
        onPageChange={setPage}
        onResetAllFilters={handleResetAllFilters}
        onOpenTickerInStudy={onOpenTickerInStudy}
        onAddTickerToNotes={onAddTickerToNotes}
      />
    </div>
  );
}
