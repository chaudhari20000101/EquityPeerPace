import { memo } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Check } from 'lucide-react';
import type {
  CachedStockColumnFilters,
  CachedStockSortColumn,
  CachedStockSortState,
} from '../../utils/cachedStocksTable.ts';
import { CachedStocksFilterRow } from './CachedStocksFilterRow.tsx';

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
        <th scope="col" className="w-10 px-2 py-1.5 text-center font-semibold">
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
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 sm:w-5 sm:h-5 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <span
              className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border transition-colors ${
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
            </span>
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
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 rounded uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 rounded uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 rounded uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            className="inline-flex items-center justify-end gap-1 ml-auto min-h-[36px] sm:min-h-0 rounded uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            className="inline-flex items-center justify-end gap-1 ml-auto min-h-[36px] sm:min-h-0 rounded uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            className="inline-flex items-center justify-end gap-1 ml-auto min-h-[36px] sm:min-h-0 rounded uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            className="inline-flex items-center justify-end gap-1 ml-auto min-h-[36px] sm:min-h-0 rounded uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            className="inline-flex items-center justify-end gap-1 ml-auto min-h-[36px] sm:min-h-0 rounded uppercase tracking-wider hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <span>Last Fetched</span>
            {renderSortIcon('fetchedAt')}
          </button>
        </th>
      </tr>

      {showColumnFilters && (
        <CachedStocksFilterRow
          filters={filters}
          latestQuarters={latestQuarters}
          onUpdateFilter={onUpdateFilter}
        />
      )}
    </thead>
  );
});
