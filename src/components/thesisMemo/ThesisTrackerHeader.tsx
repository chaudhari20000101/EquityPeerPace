import {
  Check,
  Cloud,
  CloudOff,
  Download,
  HardDrive,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import type { ThesisTrackerFilter } from './ThesisTrackerList.tsx';

interface ThesisTrackerHeaderProps {
  peersCount: number;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  csvExported: boolean;
  trackerFilter: ThesisTrackerFilter;
  trackerSearch: string;
  filterCounts: { withNotes: number; inBuyZone: number; highConviction: number };
  onSearchChange: (value: string) => void;
  onFilterChange: (filter: ThesisTrackerFilter) => void;
  onExportCsv: () => void;
}

export function ThesisTrackerHeader({
  peersCount,
  syncStatus,
  csvExported,
  trackerFilter,
  trackerSearch,
  filterCounts,
  onSearchChange,
  onFilterChange,
  onExportCsv,
}: ThesisTrackerHeaderProps) {
  const filterOptions: Array<{ key: ThesisTrackerFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: peersCount },
    { key: 'notes', label: 'With notes', count: filterCounts.withNotes },
    { key: 'buy_zone', label: 'Buy zone', count: filterCounts.inBuyZone },
    { key: 'high', label: 'High conv.', count: filterCounts.highConviction },
  ];

  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Basket Conviction Tracker
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
            <span>Click any stock to edit notes &amp; price zones</span>
            <span aria-hidden="true">·</span>
            <span
              data-testid="thesis-sync-status"
              aria-live="polite"
              className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                syncStatus === 'synced'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : syncStatus === 'syncing'
                    ? 'text-blue-700 dark:text-blue-400'
                    : syncStatus === 'error'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {syncStatus === 'syncing' ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : syncStatus === 'error' ? (
                <CloudOff className="w-3 h-3" aria-hidden="true" />
              ) : syncStatus === 'synced' ? (
                <Cloud className="w-3 h-3" aria-hidden="true" />
              ) : (
                <HardDrive className="w-3 h-3" aria-hidden="true" />
              )}
              <span>
                {syncStatus === 'syncing'
                  ? 'Syncing…'
                  : syncStatus === 'synced'
                    ? 'Cloud synced'
                    : syncStatus === 'error'
                      ? 'Sync error'
                      : 'Saved locally'}
              </span>
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onExportCsv}
          data-testid="export-thesis-csv-btn"
          className="inline-flex items-center gap-1.5 h-9 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {csvExported ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>CSV</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>CSV</span>
            </>
          )}
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={trackerSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            data-testid="thesis-tracker-search"
            aria-label="Filter conviction tracker by ticker or note text"
            placeholder="Filter ticker or note text..."
            className="w-full h-9 sm:h-7 pl-8 pr-9 sm:pr-7 text-[11px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          {trackerSearch && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear note filter"
              className="absolute right-0.5 sm:right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 sm:p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
          {filterOptions.map((opt) => {
            const active = trackerFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onFilterChange(opt.key)}
                aria-pressed={active}
                data-testid={`thesis-filter-${opt.key}`}
                className={`h-9 sm:h-7 px-2.5 sm:px-2 text-[10px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
                <span className="ml-1 font-mono opacity-75">{opt.count}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
