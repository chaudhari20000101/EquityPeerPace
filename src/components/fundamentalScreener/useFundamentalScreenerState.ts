import { useCallback, useMemo, useState, type FormEvent } from 'react';
import type { CompanyPeerData, SavedPeerList } from '../../types/financial.ts';
import type { ThesisNotesMap } from '../../utils/researchThesis.ts';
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
} from '../../utils/fundamentalScreener.ts';
import {
  diagnoseZeroMatchFilters,
  EMPTY_SCREENER_RANGE_INPUTS,
  matchesStrategyPreset,
  SCREENER_STRATEGY_PRESETS,
  type FundamentalScreenerRangeInputs,
  type ScreenerRangeKey,
  type ScreenerStrategyPreset,
  type ZeroMatchFilterTip,
} from '../../utils/fundamentalScreenerPresets.ts';
import { triggerCsvDownload } from '../../utils/peerMatrixCsvExport.ts';
import { generateFundamentalScreenerCsv } from '../../utils/screenerCsvExport.ts';

interface UseFundamentalScreenerStateOptions {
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
}

export function useFundamentalScreenerState({
  cachedPeersByTicker,
  guidedTickers,
  notes,
  onOpenTickerInStudy,
  onOpenTickersInStudy,
  onSavePeerList,
}: UseFundamentalScreenerStateOptions) {
  const [filter, setFilter] = useState<FundamentalScreenerFilter>('all');
  const [sort, setSort] = useState<FundamentalScreenerSort>('mcap');
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [rangeInputs, setRangeInputs] = useState<FundamentalScreenerRangeInputs>(
    EMPTY_SCREENER_RANGE_INPUTS,
  );
  const [showCustomFilters, setShowCustomFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedTickers, setSelectedTickers] = useState<Set<string>>(() => new Set());
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [basketName, setBasketName] = useState('');
  const [csvExported, setCsvExported] = useState(false);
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
      minRoce: parseOptionalFilterNumber(rangeInputs.minRoce),
      minRoe: parseOptionalFilterNumber(rangeInputs.minRoe),
      maxPe: parseOptionalFilterNumber(rangeInputs.maxPe),
      minMcapCr: parseOptionalFilterNumber(rangeInputs.minMcap),
      minOpm: parseOptionalFilterNumber(rangeInputs.minOpm),
      maxEvEbitda: parseOptionalFilterNumber(rangeInputs.maxEvEbitda),
      minDivYield: parseOptionalFilterNumber(rangeInputs.minDivYield),
      minSalesCagr3Y: parseOptionalFilterNumber(rangeInputs.minSalesCagr),
    }),
    [industry, rangeInputs],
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

  const activePresetId = useMemo(
    () => SCREENER_STRATEGY_PRESETS.find((p) => matchesStrategyPreset(rangeInputs, p))?.id ?? null,
    [rangeInputs],
  );

  const zeroMatchTips = useMemo(
    () =>
      filteredRows.length === 0
        ? diagnoseZeroMatchFilters(allRows, { filter, search, custom: customFilters })
        : [],
    [allRows, filteredRows.length, filter, search, customFilters],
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
  const updateRange = useCallback((key: ScreenerRangeKey, next: string) => {
    setRangeInputs((prev) => ({ ...prev, [key]: next }));
    setPage(1);
  }, []);
  const handleToggleCustomFilters = useCallback(() => setShowCustomFilters((p) => !p), []);

  const handleApplyPreset = useCallback(
    (preset: ScreenerStrategyPreset) => {
      if (activePresetId === preset.id) {
        setRangeInputs(EMPTY_SCREENER_RANGE_INPUTS);
      } else {
        setRangeInputs({ ...EMPTY_SCREENER_RANGE_INPUTS, ...preset.ranges });
        setFilter('all');
        setSort(preset.sort);
        setShowCustomFilters(true);
      }
      setPage(1);
    },
    [activePresetId],
  );

  const handleRemoveZeroTip = useCallback((tip: ZeroMatchFilterTip) => {
    if (tip.kind === 'range' || tip.kind === 'summary_gap') {
      if (tip.rangeKey) setRangeInputs((prev) => ({ ...prev, [tip.rangeKey!]: '' }));
    } else if (tip.kind === 'industry') setIndustry('');
    else if (tip.kind === 'filter') setFilter('all');
    else if (tip.kind === 'search') setSearch('');
    setPage(1);
  }, []);

  const handleResetAllFilters = useCallback(() => {
    setFilter('all');
    setSearch('');
    setIndustry('');
    setRangeInputs(EMPTY_SCREENER_RANGE_INPUTS);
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
  const handleClearSelection = useCallback(() => {
    setSelectedTickers(new Set());
    setShowSaveForm(false);
    setBasketName('');
  }, []);
  const handleOpenSelected = useCallback(
    (tickersToOpen: string[]) => {
      if (tickersToOpen.length === 0) return;
      if (onOpenTickersInStudy) onOpenTickersInStudy(tickersToOpen);
      else onOpenTickerInStudy(tickersToOpen[0]);
    },
    [onOpenTickersInStudy, onOpenTickerInStudy],
  );
  const handleOpenSaveForm = useCallback(() => {
    setShowSaveForm((prev) => {
      if (!prev) setBasketName(buildDefaultBasketName(filter, selectedTickers.size, search, industry));
      return !prev;
    });
  }, [filter, selectedTickers.size, search, industry]);
  const handleConfirmSave = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const cleanName = basketName.trim();
      if (!cleanName || selectedList.length === 0 || !onSavePeerList) return;
      onSavePeerList({ name: cleanName, tickers: selectedList, sectorTag: 'Screener Basket' });
      setSavedNotice({ name: cleanName, tickers: selectedList });
      setShowSaveForm(false);
      setSelectedTickers(new Set());
      setBasketName('');
    },
    [basketName, selectedList, onSavePeerList],
  );
  const handleExportCsv = useCallback(() => {
    if (filteredRows.length === 0) return;
    const csv = generateFundamentalScreenerCsv(filteredRows);
    triggerCsvDownload(csv, `equitypeerpace-fundamental-screener-${new Date().toISOString().slice(0, 10)}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  }, [filteredRows]);

  return {
    filter, sort, search, industry, rangeInputs, showCustomFilters, page, setPage,
    selectedTickers, selectedList, allPageSelected, showSaveForm, setShowSaveForm,
    basketName, setBasketName, csvExported, savedNotice, setSavedNotice,
    allRows, industryOptions, activeCustomCount, hasAnyFilter, summary, filteredRows,
    activePresetId, zeroMatchTips, pageData,
    updateFilter, updateSort, updateSearch, updateIndustry, updateRange,
    handleToggleCustomFilters, handleApplyPreset, handleRemoveZeroTip, handleResetAllFilters,
    handleToggleRow, handleTogglePage, handleClearSelection, handleOpenSelected,
    handleOpenSaveForm, handleConfirmSave, handleExportCsv,
  };
}
