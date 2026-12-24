import { ArrowDown, ArrowUp, ArrowUpDown, Filter } from 'lucide-react';
import {
  MARKET_NUMERIC_COLUMNS,
  hasActiveRangeFilter,
  type MarketCompanyColumnKey,
  type MarketCompanySort,
  type MarketNumericColumnKey,
  type NumericRangeInput,
} from '../../utils/screenerMarketFilter.ts';

interface MarketCompaniesTableHeadProps {
  companySearch: string;
  companySort: MarketCompanySort | null;
  columnRanges: Partial<Record<MarketNumericColumnKey, NumericRangeInput>>;
  showColumnFilters: boolean;
  focusedFilterCol: MarketCompanyColumnKey | null;
  onCompanySearchChange: (value: string) => void;
  onToggleSort: (column: MarketCompanyColumnKey) => void;
  onOpenFilterForColumn: (column: MarketCompanyColumnKey) => void;
  onRangeChange: (column: MarketNumericColumnKey, bound: 'min' | 'max', value: string) => void;
}

export function MarketCompaniesTableHead({
  companySearch,
  companySort,
  columnRanges,
  showColumnFilters,
  focusedFilterCol,
  onCompanySearchChange,
  onToggleSort,
  onOpenFilterForColumn,
  onRangeChange,
}: MarketCompaniesTableHeadProps) {
  const renderSortIcon = (column: MarketCompanyColumnKey) => {
    if (companySort?.column === column) {
      return companySort.direction === 'asc' ? (
        <ArrowUp className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
      ) : (
        <ArrowDown
          className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0"
          aria-hidden="true"
        />
      );
    }
    return (
      <ArrowUpDown
        className="w-3 h-3 opacity-35 group-hover:opacity-80 shrink-0"
        aria-hidden="true"
      />
    );
  };

  return (
    <thead className="sticky top-0 z-20 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
      <tr>
        <th
          scope="col"
          className="sticky left-0 z-30 bg-slate-50 dark:bg-slate-800 w-9 min-w-[36px] px-2 py-2 text-center font-semibold"
        >
          Pick
        </th>
        <th
          scope="col"
          className="sticky left-9 z-30 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 px-2.5 py-2 text-left font-semibold min-w-[155px] max-w-[190px]"
          aria-sort={
            companySort?.column === 'name'
              ? companySort.direction === 'asc'
                ? 'ascending'
                : 'descending'
              : 'none'
          }
        >
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleSort('name')}
              data-testid="sort-col-name"
              className={`group inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 uppercase font-semibold cursor-pointer hover:text-slate-900 dark:hover:text-slate-100 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                companySort?.column === 'name' ? 'text-blue-700 dark:text-blue-400' : ''
              }`}
            >
              <span>Company</span>
              {renderSortIcon('name')}
            </button>
            <button
              type="button"
              onClick={() => onOpenFilterForColumn('name')}
              title="Filter by company name or ticker"
              aria-label="Filter by company name or ticker"
              className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                companySearch.trim()
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'opacity-45 hover:opacity-100'
              }`}
            >
              <Filter className="w-2.5 h-2.5" aria-hidden="true" />
            </button>
          </div>
        </th>

        {MARKET_NUMERIC_COLUMNS.map((col) => {
          const isSorted = companySort?.column === col.key;
          const isFiltered = hasActiveRangeFilter(columnRanges[col.key]);
          return (
            <th
              key={col.key}
              scope="col"
              className="px-1.5 py-2 text-right font-semibold whitespace-nowrap"
              aria-sort={
                isSorted
                  ? companySort?.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : 'none'
              }
            >
              <div className="inline-flex items-center justify-end gap-0.5">
                <button
                  type="button"
                  onClick={() => onToggleSort(col.key)}
                  data-testid={`sort-col-${col.key}`}
                  className={`group inline-flex items-center gap-0.5 min-h-[36px] sm:min-h-0 uppercase font-semibold cursor-pointer hover:text-slate-900 dark:hover:text-slate-100 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isSorted ? 'text-blue-700 dark:text-blue-400' : ''
                  }`}
                >
                  <span>{col.label}</span>
                  {renderSortIcon(col.key)}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFilterForColumn(col.key)}
                  data-testid={`filter-trigger-${col.key}`}
                  title={`Filter ${col.label} (min / max)`}
                  aria-label={`Filter ${col.label}`}
                  className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isFiltered
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'opacity-45 hover:opacity-100'
                  }`}
                >
                  <Filter className="w-2.5 h-2.5" aria-hidden="true" />
                </button>
              </div>
            </th>
          );
        })}
      </tr>

      {showColumnFilters && (
        <tr
          className="bg-slate-100 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 normal-case tracking-normal"
          data-testid="market-column-filter-row"
        >
          <td className="sticky left-0 z-30 bg-slate-100 dark:bg-slate-900 px-2 py-1.5 text-center text-[10px] font-semibold text-slate-400">
            <Filter className="w-3 h-3 mx-auto" aria-hidden="true" />
          </td>
          <td className="sticky left-9 z-30 bg-slate-100 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-700 px-2 py-1.5">
            <input
              type="text"
              value={companySearch}
              onChange={(e) => onCompanySearchChange(e.target.value)}
              autoFocus={focusedFilterCol === 'name'}
              placeholder="Name / ticker..."
              aria-label="Filter by company name or ticker"
              data-testid="col-filter-name"
              className="w-full h-9 sm:h-6 px-1.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </td>
          {MARKET_NUMERIC_COLUMNS.map((col) => {
            const range = columnRanges[col.key] ?? {};
            return (
              <td key={col.key} className="px-1 py-1.5">
                <div className="flex flex-col gap-1 min-w-[54px]">
                  <input
                    type="number"
                    step="any"
                    value={range.min ?? ''}
                    onChange={(e) => onRangeChange(col.key, 'min', e.target.value)}
                    autoFocus={focusedFilterCol === col.key}
                    placeholder="Min"
                    aria-label={`Minimum ${col.label}`}
                    data-testid={`col-filter-${col.key}-min`}
                    className="w-full h-9 sm:h-5 px-1 text-[11px] font-mono text-right bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <input
                    type="number"
                    step="any"
                    value={range.max ?? ''}
                    onChange={(e) => onRangeChange(col.key, 'max', e.target.value)}
                    placeholder="Max"
                    aria-label={`Maximum ${col.label}`}
                    data-testid={`col-filter-${col.key}-max`}
                    className="w-full h-9 sm:h-5 px-1 text-[11px] font-mono text-right bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                </div>
              </td>
            );
          })}
        </tr>
      )}
    </thead>
  );
}
