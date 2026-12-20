import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  List as ListIcon,
  Pin,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  PeerFetchProgressState,
  SavedPeerList,
} from '../types/financial.ts';
import {
  ALPHABET_BUCKETS,
  type AlphabetBucket,
  type PeerListCacheStatusFilter,
  type PeerListSortKey,
  type PeerListTableSortColumn,
  type PeerListViewMode,
  type PeerListWithStats,
  getNextTableColumnSort,
  queryPeerLists,
} from '../utils/peerListCatalog.ts';
import { PeerDirectoryCardsView } from './peerDirectory/PeerDirectoryCardsView.tsx';
import {
  PeerDirectoryEmptyState,
  PeerDirectoryLoadingState,
} from './peerDirectory/PeerDirectoryEmptyStates.tsx';
import {
  DEFAULT_PAGE_SIZE,
  readStoredViewMode,
  VIEW_MODE_STORAGE_KEY,
} from './peerDirectory/peerDirectoryHelpers.ts';
import { PeerDirectoryPagination } from './peerDirectory/PeerDirectoryPagination.tsx';
import { PeerDirectoryTableView } from './peerDirectory/PeerDirectoryTableView.tsx';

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

  useEffect(() => {
    setPage(1);
  }, [
    mode,
    search,
    visibility,
    selectedSector,
    cacheStatus,
    pinnedOnly,
    startsWithLetter,
    sortBy,
    pageSize,
  ]);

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
    return <PeerDirectoryLoadingState />;
  }

  if (lists.length === 0) {
    return (
      <PeerDirectoryEmptyState
        mode={mode}
        isSignedIn={isSignedIn}
        onOpenScreenerMarket={onOpenScreenerMarket}
        onCreatePeerListClick={onCreatePeerListClick}
        onSignInWithGoogle={onSignInWithGoogle}
      />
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

  return (
    <div
      ref={directoryTopRef}
      data-testid="peer-group-directory"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
    >
      {/* Unified Search, Sort, View & Filter Toolbar */}
      <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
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

      <div className={showSectorRail ? 'grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)]' : ''}>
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
            <PeerDirectoryTableView
              mode={mode}
              items={queryResult.items}
              isAdminAuthenticated={isAdminAuthenticated}
              currentUserId={currentUserId}
              cachedPeersByTicker={cachedPeersByTicker}
              cloningListId={cloningListId}
              fetchProgress={fetchProgress}
              isAnyFetchActive={isAnyFetchActive}
              confirmDeleteId={confirmDeleteId}
              sortBy={sortBy}
              onTableColumnSort={handleTableColumnSort}
              onSetConfirmDeleteId={setConfirmDeleteId}
              onOpenStudyList={onOpenStudyList}
              onTriggerFetchList={triggerFetchList}
              onOpenListPrimary={openListPrimary}
              onRefetchPeerList={onRefetchPeerList}
              onStopFetching={onStopFetching}
              onUpdatePeerList={onUpdatePeerList}
              onEditPeerList={onEditPeerList}
              onCopyAndCustomizeList={onCopyAndCustomizeList}
              onDeletePeerList={onDeletePeerList}
              onDuplicatePeerList={onDuplicatePeerList}
              onTogglePinPeerList={onTogglePinPeerList}
              onClonePublicPeerList={onClonePublicPeerList}
            />
          ) : (
            <PeerDirectoryCardsView
              mode={mode}
              items={queryResult.items}
              isAdminAuthenticated={isAdminAuthenticated}
              currentUserId={currentUserId}
              cachedPeersByTicker={cachedPeersByTicker}
              cloningListId={cloningListId}
              fetchProgress={fetchProgress}
              isAnyFetchActive={isAnyFetchActive}
              confirmDeleteId={confirmDeleteId}
              onSetConfirmDeleteId={setConfirmDeleteId}
              onOpenStudyList={onOpenStudyList}
              onTriggerFetchList={triggerFetchList}
              onRefetchPeerList={onRefetchPeerList}
              onStopFetching={onStopFetching}
              onUpdatePeerList={onUpdatePeerList}
              onEditPeerList={onEditPeerList}
              onCopyAndCustomizeList={onCopyAndCustomizeList}
              onDeletePeerList={onDeletePeerList}
              onDuplicatePeerList={onDuplicatePeerList}
              onTogglePinPeerList={onTogglePinPeerList}
              onClonePublicPeerList={onClonePublicPeerList}
            />
          )}

          {showPaginationBar && (
            <PeerDirectoryPagination
              pageSize={pageSize}
              currentPage={queryResult.currentPage}
              totalPages={queryResult.totalPages}
              startIndex={queryResult.startIndex}
              endIndex={queryResult.endIndex}
              filteredCount={queryResult.filteredCount}
              onChangePageSize={setPageSize}
              onLoadMore={() =>
                setPageSize((prev) =>
                  Math.min(queryResult.filteredCount, prev + DEFAULT_PAGE_SIZE),
                )
              }
              onGoToPage={goToPage}
            />
          )}
        </div>
      </div>
    </div>
  );
}
