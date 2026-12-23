import { memo } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Check } from 'lucide-react';
import type {
  CachedStockColumnFilters,
  CachedStockFetchedFilter,
  CachedStockGuidanceFilter,
  CachedStockSortColumn,
  CachedStockSortState,
} from '../../utils/cachedStocksTable.ts';

interface CachedStocksHeaderRowProps {
  sort: CachedStockSortState;
  filters: CachedStockColumnFilters;
  showColumnFilters: boolean;
  allOnPageSelected: boolean;
  someOnPageSelected: boolean;
  latestQuarters: string[];
  onToggleSelectPage: () => void;
  onSortClick: (column: CachedStockSortColumn) => void;
  onUpdateFilter: <K extends keyof CachedStockColumnFilters>(
    key: K,
    value: CachedStockColumnFilters[K],
  ) => void;
}

export const CachedStocksHeaderRow = memo(function CachedStocksHeaderRow({
  sort,
  filters,
  showColumnFilters,
  allOnPageSelected,
  someOnPageSelected,
  latestQuarters,
  onToggleSelectPage,
  onSortClick,
  onUpdateFilter,
}: CachedStocksHeaderRowProps) {
  const renderSortIcon = (column: CachedStockSortColumn) => {
    if (sort.column !== column) {
      return <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" aria-hidden="true" />;
    }
    return sort.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
    );
  };

  const getAriaSort = (column: CachedStockSortColumn): 'ascending' | 'descending' | 'none' => {
    if (sort.column !== column) return 'none';
    return sort.direction === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700">
      <tr className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <th scope="col" className="w-10 px-3 py-2 text-center font-semibold">
          <button
            type="button"
            onClick={onToggleSelectPage}
            aria-label={
              allOnPageSelected
                ? 'Deselect all stocks on current page'
                : 'Select all stocks on current page'
            }
            title={
              allOnPageSelected
                ? 'Deselect all stocks on this page'
                : 'Select all stocks on this page'
            }
            data-testid="cached-select-page-btn"
            className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border cursor-pointer transition-colors ${
              allOnPageSelected || someOnPageSelected
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
            }`}
          >
            {allOnPageSelected ? (
              <Check className="w-3 h-3" aria-hidden="true" />
            ) : someOnPageSelected ? (
              <span className="block w-2 h-0.5 bg-white" />
            ) : null}
          </button>
        </th>

        <th
          scope="col"
          className="min-w-[180px] px-3 py-2 text-left font-semibold"
          aria-sort={getAriaSort('stock')}
        >
          <button
            type="button"
            onClick={() => onSortClick('stock')}
            data-testid="cached-sort-stock"
            className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:underline"
          >
            <span>Stock</span>
            {renderSortIcon('stock')}
          </button>
        </th>

        <th
          scope="col"
          className="min-w-[170px] px-3 py-2 text-left font-semibold"
          aria-sort={getAriaSort('basicIndustry')}
        >
          <button
            type="button"
            onClick={() => onSortClick('basicIndustry')}
            data-testid="cached-sort-basicIndustry"
            className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:underline"
          >
            <span>Basic Industry</span>
            {renderSortIcon('basicIndustry')}
          </button>
        </th>

        <th
          scope="col"
          className="min-w-[185px] px-3 py-2 text-left font-semibold"
          aria-sort={getAriaSort('peerGroup')}
        >
          <button
            type="button"
            onClick={() => onSortClick('peerGroup')}
            data-testid="cached-sort-peerGroup"
            className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:underline"
          >
            <span>Peer Group</span>
            {renderSortIcon('peerGroup')}
          </button>
        </th>

        <th
          scope="col"
          className="min-w-[110px] px-3 py-2 text-right font-semibold"
          aria-sort={getAriaSort('cmp')}
        >
          <button
            type="button"
            onClick={() => onSortClick('cmp')}
            data-testid="cached-sort-cmp"
            className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:underline"
          >
            <span>CMP</span>
            {renderSortIcon('cmp')}
          </button>
        </th>

        <th
          scope="col"
          className="min-w-[125px] px-3 py-2 text-right font-semibold"
          aria-sort={getAriaSort('marketCapCr')}
        >
          <button
            type="button"
            onClick={() => onSortClick('marketCapCr')}
            data-testid="cached-sort-marketCapCr"
            className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:underline"
          >
            <span>MCap (Cr)</span>
            {renderSortIcon('marketCapCr')}
          </button>
        </th>

        <th
          scope="col"
          className="min-w-[115px] px-3 py-2 text-right font-semibold"
          aria-sort={getAriaSort('latestQuarter')}
        >
          <button
            type="button"
            onClick={() => onSortClick('latestQuarter')}
            data-testid="cached-sort-latestQuarter"
            className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:underline"
          >
            <span>Latest Qtr</span>
            {renderSortIcon('latestQuarter')}
          </button>
        </th>

        <th
          scope="col"
          className="min-w-[105px] px-3 py-2 text-right font-semibold"
          aria-sort={getAriaSort('guidance')}
        >
          <button
            type="button"
            onClick={() => onSortClick('guidance')}
            data-testid="cached-sort-guidance"
            className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:underline"
          >
            <span>Guidance</span>
            {renderSortIcon('guidance')}
          </button>
        </th>

        <th
          scope="col"
          className="min-w-[115px] px-3 py-2 text-right font-semibold"
          aria-sort={getAriaSort('fetchedAt')}
        >
          <button
            type="button"
            onClick={() => onSortClick('fetchedAt')}
            data-testid="cached-sort-fetchedAt"
            className="inline-flex items-center justify-end gap-1 ml-auto uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:underline"
          >
            <span>Last Fetched</span>
            {renderSortIcon('fetchedAt')}
          </button>
        </th>
      </tr>

      {showColumnFilters && (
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
              className={`inline-flex items-center justify-center w-6 h-6 rounded border cursor-pointer transition-colors ${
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
              className="h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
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
              className="h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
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
              className="h-6 w-full px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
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
                className="h-6 w-14 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
              <input
                type="text"
                inputMode="decimal"
                value={filters.cmpMax}
                onChange={(e) => onUpdateFilter('cmpMax', e.target.value)}
                placeholder="Max"
                aria-label="Maximum CMP"
                data-testid="cached-filter-cmp-max"
                className="h-6 w-14 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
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
                className="h-6 w-16 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
              <input
                type="text"
                inputMode="decimal"
                value={filters.marketCapMax}
                onChange={(e) => onUpdateFilter('marketCapMax', e.target.value)}
                placeholder="Max"
                aria-label="Maximum Market Cap in Crores"
                data-testid="cached-filter-mcap-max"
                className="h-6 w-16 px-1.5 text-[11px] font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </th>

          <th scope="col" className="px-2 py-1.5 font-normal">
            <select
              value={filters.latestQuarter}
              onChange={(e) => onUpdateFilter('latestQuarter', e.target.value)}
              aria-label="Filter Latest Quarter column"
              data-testid="cached-filter-latestQuarter"
              className="h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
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
              className="h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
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
              className="h-6 w-full px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
            >
              <option value="all">Any time</option>
              <option value="24h">Last 24h</option>
              <option value="7d">Last 7d</option>
              <option value="30d">Last 30d</option>
              <option value="older">Older (&gt;30d)</option>
            </select>
          </th>
        </tr>
      )}
    </thead>
  );
});
