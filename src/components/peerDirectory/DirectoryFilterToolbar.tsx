import type { RefObject } from 'react';
import { LayoutGrid, List as ListIcon, Pin, RotateCcw, Search, X } from 'lucide-react';
import type {
  PeerListCacheStatusFilter,
  PeerListSortKey,
  PeerListViewMode,
  PeerListWithStats,
  SectorFacet,
} from '../../utils/peerListCatalog.ts';
import { DirectoryExportButton } from './DirectoryExportButton.tsx';

interface DirectoryFilterToolbarProps {
  mode: 'my' | 'public';
  totalListsCount: number;
  filteredCount: number;
  startIndex: number;
  endIndex: number;
  readyCount: number;
  partialCount: number;
  uncachedCount: number;
  pinnedCount: number;
  allFilteredItems: PeerListWithStats[];
  sectorFacets: SectorFacet[];
  showSectorRail: boolean;
  search: string;
  selectedSector: string;
  sortBy: PeerListSortKey;
  viewMode: PeerListViewMode;
  cacheStatus: PeerListCacheStatusFilter;
  pinnedOnly: boolean;
  visibility: 'all' | 'public' | 'private';
  hasActiveFilters: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSearchChange: (value: string) => void;
  onSelectSector: (sectorKey: string) => void;
  onSortChange: (sortBy: PeerListSortKey) => void;
  onViewModeChange: (viewMode: PeerListViewMode) => void;
  onCacheStatusChange: (status: PeerListCacheStatusFilter) => void;
  onTogglePinnedOnly: () => void;
  onVisibilityChange: (visibility: 'all' | 'public' | 'private') => void;
  onResetFilters: () => void;
}

export function DirectoryFilterToolbar({
  mode,
  totalListsCount,
  filteredCount,
  startIndex,
  endIndex,
  readyCount,
  partialCount,
  uncachedCount,
  pinnedCount,
  allFilteredItems,
  sectorFacets,
  showSectorRail,
  search,
  selectedSector,
  sortBy,
  viewMode,
  cacheStatus,
  pinnedOnly,
  visibility,
  hasActiveFilters,
  searchInputRef,
  onSearchChange,
  onSelectSector,
  onSortChange,
  onViewModeChange,
  onCacheStatusChange,
  onTogglePinnedOnly,
  onVisibilityChange,
  onResetFilters,
}: DirectoryFilterToolbarProps) {
  return (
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
            onChange={(e) => onSearchChange(e.target.value)}
            data-testid="gallery-search-input"
            aria-label="Search peer groups by name, sector, ticker, or company"
            placeholder={
              mode === 'my'
                ? `Search ${totalListsCount} peer groups by name, sector, ticker, or company… (press /)`
                : `Search ${totalListsCount} public lists by name, author, sector, or ticker… (press /)`
            }
            className="w-full h-9 pl-8.5 pr-8 text-xs bg-slate-50 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear peer group search"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 absolute right-0.5 sm:right-1.5 top-1/2 -translate-y-1/2 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {showSectorRail && (
            <label className="lg:hidden min-w-[140px] flex-1 sm:flex-none">
              <span className="sr-only">Filter by sector</span>
              <select
                value={selectedSector}
                onChange={(e) => onSelectSector(e.target.value)}
                data-testid="mobile-sector-select"
                className="h-9 w-full sm:w-40 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">All Sectors ({sectorFacets.length})</option>
                {sectorFacets.map((facet) => (
                  <option key={facet.key} value={facet.key}>
                    {facet.label} ({facet.count})
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="min-w-0 flex-1 sm:flex-none shrink-0">
            <span className="sr-only">Sort peer groups</span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as PeerListSortKey)}
              data-testid="directory-sort-select"
              className="h-9 w-full sm:w-auto px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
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
              onClick={() => onViewModeChange('directory')}
              aria-pressed={viewMode === 'directory'}
              data-testid="view-mode-directory"
              title="Compact directory table (best for 10–500+ peer groups)"
              className={`inline-flex items-center justify-center gap-1 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 sm:h-7 px-2.5 text-xs font-medium rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer whitespace-nowrap ${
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
              onClick={() => onViewModeChange('cards')}
              aria-pressed={viewMode === 'cards'}
              data-testid="view-mode-cards"
              title="Visual card grid (paginated)"
              className={`inline-flex items-center justify-center gap-1 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 sm:h-7 px-2.5 text-xs font-medium rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer whitespace-nowrap ${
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
                { id: 'all', label: 'All', count: totalListsCount },
                { id: 'ready', label: 'Ready Instant', count: readyCount },
                { id: 'partial', label: 'Partial', count: partialCount },
                { id: 'uncached', label: 'Uncached', count: uncachedCount },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onCacheStatusChange(item.id)}
                data-testid={`cache-filter-${item.id}`}
                aria-pressed={cacheStatus === item.id}
                className={`px-2 sm:px-2.5 min-h-[36px] sm:min-h-0 sm:h-7 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 cursor-pointer transition-colors whitespace-nowrap ${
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

          {mode === 'my' && pinnedCount > 0 && (
            <button
              type="button"
              onClick={onTogglePinnedOnly}
              aria-pressed={pinnedOnly}
              data-testid="filter-pinned-only"
              className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] font-medium rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer whitespace-nowrap ${
                pinnedOnly
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-800 dark:text-blue-200 font-semibold'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Pin className="w-3 h-3" aria-hidden="true" />
              <span>Pinned</span>
              <span className="font-mono tabular-nums opacity-75">{pinnedCount}</span>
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
                  onClick={() => onVisibilityChange(vis)}
                  aria-pressed={visibility === vis}
                  className={`px-2.5 min-h-[36px] sm:min-h-0 sm:h-7 capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 cursor-pointer transition-colors whitespace-nowrap ${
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
          <span
            aria-live="polite"
            className="font-mono tabular-nums"
            data-testid="directory-result-summary"
          >
            {filteredCount === 0
              ? '0 matching groups'
              : `Showing ${startIndex}–${endIndex} of ${filteredCount}${
                  filteredCount !== totalListsCount ? ` (${totalListsCount} total)` : ''
                }`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              data-testid="reset-directory-filters"
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2 sm:px-0 font-semibold text-blue-700 dark:text-blue-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
          <DirectoryExportButton items={allFilteredItems} mode={mode} />
        </div>
      </div>
    </div>
  );
}
