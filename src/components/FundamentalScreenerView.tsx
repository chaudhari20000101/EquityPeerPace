import { useMemo, useState, type FormEvent } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
  SlidersHorizontal,
  StickyNote,
  X,
} from 'lucide-react';
import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import { formatCrores, formatCurrencyInr } from '../utils/formatters.ts';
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
  HIGH_ROCE_THRESHOLD,
  LARGE_CAP_THRESHOLD_CR,
  LOW_PE_THRESHOLD,
  paginateFundamentalRows,
  parseOptionalFilterNumber,
  togglePageSelection,
  toggleSelectedTicker,
  type FundamentalCustomFilters,
  type FundamentalScreenerFilter,
  type FundamentalScreenerSort,
} from '../utils/fundamentalScreener.ts';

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

function formatPct(value: number | null, withSign = false): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const sign = withSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

function formatPe(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1)}x`;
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

  const updateFilter = (next: FundamentalScreenerFilter) => {
    setFilter(next);
    setPage(1);
  };

  const updateSort = (next: FundamentalScreenerSort) => {
    setSort(next);
    setPage(1);
  };

  const updateSearch = (next: string) => {
    setSearch(next);
    setPage(1);
  };

  const handleResetAllFilters = () => {
    setFilter('all');
    setSearch('');
    setIndustry('');
    setMinRoceInput('');
    setMinRoeInput('');
    setMaxPeInput('');
    setMinMcapInput('');
    setPage(1);
  };

  const handleToggleRow = (ticker: string) => {
    setSelectedTickers((prev) => toggleSelectedTicker(prev, ticker));
    setSavedNotice(null);
  };

  const handleTogglePage = () => {
    setSelectedTickers((prev) => togglePageSelection(prev, pageData.items));
    setSavedNotice(null);
  };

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
                onChange={(e) => updateSearch(e.target.value)}
                data-testid="fund-screener-search"
                placeholder="Search ticker, company, industry..."
                className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => updateSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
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
                    onClick={() => updateFilter(opt.key)}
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
              onChange={(e) => {
                setIndustry(e.target.value);
                setPage(1);
              }}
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
              onClick={() => setShowCustomFilters((prev) => !prev)}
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
                onChange={(e) => updateSort(e.target.value as FundamentalScreenerSort)}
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
                onChange={(e) => {
                  setMinRoceInput(e.target.value);
                  setPage(1);
                }}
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
                onChange={(e) => {
                  setMinRoeInput(e.target.value);
                  setPage(1);
                }}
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
                onChange={(e) => {
                  setMaxPeInput(e.target.value);
                  setPage(1);
                }}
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
                onChange={(e) => {
                  setMinMcapInput(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. 5000"
                data-testid="fund-screener-min-mcap"
                className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>
            <div className="col-span-2 sm:col-span-4 lg:col-span-1 flex lg:justify-end">
              <button
                type="button"
                disabled={!hasAnyFilter}
                onClick={handleResetAllFilters}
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
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Results */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
        {allRows.length === 0 ? (
          <div className="py-14 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No cached stocks loaded yet.
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No stocks match this filter.{' '}
            <button
              type="button"
              onClick={handleResetAllFilters}
              className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {pageData.items.map((row) => {
                const isSelected = selectedTickers.has(row.ticker);
                return (
                <div
                  key={row.ticker}
                  className={`p-3.5 space-y-2.5 ${
                    isSelected ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleRow(row.ticker)}
                        aria-label={`Select ${row.ticker} for custom basket`}
                        data-testid={`fund-screener-select-mobile-${row.ticker}`}
                        className="mt-1 w-4 h-4 shrink-0 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                      />
                      <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                          {row.ticker}
                        </span>
                        {row.hasGuidance && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            Guided
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {row.companyName}
                      </div>
                      {row.industry && (
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                          {row.industry}
                        </div>
                      )}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {row.cmp !== null ? formatCurrencyInr(row.cmp, 0) : '—'}
                      </div>
                      <div
                        className={`text-[10px] font-semibold ${
                          row.dayChangePct === null
                            ? 'text-slate-400'
                            : row.dayChangePct >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {formatPct(row.dayChangePct, true)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <div>
                      <span className="block text-[9.5px] font-sans text-slate-400">MCap</span>
                      <span className="text-slate-900 dark:text-slate-100 font-semibold">
                        {row.marketCapCr !== null ? formatCrores(row.marketCapCr, 0) : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9.5px] font-sans text-slate-400">P/E</span>
                      <span className="text-slate-900 dark:text-slate-100 font-semibold">
                        {formatPe(row.stockPE)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9.5px] font-sans text-slate-400">RoCE</span>
                      <span className="text-slate-900 dark:text-slate-100 font-semibold">
                        {formatPct(row.rocePct)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9.5px] font-sans text-slate-400">ROE</span>
                      <span className="text-slate-900 dark:text-slate-100 font-semibold">
                        {formatPct(row.roePct)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenTickerInStudy(row.ticker)}
                      className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 rounded cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open Study</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddTickerToNotes(row.ticker)}
                      className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer"
                    >
                      <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{row.hasNote ? 'Edit Note' : 'Add to Notes'}</span>
                    </button>
                  </div>
                </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto screener-scroll">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 pl-4 pr-1 w-9 text-left">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={handleTogglePage}
                        aria-label="Select all stocks on this page"
                        data-testid="fund-screener-select-page"
                        className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                      Stock
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      MCap
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      CMP
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      Day %
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      P/E
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      RoCE
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      ROE
                    </th>
                    <th className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                      Guidance
                    </th>
                    <th className="py-2.5 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pageData.items.map((row) => {
                    const isSelected = selectedTickers.has(row.ticker);
                    return (
                    <tr
                      key={row.ticker}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-1 w-9">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(row.ticker)}
                          aria-label={`Select ${row.ticker} for custom basket`}
                          data-testid={`fund-screener-select-${row.ticker}`}
                          className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {row.ticker}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                          {row.companyName}
                          {row.industry ? ` · ${row.industry}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.marketCapCr !== null ? formatCrores(row.marketCapCr, 0) : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.cmp !== null ? formatCurrencyInr(row.cmp, 0) : '—'}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap font-semibold ${
                          row.dayChangePct === null
                            ? 'text-slate-400 font-normal'
                            : row.dayChangePct >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {formatPct(row.dayChangePct, true)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatPe(row.stockPE)}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                          row.rocePct !== null && row.rocePct >= HIGH_ROCE_THRESHOLD
                            ? 'font-bold text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {formatPct(row.rocePct)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatPct(row.roePct)}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {row.hasGuidance ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            Guided
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`fund-screener-open-study-${row.ticker}`}
                            onClick={() => onOpenTickerInStudy(row.ticker)}
                            className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            <span>Open Study</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`fund-screener-add-note-${row.ticker}`}
                            onClick={() => onAddTickerToNotes(row.ticker)}
                            className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer"
                          >
                            <StickyNote className="w-3 h-3" aria-hidden="true" />
                            <span>{row.hasNote ? 'Edit Note' : 'Add to Notes'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-mono tabular-nums" data-testid="fund-screener-range">
                Showing {pageData.startIndex + 1}–{pageData.endIndex} of{' '}
                {filteredRows.length.toLocaleString('en-IN')}
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pageData.currentPage <= 1}
                  data-testid="fund-screener-prev-page"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-0.5 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <span className="font-mono tabular-nums px-1.5">
                  {pageData.currentPage} / {pageData.totalPages}
                </span>
                <button
                  type="button"
                  disabled={pageData.currentPage >= pageData.totalPages}
                  data-testid="fund-screener-next-page"
                  onClick={() => setPage((p) => Math.min(pageData.totalPages, p + 1))}
                  className="inline-flex items-center gap-0.5 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
