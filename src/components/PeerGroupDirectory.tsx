import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Compass,
  Copy,
  DownloadCloud,
  EyeOff,
  Globe,
  LayoutGrid,
  List as ListIcon,
  Loader2,
  Lock,
  LogIn,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  PeerFetchProgressState,
  SavedPeerList,
} from '../types/financial.ts';
import { formatFetchDateShort, formatLocalSaveTimestamp } from '../utils/localWorkspaceDb.ts';
import {
  ALPHABET_BUCKETS,
  type AlphabetBucket,
  type PeerListCacheStatusFilter,
  type PeerListSortKey,
  type PeerListTableSortColumn,
  type PeerListViewMode,
  type PeerListWithStats,
  getNextTableColumnSort,
  getTableColumnSortDirection,
  queryPeerLists,
} from '../utils/peerListCatalog.ts';
import {
  canModifyPeerList,
  isAdminManagedPeerList,
} from '../utils/peerListPermissions.ts';

const VIEW_MODE_STORAGE_KEY = 'equitypeerpace_peer_dir_view_v1';
const PAGE_SIZE_OPTIONS = [30, 60, 100] as const;
const DEFAULT_PAGE_SIZE = 30;

interface PeerGroupDirectoryProps {
  mode: 'my' | 'public';
  lists: SavedPeerList[];
  isLoaded?: boolean;
  isSignedIn: boolean;
  isAdminAuthenticated?: boolean;
  currentUserId: string | null;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  cloningListId?: string | null;
  fetchProgress?: PeerFetchProgressState;
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onFetchPeerList?: (params: {
    tickers: string[];
    listId?: string | null;
    listName?: string | null;
  }) => void;
  onRefetchPeerList?: (params: {
    tickers: string[];
    listId?: string | null;
    listName?: string | null;
  }) => void;
  onStopFetching?: () => void;
  onUpdatePeerList?: (list: SavedPeerList) => void;
  onEditPeerList?: (list: SavedPeerList) => void;
  onCopyAndCustomizeList?: (list: SavedPeerList) => void;
  onDeletePeerList?: (id: string) => void;
  onDuplicatePeerList?: (id: string) => void;
  onTogglePinPeerList?: (id: string) => void;
  onClonePublicPeerList?: (list: SavedPeerList) => Promise<void>;
  onOpenScreenerMarket: () => void;
  onCreatePeerListClick?: () => void;
  onSignInWithGoogle: () => void;
}

function readStoredViewMode(): PeerListViewMode | null {
  try {
    const val = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (val === 'directory' || val === 'cards') return val;
  } catch {
    // ignore storage errors
  }
  return null;
}

function formatUpdatedTooltip(entry: PeerListWithStats): string {
  const parts: string[] = [];
  if (entry.latestStockFetchedAt) {
    parts.push(`Latest stock fetch: ${formatFetchDateShort(entry.latestStockFetchedAt)}`);
    if (
      entry.oldestStockFetchedAt &&
      entry.oldestStockFetchedAt !== entry.latestStockFetchedAt
    ) {
      parts.push(`Oldest cached stock: ${formatFetchDateShort(entry.oldestStockFetchedAt)}`);
    }
  }
  if (entry.list.updatedAt) {
    parts.push(`List saved: ${formatFetchDateShort(entry.list.updatedAt)}`);
  }
  return parts.join(' · ');
}

export function PeerGroupDirectory({
  mode,
  lists,
  isLoaded = true,
  isSignedIn,
  isAdminAuthenticated = false,
  currentUserId,
  cachedPeersByTicker,
  cloningListId = null,
  fetchProgress,
  onOpenStudyList,
  onFetchPeerList,
  onRefetchPeerList,
  onStopFetching,
  onUpdatePeerList,
  onEditPeerList,
  onCopyAndCustomizeList,
  onDeletePeerList,
  onDuplicatePeerList,
  onTogglePinPeerList,
  onClonePublicPeerList,
  onOpenScreenerMarket,
  onCreatePeerListClick,
  onSignInWithGoogle,
}: PeerGroupDirectoryProps) {
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState<'all' | 'public' | 'private'>('all');
  const [selectedSector, setSelectedSector] = useState<string>('all');
  const [sectorRailSearch, setSectorRailSearch] = useState('');
  const [cacheStatus, setCacheStatus] = useState<PeerListCacheStatusFilter>('all');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [startsWithLetter, setStartsWithLetter] = useState<AlphabetBucket | null>(null);
  const [sortBy, setSortBy] = useState<PeerListSortKey>('pinned_recent');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [explicitViewMode, setExplicitViewMode] = useState<PeerListViewMode | null>(() =>
    typeof window !== 'undefined' ? readStoredViewMode() : null,
  );
  const viewMode: PeerListViewMode =
    explicitViewMode ?? (lists.length >= 10 ? 'directory' : 'cards');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const directoryTopRef = useRef<HTMLDivElement | null>(null);

  // Press "/" anywhere outside an input to focus peer group search immediately
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Reset pagination whenever filters or mode change
  useEffect(() => {
    setPage(1);
  }, [mode, search, visibility, selectedSector, cacheStatus, pinnedOnly, startsWithLetter, sortBy, pageSize]);

  // Reset tab-specific filters when switching between My Lists and Public Gallery
  useEffect(() => {
    setSelectedSector('all');
    setSectorRailSearch('');
    setVisibility('all');
    setCacheStatus('all');
    setPinnedOnly(false);
    setStartsWithLetter(null);
    setConfirmDeleteId(null);
  }, [mode]);

  const handleSetViewMode = (next: PeerListViewMode) => {
    setExplicitViewMode(next);
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const queryResult = useMemo(
    () =>
      queryPeerLists(lists, cachedPeersByTicker, {
        search,
        visibility: mode === 'my' ? visibility : 'all',
        sector: selectedSector,
        cacheStatus,
        pinnedOnly: mode === 'my' ? pinnedOnly : false,
        startsWithLetter,
        sortBy,
        page,
        pageSize,
      }),
    [
      lists,
      cachedPeersByTicker,
      search,
      mode,
      visibility,
      selectedSector,
      cacheStatus,
      pinnedOnly,
      startsWithLetter,
      sortBy,
      page,
      pageSize,
    ],
  );

  // If the selected sector disappeared after another filter changed, fall back cleanly to 'all'
  useEffect(() => {
    if (
      selectedSector !== 'all' &&
      !queryResult.sectorFacets.some((f) => f.key === selectedSector)
    ) {
      setSelectedSector('all');
    }
  }, [selectedSector, queryResult.sectorFacets]);

  const goToPage = (targetPage: number) => {
    const clamped = Math.max(1, Math.min(queryResult.totalPages, Math.floor(targetPage)));
    setPage(clamped);
    if (directoryTopRef.current) {
      const rect = directoryTopRef.current.getBoundingClientRect();
      if (rect.top < 0) {
        directoryTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const visibleSectorFacets = useMemo(() => {
    const q = sectorRailSearch.trim().toLowerCase();
    if (!q) return queryResult.sectorFacets;
    return queryResult.sectorFacets.filter((f) => f.label.toLowerCase().includes(q));
  }, [queryResult.sectorFacets, sectorRailSearch]);

  const hasActiveFilters = Boolean(
    search.trim() ||
      (mode === 'my' && visibility !== 'all') ||
      selectedSector !== 'all' ||
      cacheStatus !== 'all' ||
      (mode === 'my' && pinnedOnly) ||
      startsWithLetter !== null,
  );

  const resetAllFilters = () => {
    setSearch('');
    setVisibility('all');
    setSelectedSector('all');
    setSectorRailSearch('');
    setCacheStatus('all');
    setPinnedOnly(false);
    setStartsWithLetter(null);
    setPage(1);
  };

  const showSectorRail = lists.length > 0 && queryResult.sectorFacets.length > 1;
  const showAlphabetBar = lists.length > 12;
  const showPaginationBar =
    queryResult.filteredCount > 0 && (queryResult.totalPages > 1 || lists.length > 12);

  if (mode === 'public' && !isLoaded) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-6 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-blue-700 dark:text-blue-400" />
        <span>Loading Public Community Gallery from Firestore…</span>
      </div>
    );
  }

  if (lists.length === 0) {
    return mode === 'my' ? (
      <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p
            id="saved-lists-heading"
            className="text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            No custom peer lists saved yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Browse ~188 Screener.in industries, create a manual list, clone from the Public Gallery,
            or save a starter template below.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenScreenerMarket}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Browse Screener Market</span>
          </button>
          {onCreatePeerListClick && (
            <button
              type="button"
              onClick={onCreatePeerListClick}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create Manually</span>
            </button>
          )}
        </div>
      </div>
    ) : (
      <div
        data-testid="public-gallery-empty"
        className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No public community peer lists published yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sign in with Google and save any peer list as Public (default) to share it with the
            community.
          </p>
        </div>
        {!isSignedIn && (
          <button
            type="button"
            onClick={onSignInWithGoogle}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer shrink-0 whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign in to Publish</span>
          </button>
        )}
      </div>
    );
  }

  const isAnyFetchActive = Boolean(fetchProgress?.active);

  const triggerFetchList = (list: SavedPeerList) => {
    if (onFetchPeerList) {
      onFetchPeerList({
        tickers: list.tickers,
        listId: list.id,
        listName: list.name,
      });
    } else {
      onOpenStudyList({
        tickers: list.tickers,
        listId: list.id,
        mode: 'fetch-missing',
      });
    }
  };

  const openListPrimary = (entry: PeerListWithStats) => {
    const { list, stats } = entry;
    if (stats.cachedCount > 0) {
      onOpenStudyList({
        tickers: list.tickers,
        listId: list.id,
        mode: 'cached-only',
      });
      return;
    }
    triggerFetchList(list);
  };

  const handleTableColumnSort = (column: PeerListTableSortColumn) => {
    setSortBy((prev) => getNextTableColumnSort(prev, column));
  };

  const renderSortIcon = (column: PeerListTableSortColumn) => {
    const dir = getTableColumnSortDirection(sortBy, column);
    if (dir === 'asc') {
      return <ArrowUp className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />;
    }
    if (dir === 'desc') {
      return <ArrowDown className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />;
    }
    return <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" aria-hidden="true" />;
  };

  const getAriaSort = (column: PeerListTableSortColumn): 'ascending' | 'descending' | 'none' => {
    const dir = getTableColumnSortDirection(sortBy, column);
    if (dir === 'asc') return 'ascending';
    if (dir === 'desc') return 'descending';
    return 'none';
  };

  return (
    <div
      ref={directoryTopRef}
      data-testid="peer-group-directory"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
    >
      {/* Unified Search, Sort, View & Filter Toolbar */}
      <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        {/* Row 1: Search Input + Sort + View Mode */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-testid="gallery-search-input"
              aria-label="Search peer groups by name, sector, ticker, or company"
              placeholder={
                mode === 'my'
                  ? `Search ${lists.length} peer groups by name, sector, ticker, or company… (press /)`
                  : `Search ${lists.length} public lists by name, author, sector, or ticker… (press /)`
              }
              className="w-full h-9 pl-8.5 pr-8 text-xs bg-slate-50 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear peer group search"
                className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 absolute right-1.5 top-1/2 -translate-y-1/2 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile Sector Picker */}
            {showSectorRail && (
              <label className="lg:hidden flex-1 sm:flex-none">
                <span className="sr-only">Filter by sector</span>
                <select
                  value={selectedSector}
                  onChange={(e) => setSelectedSector(e.target.value)}
                  data-testid="mobile-sector-select"
                  className="h-9 w-full sm:w-40 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="all">All Sectors ({queryResult.sectorFacets.length})</option>
                  {queryResult.sectorFacets.map((facet) => (
                    <option key={facet.key} value={facet.key}>
                      {facet.label} ({facet.count})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="shrink-0">
              <span className="sr-only">Sort peer groups</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as PeerListSortKey)}
                data-testid="directory-sort-select"
                className="h-9 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
              >
                <option value="pinned_recent">Sort: Pinned &amp; Recent</option>
                <option value="name_asc">Sort: Name (A → Z)</option>
                <option value="name_desc">Sort: Name (Z → A)</option>
                <option value="size_desc">Sort: Stocks (Most → Fewest)</option>
                <option value="size_asc">Sort: Stocks (Fewest → Most)</option>
                <option value="cached_desc">Sort: Cache (Most Cached)</option>
                <option value="cached_asc">Sort: Cache (Least Cached)</option>
                <option value="updated_desc">Sort: Updated (Newest)</option>
                <option value="updated_asc">Sort: Updated (Oldest)</option>
                <option value="sector_asc">Sort: Sector (A → Z)</option>
                <option value="sector_desc">Sort: Sector (Z → A)</option>
              </select>
            </label>

            <div
              role="group"
              aria-label="Peer group view mode"
              className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('directory')}
                aria-pressed={viewMode === 'directory'}
                data-testid="view-mode-directory"
                title="Compact directory table (best for 10–500+ peer groups)"
                className={`inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'directory'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Table</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                data-testid="view-mode-cards"
                title="Visual card grid (paginated)"
                className={`inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Cards</span>
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Quick Readiness, Pinned, Visibility Filters & Live Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter by cache readiness"
              className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden bg-white dark:bg-slate-900 text-[11px] font-medium"
            >
              {(
                [
                  { id: 'all', label: 'All', count: lists.length },
                  { id: 'ready', label: 'Ready Instant', count: queryResult.readyCount },
                  { id: 'partial', label: 'Partial', count: queryResult.partialCount },
                  { id: 'uncached', label: 'Uncached', count: queryResult.uncachedCount },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCacheStatus(item.id)}
                  data-testid={`cache-filter-${item.id}`}
                  aria-pressed={cacheStatus === item.id}
                  className={`px-2.5 h-7 inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    cacheStatus === item.id
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-mono tabular-nums opacity-75">{item.count}</span>
                </button>
              ))}
            </div>

            {mode === 'my' && queryResult.pinnedCount > 0 && (
              <button
                type="button"
                onClick={() => setPinnedOnly((v) => !v)}
                aria-pressed={pinnedOnly}
                data-testid="filter-pinned-only"
                className={`inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  pinnedOnly
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-800 dark:text-blue-200 font-semibold'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Pin className="w-3 h-3" aria-hidden="true" />
                <span>Pinned</span>
                <span className="font-mono tabular-nums opacity-75">{queryResult.pinnedCount}</span>
              </button>
            )}

            {mode === 'my' && (
              <div
                role="group"
                aria-label="Filter by visibility"
                className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden bg-white dark:bg-slate-900 text-[11px] font-medium"
              >
                {(['all', 'public', 'private'] as const).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setVisibility(vis)}
                    aria-pressed={visibility === vis}
                    className={`px-2.5 h-7 capitalize cursor-pointer transition-colors whitespace-nowrap ${
                      visibility === vis
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {vis}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums" data-testid="directory-result-summary">
              {queryResult.filteredCount === 0
                ? '0 matching groups'
                : `Showing ${queryResult.startIndex}–${queryResult.endIndex} of ${queryResult.filteredCount}${
                    queryResult.filteredCount !== queryResult.totalCount
                      ? ` (${queryResult.totalCount} total)`
                      : ''
                  }`}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                data-testid="reset-directory-filters"
                className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* A–Z Quick Jump Strip (activated cleanly for large peer catalogs > 12 groups) */}
      {showAlphabetBar && (
        <div
          role="group"
          aria-label="Jump to peer group by starting letter"
          data-testid="alphabet-jump-bar"
          className="px-3.5 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center gap-0.5 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setStartsWithLetter(null)}
            aria-pressed={startsWithLetter === null}
            className={`h-6 px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer shrink-0 ${
              startsWithLetter === null
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            All
          </button>
          {ALPHABET_BUCKETS.map((letter) => {
            const count = queryResult.alphabetCounts[letter] ?? 0;
            const isActive = startsWithLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                disabled={count === 0 && !isActive}
                onClick={() => setStartsWithLetter(isActive ? null : letter)}
                aria-pressed={isActive}
                title={
                  count > 0
                    ? `${letter} — ${count} ${count === 1 ? 'peer group' : 'peer groups'}`
                    : `No peer groups starting with ${letter}`
                }
                className={`w-6 h-6 text-[11px] font-mono font-semibold rounded transition-colors shrink-0 ${
                  isActive
                    ? 'bg-blue-700 dark:bg-blue-600 text-white cursor-pointer'
                    : count > 0
                      ? 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer'
                      : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Split Workspace: Left Sector Facet Sidebar (desktop) + Paginated Directory/Cards */}
      <div className={showSectorRail ? 'grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)]' : ''}>
        {/* Left Sector Rail (Desktop) */}
        {showSectorRail && (
          <aside
            aria-label="Filter peer groups by sector"
            data-testid="sector-facet-rail"
            className="hidden lg:flex flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30"
          >
            <div className="px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <span>Sectors</span>
                <span className="font-mono tabular-nums">{queryResult.sectorFacets.length}</span>
              </div>
              {queryResult.sectorFacets.length > 8 && (
                <div className="relative">
                  <Search
                    className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={sectorRailSearch}
                    onChange={(e) => setSectorRailSearch(e.target.value)}
                    aria-label="Filter sectors list"
                    placeholder="Filter sectors…"
                    className="w-full h-7 pl-6.5 pr-6 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                  {sectorRailSearch && (
                    <button
                      type="button"
                      onClick={() => setSectorRailSearch('')}
                      aria-label="Clear sector filter"
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <nav className="p-1.5 space-y-0.5 max-h-[560px] overflow-y-auto">
              <button
                type="button"
                onClick={() => setSelectedSector('all')}
                data-testid="sector-facet-all"
                aria-current={selectedSector === 'all' ? 'true' : undefined}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded transition-colors cursor-pointer ${
                  selectedSector === 'all'
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="truncate">All Sectors</span>
                <span className="font-mono tabular-nums text-[11px] opacity-75 shrink-0">
                  {queryResult.sectorFacets.reduce((acc, f) => acc + f.count, 0)}
                </span>
              </button>

              {visibleSectorFacets.map((facet) => {
                const isSelected = selectedSector === facet.key;
                return (
                  <button
                    key={facet.key}
                    type="button"
                    onClick={() => setSelectedSector(isSelected ? 'all' : facet.key)}
                    data-testid={`sector-facet-${facet.key}`}
                    aria-current={isSelected ? 'true' : undefined}
                    title={`${facet.label} — ${facet.count} groups (${facet.readyCount} ready instant)`}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="truncate text-left">{facet.label}</span>
                    <span className="font-mono tabular-nums text-[11px] opacity-75 shrink-0">
                      {facet.count}
                    </span>
                  </button>
                );
              })}

              {visibleSectorFacets.length === 0 && (
                <p className="px-2.5 py-3 text-[11px] text-slate-400 dark:text-slate-500">
                  No sectors match “{sectorRailSearch}”
                </p>
              )}
            </nav>
          </aside>
        )}

        {/* Right Primary Content Area */}
        <div className="min-w-0 flex flex-col justify-between">
          {queryResult.filteredCount === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No peer groups match your current filters
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try broadening your search, switching sectors, or clearing readiness filters.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 h-8 px-3 mt-1 text-xs font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-md hover:bg-blue-100 dark:hover:bg-blue-950 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset All Filters</span>
              </button>
            </div>
          ) : viewMode === 'directory' ? (
            /* COMPACT DIRECTORY TABLE VIEW */
            <div
              className="overflow-x-auto max-h-[560px] overflow-y-auto"
              data-testid="peer-directory-table-wrap"
            >
              <table className="w-full text-xs border-collapse" data-testid="peer-directory-table">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2 text-left" aria-sort={getAriaSort('name')}>
                      <button
                        type="button"
                        onClick={() => handleTableColumnSort('name')}
                        data-testid="sort-col-name"
                        className={`inline-flex items-center gap-1 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors ${
                          getTableColumnSortDirection(sortBy, 'name')
                            ? 'text-blue-700 dark:text-blue-400'
                            : ''
                        }`}
                      >
                        <span>Peer Group</span>
                        {renderSortIcon('name')}
                      </button>
                    </th>
                    <th className="px-3 py-2 text-left" aria-sort={getAriaSort('tickers')}>
                      <button
                        type="button"
                        onClick={() => handleTableColumnSort('tickers')}
                        data-testid="sort-col-tickers"
                        className={`inline-flex items-center gap-1 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors ${
                          getTableColumnSortDirection(sortBy, 'tickers')
                            ? 'text-blue-700 dark:text-blue-400'
                            : ''
                        }`}
                      >
                        <span>Tickers</span>
                        {renderSortIcon('tickers')}
                      </button>
                    </th>
                    <th
                      className="px-3 py-2 text-right whitespace-nowrap"
                      aria-sort={getAriaSort('cache')}
                    >
                      <button
                        type="button"
                        onClick={() => handleTableColumnSort('cache')}
                        data-testid="sort-col-cache"
                        className={`inline-flex items-center justify-end gap-1 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors ${
                          getTableColumnSortDirection(sortBy, 'cache')
                            ? 'text-blue-700 dark:text-blue-400'
                            : ''
                        }`}
                      >
                        <span>Cache</span>
                        {renderSortIcon('cache')}
                      </button>
                    </th>
                    <th
                      className="px-3 py-2 text-right whitespace-nowrap hidden xl:table-cell"
                      aria-sort={getAriaSort('updated')}
                    >
                      <button
                        type="button"
                        onClick={() => handleTableColumnSort('updated')}
                        data-testid="sort-col-updated"
                        className={`inline-flex items-center justify-end gap-1 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors ${
                          getTableColumnSortDirection(sortBy, 'updated')
                            ? 'text-blue-700 dark:text-blue-400'
                            : ''
                        }`}
                      >
                        <span>Updated</span>
                        {renderSortIcon('updated')}
                      </button>
                    </th>
                    <th className="px-3.5 py-2 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {queryResult.items.map((entry) => {
                    const { list, stats } = entry;
                    const isDeleting = confirmDeleteId === list.id;
                    const isOwnList = Boolean(currentUserId && list.ownerId === currentUserId);
                    const isCloning = cloningListId === list.id;
                    const isThisListFetching = Boolean(
                      fetchProgress?.active && fetchProgress.listId === list.id,
                    );
                    const fetchPct =
                      isThisListFetching && fetchProgress && fetchProgress.total > 0
                        ? Math.max(
                            0,
                            Math.min(
                              100,
                              Math.round((fetchProgress.completed / fetchProgress.total) * 100),
                            ),
                          )
                        : 0;
                    const fetchScaleX =
                      isThisListFetching && fetchProgress && fetchProgress.total > 0
                        ? Math.max(0.06, Math.min(1, fetchProgress.completed / fetchProgress.total))
                        : 0.06;
                    const visibleTickers = list.tickers.slice(0, 5);
                    const hiddenTickerCount = Math.max(0, list.tickers.length - visibleTickers.length);
                    const isAdminList = isAdminManagedPeerList(list);
                    const canModify =
                      mode === 'my' &&
                      canModifyPeerList(list, { isAdminAuthenticated, currentUserId });

                    return (
                      <tr
                        key={list.id}
                        data-testid={
                          mode === 'my'
                            ? `saved-list-row-${list.id}`
                            : `public-list-row-${list.id}`
                        }
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* Column 1: Peer Group Name + Quiet Unboxed Metadata */}
                        <td className="px-3.5 py-2.5 align-middle max-w-[300px]">
                          <div className="flex items-start gap-2 min-w-0">
                            {canModify && onTogglePinPeerList ? (
                                  <button
                                    type="button"
                                    onClick={() => onTogglePinPeerList(list.id)}
                                    aria-label={
                                      list.pinned ? `Unpin ${list.name}` : `Pin ${list.name}`
                                    }
                                    title={list.pinned ? 'Unpin list' : 'Pin list to top'}
                                    className={`mt-0.5 p-0.5 rounded cursor-pointer shrink-0 transition-colors ${
                                      list.pinned
                                        ? 'text-blue-700 dark:text-blue-400'
                                        : 'text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300'
                                    }`}
                                  >
                                    {list.pinned ? (
                                      <Pin className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                                    ) : (
                                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                ) : mode === 'my' && isAdminList ? (
                                  <span
                                    title="Admin curated list (read-only) — use Copy & Edit to save a custom peer list"
                                    className="mt-0.5 p-0.5 text-slate-400 dark:text-slate-500 shrink-0"
                                  >
                                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                  </span>
                                ) : null}

                                <div className="min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() => openListPrimary(entry)}
                                    className="text-left font-display text-[13px] font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 truncate block max-w-full cursor-pointer"
                                  >
                                    {list.name}
                                  </button>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap leading-tight mt-0.5">
                                    {mode === 'my' && isAdminList && !isAdminAuthenticated && (
                                      <>
                                        <span
                                          data-testid={`admin-readonly-tag-${list.id}`}
                                          className="font-medium text-slate-600 dark:text-slate-300"
                                        >
                                          Admin · Read-only
                                        </span>
                                        <span aria-hidden="true">·</span>
                                      </>
                                    )}
                                    {mode === 'public' && (
                                      <>
                                        <span>by {list.ownerName || 'Community Member'}</span>
                                        <span aria-hidden="true">·</span>
                                      </>
                                    )}
                                    <span>{entry.normalizedSectorLabel}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {list.tickers.length}{' '}
                                      {list.tickers.length === 1 ? 'stock' : 'stocks'}
                                    </span>
                                    {mode === 'my' && list.visibility === 'private' && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>Private</span>
                                      </>
                                    )}
                                    {mode === 'public' && isOwnList && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-blue-700 dark:text-blue-400 font-medium">
                                          Yours
                                        </span>
                                      </>
                                    )}
                                    {(list.cloneCount ?? 0) > 0 && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">
                                          {list.cloneCount}{' '}
                                          {list.cloneCount === 1 ? 'clone' : 'clones'}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  {list.notes && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                      {list.notes}
                                    </p>
                                  )}
                                </div>
                              </div>
                        </td>

                        {/* Column 2: Clean Monospace Ticker List (Zero Pill Explosion) */}
                        <td className="px-3 py-2.5 align-middle max-w-[320px]">
                          <div
                            className="font-mono text-[11px] leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
                            title={list.tickers.join(', ')}
                          >
                            {visibleTickers.map((ticker, idx) => {
                              const cached = cachedPeersByTicker[ticker];
                              return (
                                <span key={ticker} className="inline-flex items-center gap-1">
                                  {idx > 0 && (
                                    <span
                                      aria-hidden="true"
                                      className="text-slate-300 dark:text-slate-700 select-none"
                                    >
                                      ·
                                    </span>
                                  )}
                                  <span
                                    title={
                                      cached
                                        ? `${cached.companyName} · Cached ${formatFetchDateShort(cached.fetchedAt)}`
                                        : `${ticker} · Not cached yet`
                                    }
                                    className={
                                      cached
                                        ? 'font-semibold text-slate-900 dark:text-slate-100'
                                        : 'text-slate-400 dark:text-slate-500'
                                    }
                                  >
                                    {ticker}
                                  </span>
                                </span>
                              );
                            })}
                            {hiddenTickerCount > 0 && (
                              <span className="text-slate-500 dark:text-slate-400 font-sans text-[11px]">
                                +{hiddenTickerCount} more
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Column 3: Tabular Cache Readiness + Inline Live Fetch Progress */}
                        <td className="px-3 py-2.5 align-middle text-right whitespace-nowrap">
                          {isThisListFetching && fetchProgress ? (
                            <div
                              data-testid={`row-fetch-progress-${list.id}`}
                              className="inline-flex flex-col items-end gap-1 min-w-[104px]"
                            >
                              <div className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                                <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                                <span>
                                  {fetchProgress.completed}/{fetchProgress.total} ({fetchPct}%)
                                </span>
                              </div>
                              <div
                                className="w-24 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-sm overflow-hidden"
                                role="progressbar"
                                aria-valuenow={fetchProgress.completed}
                                aria-valuemin={0}
                                aria-valuemax={fetchProgress.total}
                                aria-label={`Fetching ${list.name}`}
                              >
                                <div
                                  className="h-full w-full bg-blue-600 dark:bg-blue-400 origin-left transition-transform duration-200"
                                  style={{ transform: `scaleX(${fetchScaleX})` }}
                                />
                              </div>
                              {fetchProgress.currentTicker && (
                                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[116px]">
                                  {fetchProgress.phase === 'pacing'
                                    ? `Next ${fetchProgress.currentTicker}…`
                                    : `${fetchProgress.currentTicker}…`}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`inline-flex items-center justify-end gap-1 font-mono tabular-nums text-[11px] font-medium ${
                                stats.status === 'ready'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : stats.status === 'partial'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {stats.status === 'ready' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                              )}
                              <span>
                                {stats.cachedCount}/{stats.totalCount}
                                {stats.status === 'ready' ? ' Ready' : ''}
                              </span>
                            </span>
                          )}
                        </td>

                        {/* Column 4: Effective Updated Timestamp (reflects latest stock fetch/refetch or list edit) */}
                        <td
                          data-testid={`row-updated-${list.id}`}
                          title={formatUpdatedTooltip(entry)}
                          className="px-3 py-2.5 align-middle text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap hidden xl:table-cell"
                        >
                          {formatLocalSaveTimestamp(entry.effectiveUpdatedAt)}
                        </td>

                        {/* Column 5: Compact Single-Line Actions */}
                        <td className="px-3.5 py-2.5 align-middle text-right whitespace-nowrap">
                          {isDeleting && canModify && mode === 'my' && onDeletePeerList ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-[11px] text-red-700 dark:text-red-300 font-medium">
                                Delete?
                              </span>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-7 px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePeerList(list.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="h-7 px-2 text-[11px] font-semibold bg-red-700 text-white rounded cursor-pointer"
                              >
                                Confirm
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1">
                              {isThisListFetching && fetchProgress ? (
                                <button
                                  type="button"
                                  onClick={() => onStopFetching?.()}
                                  data-testid={`stop-fetching-list-${list.id}`}
                                  aria-label={`Stop fetching ${list.name}`}
                                  className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-800 rounded transition-colors cursor-pointer"
                                >
                                  <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                  <span>Stop</span>
                                </button>
                              ) : stats.missingCount === 0 ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenStudyList({
                                        tickers: list.tickers,
                                        listId: list.id,
                                        mode: 'cached-only',
                                      })
                                    }
                                    data-testid={
                                      mode === 'my'
                                        ? `open-saved-list-instant-${list.id}`
                                        : `open-public-list-${list.id}`
                                    }
                                    className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded transition-colors cursor-pointer"
                                  >
                                    <Play className="w-3 h-3" aria-hidden="true" />
                                    <span>Open</span>
                                  </button>
                                  {mode === 'my' && onRefetchPeerList && (
                                    <button
                                      type="button"
                                      disabled={isAnyFetchActive}
                                      onClick={() =>
                                        onRefetchPeerList({
                                          tickers: list.tickers,
                                          listId: list.id,
                                          listName: list.name,
                                        })
                                      }
                                      data-testid={`refetch-saved-list-${list.id}`}
                                      aria-label={`Refetch ${list.name}`}
                                      title={
                                        isAnyFetchActive
                                          ? 'Wait for the current fetch to finish or click Stop'
                                          : `Refetch fresh fundamentals & weekly prices for all ${list.tickers.length} ${
                                              list.tickers.length === 1 ? 'stock' : 'stocks'
                                            }`
                                      }
                                      className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                                      <span>Refetch</span>
                                    </button>
                                  )}
                                </>
                              ) : stats.cachedCount > 0 ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenStudyList({
                                        tickers: list.tickers,
                                        listId: list.id,
                                        mode: 'cached-only',
                                      })
                                    }
                                    data-testid={
                                      mode === 'my'
                                        ? `open-saved-list-cached-${list.id}`
                                        : `open-public-list-${list.id}`
                                    }
                                    title={`Open ${stats.cachedCount} already-fetched stocks`}
                                    className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 rounded transition-colors cursor-pointer"
                                  >
                                    <Play className="w-3 h-3" aria-hidden="true" />
                                    <span>Open ({stats.cachedCount})</span>
                                  </button>
                                  {mode === 'my' && (
                                    <button
                                      type="button"
                                      disabled={isAnyFetchActive}
                                      onClick={() => triggerFetchList(list)}
                                      data-testid={`open-saved-list-fetch-${list.id}`}
                                      title={
                                        isAnyFetchActive
                                          ? 'Wait for the current fetch to finish or click Stop'
                                          : `Fetch ${stats.missingCount} remaining stocks`
                                      }
                                      className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <DownloadCloud className="w-3 h-3" aria-hidden="true" />
                                      <span>Fetch {stats.missingCount}</span>
                                    </button>
                                  )}
                                  {mode === 'my' && onRefetchPeerList && (
                                    <button
                                      type="button"
                                      disabled={isAnyFetchActive}
                                      onClick={() =>
                                        onRefetchPeerList({
                                          tickers: list.tickers,
                                          listId: list.id,
                                          listName: list.name,
                                        })
                                      }
                                      data-testid={`refetch-saved-list-${list.id}`}
                                      aria-label={`Refetch all stocks in ${list.name}`}
                                      title={
                                        isAnyFetchActive
                                          ? 'Wait for the current fetch to finish or click Stop'
                                          : `Refetch fresh fundamentals & weekly prices for all ${list.tickers.length} stocks`
                                      }
                                      className="inline-flex items-center justify-center h-7 w-7 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                  )}
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isAnyFetchActive}
                                  onClick={() => triggerFetchList(list)}
                                  data-testid={
                                    mode === 'my'
                                      ? `open-saved-list-fetch-${list.id}`
                                      : `open-public-list-${list.id}`
                                  }
                                  title={
                                    isAnyFetchActive
                                      ? 'Wait for the current fetch to finish or click Stop'
                                      : `Fetch ${list.tickers.length} ${
                                          list.tickers.length === 1 ? 'stock' : 'stocks'
                                        }`
                                  }
                                  className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <DownloadCloud className="w-3 h-3" aria-hidden="true" />
                                  <span>Fetch</span>
                                </button>
                              )}

                              {mode === 'my' ? (
                                canModify ? (
                                  <div className="inline-flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-800 ml-0.5">
                                    {onUpdatePeerList && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdatePeerList({
                                            ...list,
                                            visibility:
                                              list.visibility === 'private' ? 'public' : 'private',
                                            updatedAt: new Date().toISOString(),
                                          })
                                        }
                                        data-testid={`toggle-visibility-${list.id}`}
                                        aria-label={`Toggle visibility for ${list.name}`}
                                        title={
                                          list.visibility === 'private'
                                            ? 'Private — click to make Public'
                                            : 'Public — click to make Private'
                                        }
                                        className="p-1.5 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer"
                                      >
                                        {list.visibility === 'private' ? (
                                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                        ) : (
                                          <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                                        )}
                                      </button>
                                    )}
                                    {onEditPeerList && (
                                      <button
                                        type="button"
                                        onClick={() => onEditPeerList(list)}
                                        aria-label={`Edit ${list.name}`}
                                        title="Edit list"
                                        className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                    {onDuplicatePeerList && (
                                      <button
                                        type="button"
                                        onClick={() => onDuplicatePeerList(list.id)}
                                        aria-label={`Duplicate ${list.name}`}
                                        title="Duplicate list"
                                        className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
                                      >
                                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                    {onDeletePeerList && (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(list.id)}
                                        aria-label={`Delete ${list.name}`}
                                        title="Delete list"
                                        className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                ) : onCopyAndCustomizeList ? (
                                  <button
                                    type="button"
                                    onClick={() => onCopyAndCustomizeList(list)}
                                    data-testid={`copy-custom-list-${list.id}`}
                                    aria-label={`Copy and customize ${list.name}`}
                                    title="Copy this Admin list to modify and save as your own custom peer list"
                                    className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" aria-hidden="true" />
                                    <span>Copy &amp; Edit</span>
                                  </button>
                                ) : null
                              ) : (
                                !isOwnList && (
                                  <div className="inline-flex items-center gap-1">
                                    {onCopyAndCustomizeList && (
                                      <button
                                        type="button"
                                        onClick={() => onCopyAndCustomizeList(list)}
                                        data-testid={`copy-custom-list-${list.id}`}
                                        aria-label={`Copy and customize ${list.name}`}
                                        title="Copy this list to modify and save as your own custom peer list"
                                        className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                                      >
                                        <Copy className="w-3 h-3" aria-hidden="true" />
                                        <span>Copy &amp; Edit</span>
                                      </button>
                                    )}
                                    {onClonePublicPeerList && (
                                      <button
                                        type="button"
                                        onClick={() => void onClonePublicPeerList(list)}
                                        disabled={isCloning}
                                        data-testid={`clone-public-list-${list.id}`}
                                        aria-label={`Clone ${list.name}`}
                                        className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer disabled:opacity-60"
                                      >
                                        {isCloning ? (
                                          <Loader2
                                            className="w-3 h-3 animate-spin"
                                            aria-hidden="true"
                                          />
                                        ) : (
                                          <Copy className="w-3 h-3" aria-hidden="true" />
                                        )}
                                        <span>{isCloning ? 'Cloning…' : 'Clone'}</span>
                                      </button>
                                    )}
                                  </div>
                                )
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* PAGINATED CARD GRID VIEW */
            <div
              className={`p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 ${
                queryResult.items.length > 6 ? 'max-h-[580px] overflow-y-auto' : ''
              }`}
              data-testid={mode === 'my' ? 'saved-peer-lists-grid' : 'public-gallery-grid'}
            >
              {queryResult.items.map((entry) => {
                const { list, stats } = entry;
                const isDeleting = confirmDeleteId === list.id;
                const isOwnList = Boolean(currentUserId && list.ownerId === currentUserId);
                const isCloning = cloningListId === list.id;
                const isThisListFetching = Boolean(
                  fetchProgress?.active && fetchProgress.listId === list.id,
                );
                const fetchPct =
                  isThisListFetching && fetchProgress && fetchProgress.total > 0
                    ? Math.max(
                        0,
                        Math.min(
                          100,
                          Math.round((fetchProgress.completed / fetchProgress.total) * 100),
                        ),
                      )
                    : 0;
                const fetchScaleX =
                  isThisListFetching && fetchProgress && fetchProgress.total > 0
                    ? Math.max(0.06, Math.min(1, fetchProgress.completed / fetchProgress.total))
                    : 0.06;

                const isAdminList = isAdminManagedPeerList(list);
                const canModify =
                  mode === 'my' &&
                  canModifyPeerList(list, { isAdminAuthenticated, currentUserId });

                return (
                  <article
                    key={list.id}
                    data-testid={
                      mode === 'my' ? `saved-list-card-${list.id}` : `public-list-card-${list.id}`
                    }
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {list.name}
                          </h3>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                            {mode === 'my' && isAdminList && !isAdminAuthenticated && (
                              <>
                                <span
                                  data-testid={`admin-readonly-tag-${list.id}`}
                                  className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300"
                                >
                                  <Lock className="w-3 h-3" aria-hidden="true" />
                                  <span>Admin · Read-only</span>
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            {mode === 'public' && (
                              <>
                                <span>by {list.ownerName || 'Community Member'}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{entry.normalizedSectorLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {list.tickers.length} {list.tickers.length === 1 ? 'stock' : 'stocks'}
                            </span>
                            {mode === 'my' && list.pinned && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-700 dark:text-blue-400 font-semibold">
                                  Pinned
                                </span>
                              </>
                            )}
                            {mode === 'my' && canModify && (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePeerList?.({
                                      ...list,
                                      visibility:
                                        list.visibility === 'private' ? 'public' : 'private',
                                      updatedAt: new Date().toISOString(),
                                    })
                                  }
                                  data-testid={`toggle-visibility-${list.id}`}
                                  className="hover:underline font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                                >
                                  {list.visibility === 'private' ? 'Private' : 'Public'}
                                </button>
                              </>
                            )}
                            {mode === 'public' && isOwnList && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-700 dark:text-blue-400 font-semibold">
                                  Yours
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {mode === 'my' && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            {canModify ? (
                              <>
                                {onTogglePinPeerList && (
                                  <button
                                    type="button"
                                    onClick={() => onTogglePinPeerList(list.id)}
                                    aria-label={
                                      list.pinned ? `Unpin ${list.name}` : `Pin ${list.name}`
                                    }
                                    title={list.pinned ? 'Unpin list' : 'Pin list to top'}
                                    className="p-1 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer"
                                  >
                                    {list.pinned ? (
                                      <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : (
                                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                )}
                                {onEditPeerList && (
                                  <button
                                    type="button"
                                    onClick={() => onEditPeerList(list)}
                                    aria-label={`Edit ${list.name}`}
                                    title="Edit list"
                                    className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                {onDuplicatePeerList && (
                                  <button
                                    type="button"
                                    onClick={() => onDuplicatePeerList(list.id)}
                                    aria-label={`Duplicate ${list.name}`}
                                    title="Duplicate list"
                                    className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                {onDeletePeerList && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(isDeleting ? null : list.id)}
                                    aria-label={`Delete ${list.name}`}
                                    title="Delete list"
                                    className="p-1 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </>
                            ) : onCopyAndCustomizeList ? (
                              <button
                                type="button"
                                onClick={() => onCopyAndCustomizeList(list)}
                                data-testid={`copy-custom-list-${list.id}`}
                                aria-label={`Copy and customize ${list.name}`}
                                title="Copy this Admin list to modify and save as your own custom peer list"
                                className="inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                              >
                                <Copy className="w-3 h-3" aria-hidden="true" />
                                <span>Copy &amp; Edit</span>
                              </button>
                            ) : null}
                          </div>
                        )}
                      </div>

                      {isDeleting && canModify && onDeletePeerList && (
                        <div className="p-2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded flex items-center justify-between gap-2 text-xs">
                          <span className="text-red-800 dark:text-red-200 font-medium">
                            Delete this saved list?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePeerList(list.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-0.5 text-[11px] font-semibold bg-red-700 text-white rounded cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}

                      {list.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {list.notes}
                        </p>
                      )}

                      <div
                        className="flex flex-wrap items-center gap-y-0.5 text-[11px] font-mono leading-relaxed text-slate-700 dark:text-slate-300"
                        title={list.tickers.join(', ')}
                      >
                        {list.tickers.slice(0, 10).map((ticker, idx) => {
                          const cached = cachedPeersByTicker[ticker];
                          return (
                            <span key={ticker} className="inline-flex items-center">
                              {idx > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="text-slate-300 dark:text-slate-600 mx-1"
                                >
                                  ·
                                </span>
                              )}
                              <span
                                title={
                                  cached
                                    ? `${cached.companyName} · Cached ${formatFetchDateShort(cached.fetchedAt)}`
                                    : `${ticker} · Not fetched yet`
                                }
                                className={
                                  cached
                                    ? 'font-semibold text-slate-900 dark:text-slate-100'
                                    : 'text-slate-400 dark:text-slate-500'
                                }
                              >
                                {ticker}
                              </span>
                            </span>
                          );
                        })}
                        {list.tickers.length > 10 && (
                          <span className="ml-1.5 text-[10px] font-sans font-medium text-slate-500 dark:text-slate-400">
                            +{list.tickers.length - 10} more
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      {isThisListFetching && fetchProgress ? (
                        <div
                          data-testid={`card-fetch-progress-${list.id}`}
                          className="space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-blue-700 dark:text-blue-400">
                            <span className="inline-flex items-center gap-1 font-semibold truncate">
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                              <span className="truncate">
                                {fetchProgress.phase === 'pacing'
                                  ? `Next ${fetchProgress.currentTicker ?? ''}…`
                                  : `Fetching ${fetchProgress.currentTicker ?? ''}…`}
                              </span>
                            </span>
                            <span className="font-semibold shrink-0 ml-2">
                              {fetchProgress.completed}/{fetchProgress.total} ({fetchPct}%)
                            </span>
                          </div>
                          <div
                            className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-sm overflow-hidden"
                            role="progressbar"
                            aria-valuenow={fetchProgress.completed}
                            aria-valuemin={0}
                            aria-valuemax={fetchProgress.total}
                            aria-label={`Fetching ${list.name}`}
                          >
                            <div
                              className="h-full w-full bg-blue-600 dark:bg-blue-400 origin-left transition-transform duration-200"
                              style={{ transform: `scaleX(${fetchScaleX})` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            {stats.missingCount === 0 ? (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            )}
                            <span className="font-mono tabular-nums">
                              {stats.cachedCount}/{stats.totalCount} cached
                              {stats.missingCount > 0 ? ` · ${stats.missingCount} missing` : ' · Ready'}
                            </span>
                          </span>
                          <span
                            data-testid={`card-updated-${list.id}`}
                            title={formatUpdatedTooltip(entry)}
                            className="font-mono tabular-nums"
                          >
                            {formatLocalSaveTimestamp(entry.effectiveUpdatedAt)}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        {isThisListFetching && fetchProgress ? (
                          <button
                            type="button"
                            onClick={() => onStopFetching?.()}
                            data-testid={`stop-fetching-list-${list.id}`}
                            aria-label={`Stop fetching ${list.name}`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                            <span>Stop Fetching</span>
                          </button>
                        ) : stats.missingCount === 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenStudyList({
                                  tickers: list.tickers,
                                  listId: list.id,
                                  mode: 'cached-only',
                                })
                              }
                              data-testid={
                                mode === 'my'
                                  ? `open-saved-list-instant-${list.id}`
                                  : `open-public-list-${list.id}`
                              }
                              className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Open</span>
                            </button>
                            {mode === 'my' && onRefetchPeerList && (
                              <button
                                type="button"
                                disabled={isAnyFetchActive}
                                onClick={() =>
                                  onRefetchPeerList({
                                    tickers: list.tickers,
                                    listId: list.id,
                                    listName: list.name,
                                  })
                                }
                                data-testid={`refetch-saved-list-${list.id}`}
                                aria-label={`Refetch ${list.name}`}
                                title={
                                  isAnyFetchActive
                                    ? 'Wait for the current fetch to finish or click Stop'
                                    : `Refetch fresh fundamentals & weekly prices for all ${list.tickers.length} ${
                                        list.tickers.length === 1 ? 'stock' : 'stocks'
                                      }`
                                }
                                className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Refetch</span>
                              </button>
                            )}
                          </>
                        ) : stats.cachedCount > 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenStudyList({
                                  tickers: list.tickers,
                                  listId: list.id,
                                  mode: 'cached-only',
                                })
                              }
                              data-testid={
                                mode === 'my'
                                  ? `open-saved-list-cached-${list.id}`
                                  : `open-public-list-${list.id}`
                              }
                              className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Play className="w-3 h-3" aria-hidden="true" />
                              <span>Open ({stats.cachedCount})</span>
                            </button>
                            {mode === 'my' && (
                              <button
                                type="button"
                                disabled={isAnyFetchActive}
                                onClick={() => triggerFetchList(list)}
                                data-testid={`open-saved-list-fetch-${list.id}`}
                                className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Fetch {stats.missingCount}</span>
                              </button>
                            )}
                            {mode === 'my' && onRefetchPeerList && (
                              <button
                                type="button"
                                disabled={isAnyFetchActive}
                                onClick={() =>
                                  onRefetchPeerList({
                                    tickers: list.tickers,
                                    listId: list.id,
                                    listName: list.name,
                                  })
                                }
                                data-testid={`refetch-saved-list-${list.id}`}
                                aria-label={`Refetch all stocks in ${list.name}`}
                                title={
                                  isAnyFetchActive
                                    ? 'Wait for the current fetch to finish or click Stop'
                                    : `Refetch fresh fundamentals & weekly prices for all ${list.tickers.length} stocks`
                                }
                                className="inline-flex items-center justify-center h-8 w-8 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                              >
                                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isAnyFetchActive}
                            onClick={() => triggerFetchList(list)}
                            data-testid={
                              mode === 'my'
                                ? `open-saved-list-fetch-${list.id}`
                                : `open-public-list-${list.id}`
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Fetch</span>
                          </button>
                        )}

                        {mode === 'public' && !isOwnList && (
                          <>
                            {onCopyAndCustomizeList && (
                              <button
                                type="button"
                                onClick={() => onCopyAndCustomizeList(list)}
                                data-testid={`copy-custom-list-${list.id}`}
                                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copy &amp; Edit</span>
                              </button>
                            )}
                            {onClonePublicPeerList && (
                              <button
                                type="button"
                                onClick={() => void onClonePublicPeerList(list)}
                                disabled={isCloning}
                                data-testid={`clone-public-list-${list.id}`}
                                className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                              >
                                {isCloning ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>{isCloning ? 'Cloning…' : 'Clone'}</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination Footer Bar */}
          {showPaginationBar && (
            <div
              data-testid="directory-pagination-bar"
              className="px-3.5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span>Show</span>
                <div
                  role="group"
                  aria-label="Peer groups per page"
                  className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded overflow-hidden bg-white dark:bg-slate-900"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setPageSize(size)}
                      aria-pressed={pageSize === size}
                      data-testid={`page-size-${size}`}
                      className={`px-2 h-6 font-mono tabular-nums cursor-pointer transition-colors ${
                        pageSize === size
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
                <span className="font-mono tabular-nums">
                  · {queryResult.startIndex}–{queryResult.endIndex} of {queryResult.filteredCount}
                </span>
              </div>

              {queryResult.totalPages > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {queryResult.currentPage === 1 && queryResult.filteredCount > queryResult.endIndex && (
                    <button
                      type="button"
                      data-testid="directory-load-more-btn"
                      onClick={() =>
                        setPageSize((prev) =>
                          Math.min(queryResult.filteredCount, prev + DEFAULT_PAGE_SIZE),
                        )
                      }
                      className="h-8 sm:h-7 px-3 mr-1 inline-flex items-center gap-1 rounded border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer text-xs sm:text-[11px] font-semibold whitespace-nowrap"
                    >
                      <span>
                        Load more ({Math.min(DEFAULT_PAGE_SIZE, queryResult.filteredCount - queryResult.endIndex)})
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={queryResult.currentPage <= 1}
                    onClick={() => goToPage(1)}
                    aria-label="First page"
                    title="Jump to first page (Page 1)"
                    data-testid="pagination-first"
                    className="hidden sm:inline-flex h-7 px-2 mr-1 items-center justify-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-[11px]"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>First</span>
                  </button>
                  <button
                    type="button"
                    disabled={queryResult.currentPage <= 1}
                    onClick={() => goToPage(queryResult.currentPage - 1)}
                    aria-label="Previous page"
                    title="Previous page (-1)"
                    data-testid="pagination-prev"
                    className="h-8 sm:h-7 px-2.5 inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-xs sm:text-[11px] font-medium"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <span
                    className="px-2 font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap"
                    data-testid="pagination-status"
                  >
                    Page {queryResult.currentPage} / {queryResult.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={queryResult.currentPage >= queryResult.totalPages}
                    onClick={() => goToPage(queryResult.currentPage + 1)}
                    aria-label="Next page"
                    title="Next page (+1)"
                    data-testid="pagination-next"
                    className="h-8 sm:h-7 px-2.5 inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-xs sm:text-[11px] font-medium"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={queryResult.currentPage >= queryResult.totalPages}
                    onClick={() => goToPage(queryResult.totalPages)}
                    aria-label="Last page"
                    title={`Jump to last page (Page ${queryResult.totalPages})`}
                    data-testid="pagination-last"
                    className="hidden sm:inline-flex h-7 px-2 ml-1 items-center justify-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-[11px]"
                  >
                    <span>Last</span>
                    <ChevronsRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
