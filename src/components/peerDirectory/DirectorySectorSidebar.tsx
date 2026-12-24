import { Search, X } from 'lucide-react';
import type { SectorFacet } from '../../utils/peerListCatalog.ts';

interface DirectorySectorSidebarProps {
  allSectorFacets: SectorFacet[];
  visibleSectorFacets: SectorFacet[];
  selectedSector: string;
  sectorRailSearch: string;
  onSelectSector: (sectorKey: string) => void;
  onChangeSectorRailSearch: (value: string) => void;
}

export function DirectorySectorSidebar({
  allSectorFacets,
  visibleSectorFacets,
  selectedSector,
  sectorRailSearch,
  onSelectSector,
  onChangeSectorRailSearch,
}: DirectorySectorSidebarProps) {
  return (
    <aside
      aria-label="Filter peer groups by sector"
      data-testid="sector-facet-rail"
      className="hidden lg:flex flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30"
    >
      <div className="px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          <span>Sectors</span>
          <span className="font-mono tabular-nums">{allSectorFacets.length}</span>
        </div>
        {allSectorFacets.length > 8 && (
          <div className="relative">
            <Search
              className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={sectorRailSearch}
              onChange={(e) => onChangeSectorRailSearch(e.target.value)}
              aria-label="Filter sectors list"
              placeholder="Filter sectors…"
              className="w-full h-7 pl-6.5 pr-6 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            {sectorRailSearch && (
              <button
                type="button"
                onClick={() => onChangeSectorRailSearch('')}
                aria-label="Clear sector filter"
                className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <nav aria-label="Sector filter options" className="p-1.5 space-y-0.5 max-h-[560px] overflow-y-auto">
        <button
          type="button"
          onClick={() => onSelectSector('all')}
          data-testid="sector-facet-all"
          aria-current={selectedSector === 'all' ? 'true' : undefined}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer ${
            selectedSector === 'all'
              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 font-semibold'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <span className="truncate">All Sectors</span>
          <span className="font-mono tabular-nums text-[11px] opacity-75 shrink-0">
            {allSectorFacets.reduce((acc, f) => acc + f.count, 0)}
          </span>
        </button>

        {visibleSectorFacets.map((facet) => {
          const isSelected = selectedSector === facet.key;
          return (
            <button
              key={facet.key}
              type="button"
              onClick={() => onSelectSector(isSelected ? 'all' : facet.key)}
              data-testid={`sector-facet-${facet.key}`}
              aria-current={isSelected ? 'true' : undefined}
              title={`${facet.label} — ${facet.count} groups (${facet.readyCount} ready instant)`}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer ${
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
  );
}
