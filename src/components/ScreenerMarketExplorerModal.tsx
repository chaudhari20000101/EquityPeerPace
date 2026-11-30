import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Filter,
  Home,
  Link2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  SavedPeerList,
  ScreenerIndustryDetailResponse,
  ScreenerMarketCompany,
  ScreenerMarketDirectoryResponse,
  ScreenerMarketIndustry,
} from '../types/financial.ts';
import {
  formatFetchDateShort,
  formatLocalSaveTimestamp,
  loadMarketDirectoryFromLocalDb,
  loadMarketIndustryFromLocalDb,
  saveMarketDirectoryToLocalDb,
  saveMarketIndustryToLocalDb,
} from '../utils/localWorkspaceDb.ts';
import {
  MARKET_NUMERIC_COLUMNS,
  filterAndSortMarketCompanies,
  filterAndSortMarketIndustries,
  getActiveRangeFilterChips,
  getNextCompanySort,
  hasActiveRangeFilter,
  type MarketCompanyColumnKey,
  type MarketCompanySort,
  type MarketIndustrySortKey,
  type MarketNumericColumnKey,
  type NumericRangeInput,
  type SortDirection,
} from '../utils/screenerMarketFilter.ts';

const MAX_PEERS = 15;

type MinMarketCapFilter = 0 | 500 | 1000 | 5000;

interface SelectedPeerChip {
  ticker: string;
  name: string;
  industryName?: string;
}

export interface SaveMarketPeerListPayload {
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  openStudyAfterSave: boolean;
}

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

const INDUSTRY_SORT_OPTIONS: {
  id: string;
  label: string;
  key: MarketIndustrySortKey;
  dir: SortDirection;
}[] = [
  { id: 'name-asc', label: 'Name (A–Z)', key: 'name', dir: 'asc' },
  { id: 'mcap-desc', label: 'Total MCap ↓', key: 'totalMarketCapCr', dir: 'desc' },
  { id: 'count-desc', label: 'Companies ↓', key: 'companyCount', dir: 'desc' },
  { id: 'roce-desc', label: 'ROCE % ↓', key: 'rocePct', dir: 'desc' },
  { id: 'sales-desc', label: 'Sales Gr % ↓', key: 'salesGrowthPct', dir: 'desc' },
  { id: 'pe-asc', label: 'Median P/E ↑', key: 'medianPe', dir: 'asc' },
  { id: 'ret1y-desc', label: '1Y Return ↓', key: 'return1yPct', dir: 'desc' },
];

function formatCrCompact(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

function formatNum(val: number | null, decimals = 1): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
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
  const [directory, setDirectory] = useState<ScreenerMarketDirectoryResponse | null>(null);
  const [isLoadingDirectory, setIsLoadingDirectory] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [industrySearch, setIndustrySearch] = useState('');
  const [industrySortId, setIndustrySortId] = useState<string>('name-asc');

  const [selectedIndustryPath, setSelectedIndustryPath] = useState<string | null>(null);
  const [industryDetail, setIndustryDetail] = useState<ScreenerIndustryDetailResponse | null>(null);
  const [isLoadingIndustry, setIsLoadingIndustry] = useState(false);
  const [industryError, setIndustryError] = useState<string | null>(null);

  // Company table sorting & column-level filtering state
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
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const htmlFileInputRef = useRef<HTMLInputElement | null>(null);

  // Cross-industry selection tray (persists while browsing multiple Screener industries)
  const [selectedPeers, setSelectedPeers] = useState<SelectedPeerChip[]>([]);
  const [listName, setListName] = useState('');
  const [hasEditedListName, setHasEditedListName] = useState(false);
  const [sectorTag, setSectorTag] = useState('');
  const [notes, setNotes] = useState('');
  const [trayError, setTrayError] = useState<string | null>(null);

  const loadDirectory = useCallback(
    async (forceRefresh = false) => {
      setDirectoryError(null);
      if (forceRefresh && !adminToken && onRequireAdmin) {
        onRequireAdmin('Admin access is required to refresh the cached Screener.in industry directory.');
        return;
      }
      if (!forceRefresh) {
        const localCached = await loadMarketDirectoryFromLocalDb();
        if (localCached && localCached.industries.length > 0) {
          setDirectory(localCached);
          return;
        }
      }

      setIsLoadingDirectory(true);
      try {
        const headers: HeadersInit = {};
        if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
        const res = await fetch(`/api/screener/market${forceRefresh ? '?refresh=true' : ''}`, {
          headers,
        });
        const payload = (await res.json()) as Partial<ScreenerMarketDirectoryResponse> & {
          error?: string;
          requiresAdmin?: boolean;
        };
        if (res.status === 401 && payload.requiresAdmin && onRequireAdmin) {
          onRequireAdmin(
            payload.error || 'Admin access is required to refresh the Screener.in directory.',
          );
          return;
        }
        if (!res.ok || !Array.isArray(payload.industries)) {
          throw new Error(payload.error || 'Failed to load Screener.in industry directory.');
        }
        const nextDir: ScreenerMarketDirectoryResponse = {
          industries: payload.industries,
          fetchedAt: payload.fetchedAt || new Date().toISOString(),
          fromCache: payload.fromCache,
        };
        setDirectory(nextDir);
        void saveMarketDirectoryToLocalDb(nextDir);
      } catch (err) {
        setDirectoryError(
          err instanceof Error
            ? err.message
            : 'Unable to load Screener.in /market/ directory right now.',
        );
      } finally {
        setIsLoadingDirectory(false);
      }
    },
    [adminToken, onRequireAdmin],
  );

  const loadIndustry = useCallback(
    async (pathOrUrl: string, page = 1, forceRefresh = false) => {
      setIndustryError(null);
      if (forceRefresh && !adminToken && onRequireAdmin) {
        onRequireAdmin('Admin access is required to refresh cached Screener.in industry pages.');
        return;
      }
      setCompanySearch('');
      const isDirectUrl = /^https?:\/\//i.test(pathOrUrl.trim());

      if (!forceRefresh && !isDirectUrl) {
        const localCached = await loadMarketIndustryFromLocalDb(pathOrUrl, page);
        if (localCached && localCached.companies.length > 0) {
          setSelectedIndustryPath(localCached.industryPath);
          setIndustryDetail(localCached);
          if (!hasEditedListName) {
            setListName(localCached.industryName);
          }
          setSectorTag(localCached.industryName);
          return;
        }
      }

      setIsLoadingIndustry(true);
      try {
        const params = new URLSearchParams();
        if (isDirectUrl) {
          params.set('url', pathOrUrl.trim());
        } else {
          params.set('path', pathOrUrl.trim());
        }
        if (page > 1) params.set('page', String(page));
        if (forceRefresh) params.set('refresh', 'true');

        const headers: HeadersInit = {};
        if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
        const res = await fetch(`/api/screener/market/industry?${params.toString()}`, {
          headers,
        });
        const payload = (await res.json()) as Partial<ScreenerIndustryDetailResponse> & {
          error?: string;
          requiresAdmin?: boolean;
        };
        if (res.status === 401 && payload.requiresAdmin && onRequireAdmin) {
          onRequireAdmin(
            payload.error || 'Admin access is required to refresh Screener.in industry pages.',
          );
          return;
        }
        if (!res.ok || !Array.isArray(payload.companies)) {
          throw new Error(payload.error || 'Failed to load Screener.in industry companies.');
        }

        const detail: ScreenerIndustryDetailResponse = {
          industryPath: payload.industryPath || pathOrUrl,
          industryUrl: payload.industryUrl || `https://www.screener.in${pathOrUrl}`,
          industryName: payload.industryName || 'Screener Industry',
          breadcrumbs: Array.isArray(payload.breadcrumbs) ? payload.breadcrumbs : [],
          companies: payload.companies,
          page: payload.page ?? page,
          totalPages: payload.totalPages ?? 1,
          fetchedAt: payload.fetchedAt || new Date().toISOString(),
          fromCache: payload.fromCache,
        };
        setSelectedIndustryPath(detail.industryPath);
        setIndustryDetail(detail);
        if (!hasEditedListName) {
          setListName(detail.industryName);
        }
        setSectorTag(detail.industryName);
        void saveMarketIndustryToLocalDb(detail);
      } catch (err) {
        setIndustryError(
          err instanceof Error
            ? err.message
            : 'Unable to load companies for this Screener.in industry.',
        );
      } finally {
        setIsLoadingIndustry(false);
      }
    },
    [adminToken, hasEditedListName, onRequireAdmin],
  );

  // Hydrate directory & reset selection tray whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setTrayError(null);
    setUploadNotice(null);
    if (initialTickers && initialTickers.length > 0) {
      setSelectedPeers(
        initialTickers.slice(0, MAX_PEERS).map((ticker) => ({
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
  }, [isOpen, initialTickers, cachedPeersByTicker, loadDirectory]);

  // Close on Escape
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
      if (prev.length >= MAX_PEERS) {
        setTrayError(`Peer list limit is ${MAX_PEERS} companies. Remove one before adding more.`);
        return prev;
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
    // Uses the current sorted & filtered order (or defaults to Market Cap desc when unsorted)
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
        if (next.length >= MAX_PEERS) {
          setTrayError(`Reached the ${MAX_PEERS}-stock peer list limit.`);
          break;
        }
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

  const handleUploadMarketHtml = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice(null);
    setDirectoryError(null);
    setIndustryError(null);

    try {
      const html = await file.text();
      const res = await fetch('/api/screener/market/import-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html, fileName: file.name }),
      });
      const payload = (await res.json()) as {
        kind?: 'directory' | 'industry';
        directory?: ScreenerMarketDirectoryResponse;
        industry?: ScreenerIndustryDetailResponse;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || 'Failed to parse uploaded Screener HTML file.');
      }
      if (payload.kind === 'directory' && payload.directory) {
        setDirectory(payload.directory);
        void saveMarketDirectoryToLocalDb(payload.directory);
        setUploadNotice(
          `Loaded ${payload.directory.industries.length} industries from saved HTML (${file.name}).`,
        );
      } else if (payload.kind === 'industry' && payload.industry) {
        setSelectedIndustryPath(payload.industry.industryPath);
        setIndustryDetail(payload.industry);
        if (!hasEditedListName) setListName(payload.industry.industryName);
        setSectorTag(payload.industry.industryName);
        void saveMarketIndustryToLocalDb(payload.industry);
        setUploadNotice(
          `Loaded ${payload.industry.companies.length} companies for "${payload.industry.industryName}" from saved HTML.`,
        );
      }
    } catch (err) {
      setIndustryError(
        err instanceof Error ? err.message : 'Unable to parse uploaded Screener HTML.',
      );
    } finally {
      if (htmlFileInputRef.current) {
        htmlFileInputRef.current.value = '';
      }
    }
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

  const renderSortIcon = (column: MarketCompanyColumnKey) => {
    if (companySort?.column === column) {
      return companySort.direction === 'asc' ? (
        <ArrowUp className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
      ) : (
        <ArrowDown
          className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0"
          aria-hidden="true"
        />
      );
    }
    return (
      <ArrowUpDown
        className="w-3 h-3 opacity-35 group-hover:opacity-80 shrink-0"
        aria-hidden="true"
      />
    );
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
        {/* Modal Header */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <div className="w-7 h-7 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="screener-market-modal-title"
                className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                Screener.in Market Explorer
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Browse screener.in/market/ industries, sort &amp; filter metrics, and build custom
                peer lists (up to 15 stocks).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowUrlBar((v) => !v)}
              data-testid="toggle-paste-market-url-btn"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Paste /market/ URL</span>
            </button>
            <button
              type="button"
              onClick={() => htmlFileInputRef.current?.click()}
              data-testid="upload-market-html-btn"
              title="Upload a saved Screener.in /market/ directory or industry HTML page if live access is rate-limited"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Upload Market HTML</span>
            </button>
            <input
              ref={htmlFileInputRef}
              type="file"
              accept=".html,.htm,text/html"
              onChange={(e) => void handleUploadMarketHtml(e)}
              className="hidden"
              aria-label="Upload saved Screener.in market HTML file"
            />
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                data-testid="market-modal-home-btn"
                title="Close and return to Home"
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Home</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Screener Market Explorer"
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Optional Paste URL Bar */}
        {showUrlBar && (
          <form
            onSubmit={handleLoadUrlSubmit}
            className="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste https://www.screener.in/market/IN02/IN0201/IN020101/IN020101002/"
              data-testid="paste-market-url-input"
              className="flex-1 h-8 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={!urlInput.trim() || isLoadingIndustry}
              className="h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              Load Industry
            </button>
          </form>
        )}

        {uploadNotice && (
          <div className="px-4 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between shrink-0">
            <span>{uploadNotice}</span>
            <button
              type="button"
              onClick={() => setUploadNotice(null)}
              className="p-0.5 hover:opacity-80 cursor-pointer"
              aria-label="Dismiss upload notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Pane: Screener Industry Directory */}
          <div className="w-full md:w-64 lg:w-[270px] border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col min-h-0 h-44 md:h-auto shrink-0 bg-slate-50/50 dark:bg-slate-950/40">
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Industries ({filteredIndustries.length}
                  {directory ? `/${directory.industries.length}` : ''})
                </span>
                <button
                  type="button"
                  onClick={() => void loadDirectory(true)}
                  disabled={isLoadingDirectory}
                  title="Refresh Screener.in /market/ industry directory"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isLoadingDirectory ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {directory
                      ? formatLocalSaveTimestamp(directory.fetchedAt)
                      : 'Refresh'}
                  </span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={industrySearch}
                    onChange={(e) => setIndustrySearch(e.target.value)}
                    placeholder="Search industries..."
                    data-testid="market-industry-search"
                    className="w-full h-7 pl-7 pr-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
                <select
                  aria-label="Sort industries by"
                  value={industrySortId}
                  onChange={(e) => setIndustrySortId(e.target.value)}
                  data-testid="market-industry-sort-select"
                  className="h-7 px-1.5 text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600 cursor-pointer"
                >
                  {INDUSTRY_SORT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {isLoadingDirectory && !directory ? (
                <div className="p-3 space-y-2">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-9 bg-slate-200/70 dark:bg-slate-800 rounded animate-pulse"
                    />
                  ))}
                </div>
              ) : directoryError ? (
                <div className="p-3 space-y-2 text-xs text-red-700 dark:text-red-300">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{directoryError}</span>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void loadDirectory(true)}
                      className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => htmlFileInputRef.current?.click()}
                      className="px-2.5 py-1 bg-blue-700 text-white rounded font-medium cursor-pointer"
                    >
                      Upload HTML
                    </button>
                  </div>
                </div>
              ) : filteredIndustries.length === 0 ? (
                <div className="p-3 text-xs text-slate-500 dark:text-slate-400">
                  No industries match "{industrySearch}".
                </div>
              ) : (
                filteredIndustries.map((ind: ScreenerMarketIndustry) => {
                  const isActive = selectedIndustryPath === ind.path;
                  return (
                    <button
                      key={ind.path}
                      type="button"
                      onClick={() => void loadIndustry(ind.path, 1, false)}
                      data-testid={`market-industry-item-${ind.name
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')}`}
                      className={`w-full text-left px-2.5 py-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-l-2 border-l-blue-700 dark:border-l-blue-400'
                          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-xs font-semibold truncate ${
                            isActive
                              ? 'text-blue-900 dark:text-blue-200'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {ind.name}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {ind.companyCount ?? '—'} cos
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span>MCap ₹{formatCrCompact(ind.totalMarketCapCr)} Cr</span>
                        <span>
                          P/E {formatNum(ind.medianPe, 0)} · ROCE{' '}
                          {ind.rocePct !== null ? `${ind.rocePct.toFixed(0)}%` : '—'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Pane: Selected Industry Companies Table */}
          <div className="flex-1 min-w-0 flex flex-col min-h-0 bg-white dark:bg-slate-900">
            {!industryDetail && !isLoadingIndustry && !industryError ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div className="w-10 h-10 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                  <Compass className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Select an Industry to Inspect Listed Peers
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pick any Screener.in industry on the left (or paste a Screener{' '}
                    <code className="font-mono">/market/...</code> link) to sort and filter
                    companies by CMP, P/E, Market Cap, Quarterly Sales/Profit growth, and ROCE.
                  </p>
                </div>
              </div>
            ) : isLoadingIndustry ? (
              <div className="flex-1 p-4 space-y-2.5">
                <div className="h-5 w-56 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                <div className="h-8 w-full bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-8 w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse"
                  />
                ))}
              </div>
            ) : industryError ? (
              <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-3">
                <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
                <p className="text-xs text-red-700 dark:text-red-300 max-w-md">{industryError}</p>
                <div className="flex items-center gap-2">
                  {selectedIndustryPath && (
                    <button
                      type="button"
                      onClick={() => void loadIndustry(selectedIndustryPath, 1, true)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      Retry Industry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => htmlFileInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                  >
                    Upload Saved HTML Instead
                  </button>
                </div>
              </div>
            ) : industryDetail ? (
              <>
                {/* Compact Industry Header + Toolbar */}
                <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {industryDetail.industryName}
                      </h3>
                      <span
                        className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0"
                        data-testid="market-shown-count"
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
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          <span>Screener.in</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void loadIndustry(industryDetail.industryPath, industryDetail.page, true)
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer"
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
                          onChange={(e) => setCompanySearch(e.target.value)}
                          placeholder="Company / ticker..."
                          data-testid="market-company-search"
                          className="h-7 w-36 pl-6 pr-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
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
                            onClick={() => setMinMcap(opt.val)}
                            className={`px-1.5 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                              minMcap === opt.val
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer select-none px-1">
                        <input
                          type="checkbox"
                          checked={nseOnly}
                          onChange={(e) => setNseOnly(e.target.checked)}
                          className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                        />
                        <span>NSE only</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => setShowColumnFilters((v) => !v)}
                        data-testid="toggle-column-filters-btn"
                        aria-expanded={showColumnFilters}
                        className={`inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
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
                          onClick={handleResetAllFilters}
                          data-testid="reset-column-filters-btn"
                          className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => selectTopVisible(5)}
                        data-testid="market-select-top-5"
                        title="Add the top 5 rows from the current sorted & filtered list"
                        className="px-2 py-1 text-[11px] font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded cursor-pointer"
                      >
                        + Top 5
                      </button>
                      <button
                        type="button"
                        onClick={() => selectTopVisible(10)}
                        data-testid="market-select-top-10"
                        title="Add the top 10 rows from the current sorted & filtered list"
                        className="px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer"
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
                            onClick={() => handleClearColumnRange(chip.key)}
                            aria-label={`Remove ${chip.label} filter`}
                            className="text-blue-500 hover:text-blue-900 dark:hover:text-blue-100 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sortable & Filterable Company Table */}
                <div className="flex-1 overflow-auto">
                  <table
                    className="w-full text-xs border-collapse"
                    data-testid="market-companies-table"
                  >
                    <thead className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="sticky left-0 z-30 bg-slate-50 dark:bg-slate-800 w-9 min-w-[36px] px-2 py-2 text-center font-semibold">
                          Pick
                        </th>
                        <th
                          className="sticky left-9 z-30 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 px-2.5 py-2 text-left font-semibold min-w-[155px] max-w-[190px]"
                          aria-sort={
                            companySort?.column === 'name'
                              ? companySort.direction === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleSort('name')}
                              data-testid="sort-col-name"
                              className={`group inline-flex items-center gap-1 uppercase font-semibold cursor-pointer hover:text-slate-900 dark:hover:text-slate-100 ${
                                companySort?.column === 'name'
                                  ? 'text-blue-700 dark:text-blue-400'
                                  : ''
                              }`}
                            >
                              <span>Company</span>
                              {renderSortIcon('name')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenFilterForColumn('name')}
                              title="Filter by company name or ticker"
                              aria-label="Filter by company name or ticker"
                              className={`p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer ${
                                companySearch.trim()
                                  ? 'text-blue-700 dark:text-blue-400'
                                  : 'opacity-45 hover:opacity-100'
                              }`}
                            >
                              <Filter className="w-2.5 h-2.5" aria-hidden="true" />
                            </button>
                          </div>
                        </th>

                        {MARKET_NUMERIC_COLUMNS.map((col) => {
                          const isSorted = companySort?.column === col.key;
                          const isFiltered = hasActiveRangeFilter(columnRanges[col.key]);
                          return (
                            <th
                              key={col.key}
                              className="px-1.5 py-2 text-right font-semibold whitespace-nowrap"
                              aria-sort={
                                isSorted
                                  ? companySort?.direction === 'asc'
                                    ? 'ascending'
                                    : 'descending'
                                  : 'none'
                              }
                            >
                              <div className="inline-flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleSort(col.key)}
                                  data-testid={`sort-col-${col.key}`}
                                  className={`group inline-flex items-center gap-0.5 uppercase font-semibold cursor-pointer hover:text-slate-900 dark:hover:text-slate-100 ${
                                    isSorted ? 'text-blue-700 dark:text-blue-400' : ''
                                  }`}
                                >
                                  <span>{col.label}</span>
                                  {renderSortIcon(col.key)}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenFilterForColumn(col.key)}
                                  data-testid={`filter-trigger-${col.key}`}
                                  title={`Filter ${col.label} (min / max)`}
                                  aria-label={`Filter ${col.label}`}
                                  className={`p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer ${
                                    isFiltered
                                      ? 'text-blue-700 dark:text-blue-400'
                                      : 'opacity-45 hover:opacity-100'
                                  }`}
                                >
                                  <Filter className="w-2.5 h-2.5" aria-hidden="true" />
                                </button>
                              </div>
                            </th>
                          );
                        })}
                      </tr>

                      {/* Collapsible Per-Column Inline Filter Row */}
                      {showColumnFilters && (
                        <tr
                          className="bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 normal-case tracking-normal"
                          data-testid="market-column-filter-row"
                        >
                          <td className="sticky left-0 z-30 bg-slate-100 dark:bg-slate-900 px-2 py-1.5 text-center text-[10px] font-semibold text-slate-400">
                            <Filter className="w-3 h-3 mx-auto" aria-hidden="true" />
                          </td>
                          <td className="sticky left-9 z-30 bg-slate-100 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700 px-2 py-1.5">
                            <input
                              type="text"
                              value={companySearch}
                              onChange={(e) => setCompanySearch(e.target.value)}
                              autoFocus={focusedFilterCol === 'name'}
                              placeholder="Name / ticker..."
                              data-testid="col-filter-name"
                              className="w-full h-6 px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
                            />
                          </td>
                          {MARKET_NUMERIC_COLUMNS.map((col) => {
                            const range = columnRanges[col.key] ?? {};
                            return (
                              <td key={col.key} className="px-1 py-1.5">
                                <div className="flex flex-col gap-1 min-w-[54px]">
                                  <input
                                    type="number"
                                    step="any"
                                    value={range.min ?? ''}
                                    onChange={(e) =>
                                      handleRangeChange(col.key, 'min', e.target.value)
                                    }
                                    autoFocus={focusedFilterCol === col.key}
                                    placeholder="Min"
                                    aria-label={`Minimum ${col.label}`}
                                    data-testid={`col-filter-${col.key}-min`}
                                    className="w-full h-5 px-1 text-[11px] font-mono text-right bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  />
                                  <input
                                    type="number"
                                    step="any"
                                    value={range.max ?? ''}
                                    onChange={(e) =>
                                      handleRangeChange(col.key, 'max', e.target.value)
                                    }
                                    placeholder="Max"
                                    aria-label={`Maximum ${col.label}`}
                                    data-testid={`col-filter-${col.key}-max`}
                                    className="w-full h-5 px-1 text-[11px] font-mono text-right bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                  />
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      )}
                    </thead>

                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredCompanies.length === 0 ? (
                        <tr>
                          <td
                            colSpan={10}
                            className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                          >
                            No companies match the active column filters.{' '}
                            <button
                              type="button"
                              onClick={handleResetAllFilters}
                              className="font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              Reset all filters
                            </button>
                          </td>
                        </tr>
                      ) : (
                        filteredCompanies.map((comp) => {
                          const isSelected = selectedTickerSet.has(comp.ticker);
                          const cachedPeer = cachedPeersByTicker[comp.ticker];
                          const stickyRowBg = isSelected
                            ? 'bg-blue-50 dark:bg-blue-950'
                            : 'bg-white dark:bg-slate-900 group-hover/row:bg-slate-50 dark:group-hover/row:bg-slate-800/90';
                          return (
                            <tr
                              key={comp.ticker}
                              onClick={() => toggleCompany(comp)}
                              data-testid={`market-company-row-${comp.ticker}`}
                              className={`group/row cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-blue-50/70 dark:bg-blue-950/40'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <td
                                className={`sticky left-0 z-10 px-2 py-1.5 text-center transition-colors ${stickyRowBg}`}
                              >
                                <span
                                  className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border transition-colors ${
                                    isSelected
                                      ? 'bg-blue-700 border-blue-700 text-white'
                                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3 h-3" aria-hidden="true" />}
                                </span>
                              </td>
                              <td
                                className={`sticky left-9 z-10 border-r border-slate-200/80 dark:border-slate-800 px-2.5 py-1.5 max-w-[190px] transition-colors ${stickyRowBg}`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                    {comp.name}
                                  </span>
                                  {cachedPeer && (
                                    <span
                                      title={`Cached locally on ${formatFetchDateShort(cachedPeer.fetchedAt)}`}
                                      className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1 py-0.2 rounded-xs shrink-0"
                                    >
                                      Cached
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                  {comp.ticker}
                                  {comp.isBseNumericCode ? ' · BSE' : ''}
                                </div>
                              </td>
                              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                {formatNum(comp.cmp, 1)}
                              </td>
                              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {formatNum(comp.pe, 1)}
                              </td>
                              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                                {formatCrCompact(comp.marketCapCr)}
                              </td>
                              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {formatCrCompact(comp.salesQtrCr)}
                              </td>
                              <td
                                className={`px-1.5 py-1.5 text-right font-mono tabular-nums ${
                                  comp.qtrSalesVarPct !== null && comp.qtrSalesVarPct > 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : comp.qtrSalesVarPct !== null && comp.qtrSalesVarPct < 0
                                      ? 'text-red-700 dark:text-red-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {formatPct(comp.qtrSalesVarPct)}
                              </td>
                              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {formatCrCompact(comp.npQtrCr)}
                              </td>
                              <td
                                className={`px-1.5 py-1.5 text-right font-mono tabular-nums ${
                                  comp.qtrProfitVarPct !== null && comp.qtrProfitVarPct > 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : comp.qtrProfitVarPct !== null && comp.qtrProfitVarPct < 0
                                      ? 'text-red-700 dark:text-red-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {formatPct(comp.qtrProfitVarPct)}
                              </td>
                              <td className="px-1.5 py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                                {comp.rocePct !== null ? `${comp.rocePct.toFixed(1)}%` : '—'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar if Industry Spans Multiple Pages */}
                {industryDetail.totalPages > 1 && (
                  <div className="px-3.5 py-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 shrink-0 bg-slate-50/70 dark:bg-slate-900">
                    <span>
                      Page {industryDetail.page} of {industryDetail.totalPages} (sorting &amp;
                      filtering apply to the current page)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={industryDetail.page <= 1}
                        onClick={() =>
                          void loadIndustry(
                            industryDetail.industryPath,
                            industryDetail.page - 1,
                            false,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        disabled={industryDetail.page >= industryDetail.totalPages}
                        onClick={() =>
                          void loadIndustry(
                            industryDetail.industryPath,
                            industryDetail.page + 1,
                            false,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>

        {/* Compact Sticky Bottom Cross-Industry Selection & Save Tray */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 space-y-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
              data-testid="market-tray-count"
            >
              Selected Peers ({selectedPeers.length}/{MAX_PEERS}):
            </span>
            {selectedPeers.length === 0 ? (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click rows across one or more industries to build your peer list.
              </span>
            ) : (
              selectedPeers.map((chip) => (
                <span
                  key={chip.ticker}
                  className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 text-[11px] font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100"
                >
                  <span>{chip.ticker}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPeers((prev) => prev.filter((p) => p.ticker !== chip.ticker))
                    }
                    aria-label={`Remove ${chip.ticker} from selection`}
                    className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            )}
            {selectedPeers.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedPeers([])}
                className="text-[11px] font-medium text-slate-500 hover:text-red-700 dark:hover:text-red-400 px-1.5 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {trayError && (
            <div className="text-xs text-red-700 dark:text-red-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{trayError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={listName}
              onChange={(e) => {
                setListName(e.target.value);
                setHasEditedListName(true);
              }}
              placeholder="Peer list name (e.g. 2/3 Wheelers Core)"
              data-testid="market-list-name-input"
              className="h-8 flex-1 min-w-[180px] px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional study thesis / notes"
              className="h-8 flex-1 min-w-[160px] px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={selectedPeers.length === 0}
                onClick={() => handleSave(false)}
                data-testid="market-save-list-only-btn"
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save List Only</span>
              </button>
              <button
                type="button"
                disabled={selectedPeers.length === 0}
                onClick={() => handleSave(true)}
                data-testid="market-save-and-open-btn"
                className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save &amp; Open Study</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
