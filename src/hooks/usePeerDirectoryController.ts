import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import {
  type AlphabetBucket,
  type PeerListCacheStatusFilter,
  type PeerListSortKey,
  type PeerListTableSortColumn,
  type PeerListViewMode,
  getNextTableColumnSort,
  queryPeerLists,
} from '../utils/peerListCatalog.ts';
import {
  DEFAULT_PAGE_SIZE,
  readStoredViewMode,
  VIEW_MODE_STORAGE_KEY,
} from '../components/peerDirectory/peerDirectoryHelpers.ts';

interface UsePeerDirectoryControllerParams {
  mode: 'my' | 'public';
  lists: SavedPeerList[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
}

export function usePeerDirectoryController({
  mode,
  lists,
  cachedPeersByTicker,
}: UsePeerDirectoryControllerParams) {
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

  const handleTableColumnSort = (column: PeerListTableSortColumn) => {
    setSortBy((prev) => getNextTableColumnSort(prev, column));
  };

  return {
    search,
    setSearch,
    visibility,
    setVisibility,
    selectedSector,
    setSelectedSector,
    sectorRailSearch,
    setSectorRailSearch,
    cacheStatus,
    setCacheStatus,
    pinnedOnly,
    setPinnedOnly,
    startsWithLetter,
    setStartsWithLetter,
    sortBy,
    setSortBy,
    pageSize,
    setPageSize,
    confirmDeleteId,
    setConfirmDeleteId,
    viewMode,
    handleSetViewMode,
    searchInputRef,
    directoryTopRef,
    queryResult,
    visibleSectorFacets,
    hasActiveFilters,
    resetAllFilters,
    goToPage,
    handleTableColumnSort,
    showSectorRail: lists.length > 0 && queryResult.sectorFacets.length > 1,
    showAlphabetBar: lists.length > 12,
    showPaginationBar:
      queryResult.filteredCount > 0 && (queryResult.totalPages > 1 || lists.length > 12),
  };
}
