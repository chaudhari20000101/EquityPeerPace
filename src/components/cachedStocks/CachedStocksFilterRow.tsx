import { Check } from 'lucide-react';
import type {
  CachedStockColumnFilters,
  CachedStockFetchedFilter,
  CachedStockGuidanceFilter,
} from '../../utils/cachedStocksTable.ts';

interface CachedStocksFilterRowProps {
  filters: CachedStockColumnFilters;
  latestQuarters: string[];
  onUpdateFilter: <K extends keyof CachedStockColumnFilters>(
    key: K,
    value: CachedStockColumnFilters[K],
  ) => void;
}

export function CachedStocksFilterRow({
  filters,
  latestQuarters,
  onUpdateFilter,
}: CachedStocksFilterRowProps) {
  return (
    <tr
      className="bg-slate-100/80 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-700/80"
      data-testid="cached-stocks-filter-row"
    >
      <th scope="col" className="px-1.5 py-1.5 text-center font-normal">
        <button
          type="button"
          onClick={() =>
            onUpdateFilter('picked', filters.picked === 'picked' ? 'all' : 'picked')
          }
          aria-pressed={filters.picked === 'picked'}
          aria-label={
            filters.picked === 'picked'
              ? 'Showing picked stocks only — click to show all'
              : 'Filter picked stocks only'
          }
          title={
            filters.picked === 'picked'
              ? 'Showing picked stocks only (click to show all)'
              : 'Show picked stocks only'
          }
          data-testid="cached-filter-picked"
          className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 sm:w-6 sm:h-6 rounded border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            filters.picked === 'picked'
              ? 'bg-emerald-700 border-emerald-700 text-white'
              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
          }`}
        >
          <Check className="w-3 h-3" aria-hidden="true" />
        </button>
      </th>

      <th scope="col" className="px-2 py-1.5 font-normal">
        <input
          type="text"
          value={filters.stock}
          onChange={(e) => onUpdateFilter('stock', e.target.value)}
          placeholder="Ticker / name…"
          aria-label="Filter Stock column"
          data-testid="cached-filter-stock"
          className="h-9 sm:h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
      </th>

      <th scope="col" className="px-2 py-1.5 font-normal">
        <input
          type="text"
          list="cached-basic-industry-options"
          value={filters.basicIndustry}
          onChange={(e) => onUpdateFilter('basicIndustry', e.target.value)}
          placeholder="Filter industry…"
          aria-label="Filter Basic Industry column"
          data-testid="cached-filter-basicIndustry"
          className="h-9 sm:h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
      </th>

      <th scope="col" className="px-2 py-1.5 font-normal">
        <input
          type="text"
          list="cached-peer-group-options"
          value={filters.peerGroup}
          onChange={(e) => onUpdateFilter('peerGroup', e.target.value)}
          placeholder="Filter peer group…"
          aria-label="Filter Peer Group column"
          data-testid="cached-filter-peerGroup"
          className="h-9 sm:h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
      </th>

      <th scope="col" className="px-2 py-1.5 font-normal">
        <div className="flex items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            value={filters.cmpMin}
            onChange={(e) => onUpdateFilter('cmpMin', e.target.value)}
            placeholder="Min"
            aria-label="Minimum CMP"
            data-testid="cached-filter-cmp-min"
            className="h-9 sm:h-6 w-14 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          <input
            type="text"
            inputMode="decimal"
            value={filters.cmpMax}
            onChange={(e) => onUpdateFilter('cmpMax', e.target.value)}
            placeholder="Max"
            aria-label="Maximum CMP"
            data-testid="cached-filter-cmp-max"
            className="h-9 sm:h-6 w-14 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>
      </th>

      <th scope="col" className="px-2 py-1.5 font-normal">
        <div className="flex items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            value={filters.marketCapMin}
            onChange={(e) => onUpdateFilter('marketCapMin', e.target.value)}
            placeholder="Min"
            aria-label="Minimum Market Cap in Crores"
            data-testid="cached-filter-mcap-min"
            className="h-9 sm:h-6 w-16 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          <input
            type="text"
            inputMode="decimal"
            value={filters.marketCapMax}
            onChange={(e) => onUpdateFilter('marketCapMax', e.target.value)}
            placeholder="Max"
            aria-label="Maximum Market Cap in Crores"
            data-testid="cached-filter-mcap-max"
            className="h-9 sm:h-6 w-16 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>
      </th>

      <th scope="col" className="px-2 py-1.5 font-normal">
        <select
          value={filters.latestQuarter}
          onChange={(e) => onUpdateFilter('latestQuarter', e.target.value)}
          aria-label="Filter Latest Quarter column"
          data-testid="cached-filter-latestQuarter"
          className="h-9 sm:h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="">All qtrs</option>
          {latestQuarters.map((qtr) => (
            <option key={qtr} value={qtr}>
              {qtr}
            </option>
          ))}
        </select>
      </th>

      <th scope="col" className="px-2 py-1.5 font-normal">
        <select
          value={filters.guidance}
          onChange={(e) =>
            onUpdateFilter('guidance', e.target.value as CachedStockGuidanceFilter)
          }
          aria-label="Filter Guidance column"
          data-testid="cached-filter-guidance"
          className="h-9 sm:h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="all">All</option>
          <option value="has">Has (&gt;0)</option>
          <option value="none">None (0)</option>
          <option value="3plus">3+ entries</option>
          <option value="5plus">5+ entries</option>
        </select>
      </th>

      <th scope="col" className="px-2 py-1.5 font-normal">
        <select
          value={filters.fetchedRange}
          onChange={(e) =>
            onUpdateFilter('fetchedRange', e.target.value as CachedStockFetchedFilter)
          }
          aria-label="Filter Last Fetched column"
          data-testid="cached-filter-fetchedRange"
          className="h-9 sm:h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="all">Any time</option>
          <option value="24h">Last 24h</option>
          <option value="7d">Last 7d</option>
          <option value="30d">Last 30d</option>
          <option value="older">Older (&gt;30d)</option>
        </select>
      </th>
    </tr>
  );
}
