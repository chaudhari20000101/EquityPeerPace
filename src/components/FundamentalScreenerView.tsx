import { useCallback, useMemo, useState, type FormEvent } from 'react';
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
import { FundamentalScreenerSelectionBar } from './fundamentalScreener/FundamentalScreenerSelectionBar.tsx';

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

      <FundamentalScreenerSelectionBar
        selectedList={selectedList}
        showSaveForm={showSaveForm}
        basketName={basketName}
        canSavePeerList={Boolean(onSavePeerList)}
        savedNotice={savedNotice}
        onBasketNameChange={setBasketName}
        onOpenSelected={handleOpenSelected}
        onToggleSaveForm={handleOpenSaveForm}
        onCancelSaveForm={() => setShowSaveForm(false)}
        onConfirmSave={handleConfirmSave}
        onClearSelection={handleClearSelection}
        onDismissSavedNotice={() => setSavedNotice(null)}
      />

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
