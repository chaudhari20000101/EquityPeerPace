import { useMemo, useState } from 'react';
import type {
  ScreenerIndustryDetailResponse,
  ScreenerMarketDirectoryResponse,
} from '../types/financial.ts';
import {
  filterAndSortMarketCompanies,
  filterAndSortMarketIndustries,
  getActiveRangeFilterChips,
  getNextCompanySort,
  type MarketCompanyColumnKey,
  type MarketCompanySort,
  type MarketNumericColumnKey,
  type NumericRangeInput,
} from '../utils/screenerMarketFilter.ts';
import {
  INDUSTRY_SORT_OPTIONS,
  type MinMarketCapFilter,
} from '../components/screenerMarket/marketExplorerUtils.ts';

export function useMarketExplorerFilters(
  directory: ScreenerMarketDirectoryResponse | null,
  industryDetail: ScreenerIndustryDetailResponse | null,
) {
  const [industrySearch, setIndustrySearch] = useState('');
  const [industrySortId, setIndustrySortId] = useState<string>('name-asc');

  const [companySearch, setCompanySearch] = useState('');
  const [minMcap, setMinMcap] = useState<MinMarketCapFilter>(0);
  const [nseOnly, setNseOnly] = useState<boolean>(true);
  const [companySort, setCompanySort] = useState<MarketCompanySort | null>(null);
  const [columnRanges, setColumnRanges] = useState<
    Partial<Record<MarketNumericColumnKey, NumericRangeInput>>
  >({});
  const [showColumnFilters, setShowColumnFilters] = useState<boolean>(false);
  const [focusedFilterCol, setFocusedFilterCol] = useState<MarketCompanyColumnKey | null>(null);

  const activeIndustrySort = useMemo(
    () => INDUSTRY_SORT_OPTIONS.find((o) => o.id === industrySortId) ?? INDUSTRY_SORT_OPTIONS[0],
    [industrySortId],
  );

  const filteredIndustries = useMemo(() => {
    if (!directory) return [];
    return filterAndSortMarketIndustries(
      directory.industries,
      industrySearch,
      activeIndustrySort.key,
      activeIndustrySort.dir,
    );
  }, [directory, industrySearch, activeIndustrySort]);

  const filteredCompanies = useMemo(() => {
    if (!industryDetail) return [];
    return filterAndSortMarketCompanies(
      industryDetail.companies,
      {
        query: companySearch,
        nseOnly,
        minMcapPreset: minMcap,
        ranges: columnRanges,
      },
      companySort,
    );
  }, [industryDetail, companySearch, nseOnly, minMcap, columnRanges, companySort]);

  const activeRangeChips = useMemo(
    () => getActiveRangeFilterChips(columnRanges),
    [columnRanges],
  );

  const hasAnyActiveFilter =
    activeRangeChips.length > 0 || companySearch.trim().length > 0 || minMcap > 0;

  const handleToggleSort = (column: MarketCompanyColumnKey) => {
    setCompanySort((prev) => getNextCompanySort(prev, column));
  };

  const handleRangeChange = (
    column: MarketNumericColumnKey,
    bound: 'min' | 'max',
    value: string,
  ) => {
    setColumnRanges((prev) => ({
      ...prev,
      [column]: {
        ...prev[column],
        [bound]: value,
      },
    }));
  };

  const handleClearColumnRange = (column: MarketNumericColumnKey) => {
    setColumnRanges((prev) => {
      const next = { ...prev };
      delete next[column];
      return next;
    });
  };

  const handleResetAllFilters = () => {
    setCompanySearch('');
    setMinMcap(0);
    setColumnRanges({});
    setCompanySort(null);
  };

  const handleOpenFilterForColumn = (column: MarketCompanyColumnKey) => {
    setShowColumnFilters(true);
    setFocusedFilterCol(column);
  };

  return {
    industrySearch,
    setIndustrySearch,
    industrySortId,
    setIndustrySortId,
    companySearch,
    setCompanySearch,
    minMcap,
    setMinMcap,
    nseOnly,
    setNseOnly,
    companySort,
    columnRanges,
    showColumnFilters,
    setShowColumnFilters,
    focusedFilterCol,
    filteredIndustries,
    filteredCompanies,
    activeRangeChips,
    hasAnyActiveFilter,
    handleToggleSort,
    handleRangeChange,
    handleClearColumnRange,
    handleResetAllFilters,
    handleOpenFilterForColumn,
  };
}
