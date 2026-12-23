import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import type {
  CompanyPeerData,
  SavedPeerList,
  ScreenerMarketCompany,
} from '../types/financial.ts';
import { useScreenerMarketData } from '../hooks/useScreenerMarketData.ts';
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
  type SaveMarketPeerListPayload,
  type SelectedPeerChip,
} from './screenerMarket/marketExplorerUtils.ts';
import { MarketExplorerHeader } from './screenerMarket/MarketExplorerHeader.tsx';
import { MarketIndustrySidebar } from './screenerMarket/MarketIndustrySidebar.tsx';
import { MarketCompaniesTable } from './screenerMarket/MarketCompaniesTable.tsx';
import { MarketSelectionTray } from './screenerMarket/MarketSelectionTray.tsx';

export type { SaveMarketPeerListPayload };

interface ScreenerMarketExplorerModalProps {
  isOpen: boolean;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  initialTickers?: string[];
  adminToken?: string | null;
  onRequireAdmin?: (reason: string) => void;
  onClose: () => void;
  onGoHome?: () => void;
  onSavePeerList: (payload: SaveMarketPeerListPayload) => SavedPeerList | null;
}

export function ScreenerMarketExplorerModal({
  isOpen,
  cachedPeersByTicker,
  initialTickers,
  adminToken,
  onRequireAdmin,
  onClose,
  onGoHome,
  onSavePeerList,
}: ScreenerMarketExplorerModalProps) {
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

  const [urlInput, setUrlInput] = useState('');
  const [showUrlBar, setShowUrlBar] = useState(false);

  const [selectedPeers, setSelectedPeers] = useState<SelectedPeerChip[]>([]);
  const [listName, setListName] = useState('');
  const [hasEditedListName, setHasEditedListName] = useState(false);
  const [sectorTag, setSectorTag] = useState('');
  const [notes, setNotes] = useState('');
  const [trayError, setTrayError] = useState<string | null>(null);

  const handleIndustryLoaded = useCallback(
    (industryName: string) => {
      if (!hasEditedListName) {
        setListName(industryName);
      }
      setSectorTag(industryName);
    },
    [hasEditedListName],
  );

  const handleResetCompanySearch = useCallback(() => {
    setCompanySearch('');
  }, []);

  const {
    directory,
    isLoadingDirectory,
    directoryError,
    selectedIndustryPath,
    industryDetail,
    isLoadingIndustry,
    industryError,
    uploadNotice,
    setUploadNotice,
    htmlFileInputRef,
    loadDirectory,
    loadIndustry,
    handleUploadMarketHtml,
  } = useScreenerMarketData({
    adminToken,
    onRequireAdmin,
    onIndustryLoaded: handleIndustryLoaded,
    onResetCompanySearch: handleResetCompanySearch,
  });

  useEffect(() => {
    if (!isOpen) return;
    setTrayError(null);
    setUploadNotice(null);
    if (initialTickers && initialTickers.length > 0) {
      setSelectedPeers(
        initialTickers.map((ticker) => ({
          ticker,
          name: cachedPeersByTicker[ticker]?.companyName || ticker,
        })),
      );
    } else {
      setSelectedPeers([]);
    }
    setListName('');
    setHasEditedListName(false);
    setSectorTag('');
    setNotes('');
    void loadDirectory(false);
  }, [isOpen, initialTickers, cachedPeersByTicker, loadDirectory, setUploadNotice]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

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

  const selectedTickerSet = useMemo(
    () => new Set(selectedPeers.map((p) => p.ticker)),
    [selectedPeers],
  );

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

  const toggleCompany = (company: ScreenerMarketCompany) => {
    setTrayError(null);
    setSelectedPeers((prev) => {
      if (prev.some((p) => p.ticker === company.ticker)) {
        return prev.filter((p) => p.ticker !== company.ticker);
      }
      return [
        ...prev,
        {
          ticker: company.ticker,
          name: company.name,
          industryName: industryDetail?.industryName,
        },
      ];
    });
  };

  const selectTopVisible = (count: number) => {
    setTrayError(null);
    const ranked = companySort
      ? filteredCompanies.slice(0, count)
      : [...filteredCompanies]
          .sort((a, b) => (b.marketCapCr ?? -1) - (a.marketCapCr ?? -1))
          .slice(0, count);

    setSelectedPeers((prev) => {
      const existing = new Set(prev.map((p) => p.ticker));
      const next = [...prev];
      for (const comp of ranked) {
        if (existing.has(comp.ticker)) continue;
        existing.add(comp.ticker);
        next.push({
          ticker: comp.ticker,
          name: comp.name,
          industryName: industryDetail?.industryName,
        });
      }
      return next;
    });
  };

  const handleLoadUrlSubmit = (e: FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;
    void loadIndustry(raw, 1, false);
  };

  const handleSave = (openStudyAfterSave: boolean) => {
    setTrayError(null);
    if (selectedPeers.length === 0) {
      setTrayError('Select at least 1 company from the table to save a peer list.');
      return;
    }

    const finalName =
      listName.trim() ||
      industryDetail?.industryName ||
      `Custom Peer List (${selectedPeers.length})`;

    const saved = onSavePeerList({
      name: finalName,
      tickers: selectedPeers.map((p) => p.ticker),
      sectorTag: sectorTag.trim() || industryDetail?.industryName || undefined,
      notes: notes.trim() || undefined,
      sourceIndustryPath: industryDetail?.industryPath,
      sourceIndustryName: industryDetail?.industryName,
      openStudyAfterSave,
    });

    if (saved) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="screener-market-modal-title"
      data-testid="screener-market-modal"
    >
      <div className="w-full max-w-7xl h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-2xl flex flex-col overflow-hidden">
        <MarketExplorerHeader
          showUrlBar={showUrlBar}
          urlInput={urlInput}
          isLoadingIndustry={isLoadingIndustry}
          uploadNotice={uploadNotice}
          htmlFileInputRef={htmlFileInputRef}
          onToggleUrlBar={() => setShowUrlBar((v) => !v)}
          onUrlInputChange={setUrlInput}
          onLoadUrlSubmit={handleLoadUrlSubmit}
          onUploadMarketHtml={(e) => void handleUploadMarketHtml(e)}
          onDismissUploadNotice={() => setUploadNotice(null)}
          onGoHome={onGoHome}
          onClose={onClose}
        />

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <MarketIndustrySidebar
            directory={directory}
            filteredIndustries={filteredIndustries}
            isLoadingDirectory={isLoadingDirectory}
            directoryError={directoryError}
            industrySearch={industrySearch}
            industrySortId={industrySortId}
            selectedIndustryPath={selectedIndustryPath}
            onIndustrySearchChange={setIndustrySearch}
            onIndustrySortIdChange={setIndustrySortId}
            onRefreshDirectory={() => void loadDirectory(true)}
            onSelectIndustry={(path) => void loadIndustry(path, 1, false)}
            onTriggerUploadHtml={() => htmlFileInputRef.current?.click()}
          />

          <MarketCompaniesTable
            industryDetail={industryDetail}
            filteredCompanies={filteredCompanies}
            isLoadingIndustry={isLoadingIndustry}
            industryError={industryError}
            selectedIndustryPath={selectedIndustryPath}
            companySearch={companySearch}
            minMcap={minMcap}
            nseOnly={nseOnly}
            companySort={companySort}
            columnRanges={columnRanges}
            showColumnFilters={showColumnFilters}
            focusedFilterCol={focusedFilterCol}
            activeRangeChips={activeRangeChips}
            hasAnyActiveFilter={hasAnyActiveFilter}
            selectedTickerSet={selectedTickerSet}
            cachedPeersByTicker={cachedPeersByTicker}
            onCompanySearchChange={setCompanySearch}
            onMinMcapChange={setMinMcap}
            onNseOnlyChange={setNseOnly}
            onToggleShowColumnFilters={() => setShowColumnFilters((v) => !v)}
            onToggleSort={handleToggleSort}
            onOpenFilterForColumn={handleOpenFilterForColumn}
            onRangeChange={handleRangeChange}
            onClearColumnRange={handleClearColumnRange}
            onResetAllFilters={handleResetAllFilters}
            onSelectTopVisible={selectTopVisible}
            onToggleCompany={toggleCompany}
            onLoadIndustry={(path, page, force) => void loadIndustry(path, page, force)}
            onTriggerUploadHtml={() => htmlFileInputRef.current?.click()}
          />
        </div>

        <MarketSelectionTray
          selectedPeers={selectedPeers}
          listName={listName}
          notes={notes}
          trayError={trayError}
          onRemoveTicker={(ticker) =>
            setSelectedPeers((prev) => prev.filter((p) => p.ticker !== ticker))
          }
          onClearSelection={() => setSelectedPeers([])}
          onListNameChange={(val) => {
            setListName(val);
            setHasEditedListName(true);
          }}
          onNotesChange={setNotes}
          onSave={handleSave}
        />
      </div>
    </div>
  );
}
