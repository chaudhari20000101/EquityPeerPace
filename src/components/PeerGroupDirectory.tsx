import { RotateCcw } from 'lucide-react';
import type {
  CompanyPeerData,
  PeerFetchProgressState,
  SavedPeerList,
} from '../types/financial.ts';
import { ALPHABET_BUCKETS, type PeerListWithStats } from '../utils/peerListCatalog.ts';
import { usePeerDirectoryController } from '../hooks/usePeerDirectoryController.ts';
import { DirectoryFilterToolbar } from './peerDirectory/DirectoryFilterToolbar.tsx';
import { DirectorySectorSidebar } from './peerDirectory/DirectorySectorSidebar.tsx';
import { PeerDirectoryCardsView } from './peerDirectory/PeerDirectoryCardsView.tsx';
import {
  PeerDirectoryEmptyState,
  PeerDirectoryLoadingState,
} from './peerDirectory/PeerDirectoryEmptyStates.tsx';
import { DEFAULT_PAGE_SIZE } from './peerDirectory/peerDirectoryHelpers.ts';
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
  const d = usePeerDirectoryController({ mode, lists, cachedPeersByTicker });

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

  return (
    <div
      ref={d.directoryTopRef}
      data-testid="peer-group-directory"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
    >
      <DirectoryFilterToolbar
        mode={mode}
        totalListsCount={lists.length}
        filteredCount={d.queryResult.filteredCount}
        startIndex={d.queryResult.startIndex}
        endIndex={d.queryResult.endIndex}
        readyCount={d.queryResult.readyCount}
        partialCount={d.queryResult.partialCount}
        uncachedCount={d.queryResult.uncachedCount}
        pinnedCount={d.queryResult.pinnedCount}
        sectorFacets={d.queryResult.sectorFacets}
        showSectorRail={d.showSectorRail}
        search={d.search}
        selectedSector={d.selectedSector}
        sortBy={d.sortBy}
        viewMode={d.viewMode}
        cacheStatus={d.cacheStatus}
        pinnedOnly={d.pinnedOnly}
        visibility={d.visibility}
        hasActiveFilters={d.hasActiveFilters}
        searchInputRef={d.searchInputRef}
        onSearchChange={d.setSearch}
        onSelectSector={d.setSelectedSector}
        onSortChange={d.setSortBy}
        onViewModeChange={d.handleSetViewMode}
        onCacheStatusChange={d.setCacheStatus}
        onTogglePinnedOnly={() => d.setPinnedOnly((v) => !v)}
        onVisibilityChange={d.setVisibility}
        onResetFilters={d.resetAllFilters}
      />

      {d.showAlphabetBar && (
        <div
          role="group"
          aria-label="Jump to peer group by starting letter"
          data-testid="alphabet-jump-bar"
          className="px-3.5 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center gap-0.5 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => d.setStartsWithLetter(null)}
            aria-pressed={d.startsWithLetter === null}
            className={`h-7 sm:h-6 px-2.5 sm:px-2 text-[11px] font-semibold rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer shrink-0 ${
              d.startsWithLetter === null
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            All
          </button>
          {ALPHABET_BUCKETS.map((letter) => {
            const count = d.queryResult.alphabetCounts[letter] ?? 0;
            const isActive = d.startsWithLetter === letter;
            return (
              <button
                key={letter}
                type="button"
                disabled={count === 0 && !isActive}
                onClick={() => d.setStartsWithLetter(isActive ? null : letter)}
                aria-pressed={isActive}
                title={
                  count > 0
                    ? `${letter} — ${count} ${count === 1 ? 'peer group' : 'peer groups'}`
                    : `No peer groups starting with ${letter}`
                }
                className={`w-7 h-7 sm:w-6 sm:h-6 text-[11px] font-mono font-semibold rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors shrink-0 ${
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

      <div className={d.showSectorRail ? 'grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)]' : ''}>
        {d.showSectorRail && (
          <DirectorySectorSidebar
            allSectorFacets={d.queryResult.sectorFacets}
            visibleSectorFacets={d.visibleSectorFacets}
            selectedSector={d.selectedSector}
            sectorRailSearch={d.sectorRailSearch}
            onSelectSector={d.setSelectedSector}
            onChangeSectorRailSearch={d.setSectorRailSearch}
          />
        )}

        <div className="min-w-0 flex flex-col justify-between">
          {d.queryResult.filteredCount === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No peer groups match your current filters
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try broadening your search, switching sectors, or clearing readiness filters.
              </p>
              <button
                type="button"
                onClick={d.resetAllFilters}
                className="inline-flex items-center gap-1.5 h-8 px-3 mt-1 text-xs font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-md hover:bg-blue-100 dark:hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset All Filters</span>
              </button>
            </div>
          ) : d.viewMode === 'directory' ? (
            <PeerDirectoryTableView
              mode={mode}
              items={d.queryResult.items}
              isAdminAuthenticated={isAdminAuthenticated}
              currentUserId={currentUserId}
              cachedPeersByTicker={cachedPeersByTicker}
              cloningListId={cloningListId}
              fetchProgress={fetchProgress}
              isAnyFetchActive={isAnyFetchActive}
              confirmDeleteId={d.confirmDeleteId}
              sortBy={d.sortBy}
              onTableColumnSort={d.handleTableColumnSort}
              onSetConfirmDeleteId={d.setConfirmDeleteId}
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
              items={d.queryResult.items}
              isAdminAuthenticated={isAdminAuthenticated}
              currentUserId={currentUserId}
              cachedPeersByTicker={cachedPeersByTicker}
              cloningListId={cloningListId}
              fetchProgress={fetchProgress}
              isAnyFetchActive={isAnyFetchActive}
              confirmDeleteId={d.confirmDeleteId}
              onSetConfirmDeleteId={d.setConfirmDeleteId}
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

          {d.showPaginationBar && (
            <PeerDirectoryPagination
              pageSize={d.pageSize}
              currentPage={d.queryResult.currentPage}
              totalPages={d.queryResult.totalPages}
              startIndex={d.queryResult.startIndex}
              endIndex={d.queryResult.endIndex}
              filteredCount={d.queryResult.filteredCount}
              onChangePageSize={d.setPageSize}
              onLoadMore={() =>
                d.setPageSize((prev) =>
                  Math.min(d.queryResult.filteredCount, prev + DEFAULT_PAGE_SIZE),
                )
              }
              onGoToPage={d.goToPage}
            />
          )}
        </div>
      </div>
    </div>
  );
}
