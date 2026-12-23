import { memo, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  StickyNote,
} from 'lucide-react';
import { formatCrores, formatCurrencyInr } from '../../utils/formatters.ts';
import {
  HIGH_ROCE_THRESHOLD,
  type FundamentalScreenerRow,
  type FundamentalScreenerSort,
} from '../../utils/fundamentalScreener.ts';
import {
  FundamentalScreenerMobileCards,
  formatFundPct,
  formatFundPe,
} from './FundamentalScreenerMobileCards.tsx';

interface FundamentalScreenerResultsProps {
  allRowsLength: number;
  filteredRowsLength: number;
  pageData: {
    items: FundamentalScreenerRow[];
    currentPage: number;
    totalPages: number;
    startIndex: number;
    endIndex: number;
  };
  sort: FundamentalScreenerSort;
  selectedTickers: Set<string>;
  allPageSelected: boolean;
  onSortChange: (next: FundamentalScreenerSort) => void;
  onToggleRow: (ticker: string) => void;
  onTogglePage: () => void;
  onPageChange: (nextPage: number) => void;
  onResetAllFilters: () => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onAddTickerToNotes: (ticker: string) => void;
}

export const FundamentalScreenerResults = memo(function FundamentalScreenerResults({
  allRowsLength,
  filteredRowsLength,
  pageData,
  sort,
  selectedTickers,
  allPageSelected,
  onSortChange,
  onToggleRow,
  onTogglePage,
  onPageChange,
  onResetAllFilters,
  onOpenTickerInStudy,
  onAddTickerToNotes,
}: FundamentalScreenerResultsProps) {
  const getSortMeta = (
    key: FundamentalScreenerSort,
  ): { ariaSort: 'ascending' | 'descending' | 'none'; icon: ReactNode } => {
    if (sort !== key) {
      return {
        ariaSort: 'none',
        icon: <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" aria-hidden="true" />,
      };
    }
    const isAsc = key === 'pe_asc' || key === 'ticker';
    return {
      ariaSort: isAsc ? 'ascending' : 'descending',
      icon: isAsc ? (
        <ArrowUp className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
      ) : (
        <ArrowDown className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
      ),
    };
  };

  const renderSortableTh = (
    key: FundamentalScreenerSort,
    label: string,
    align: 'left' | 'right' = 'right',
  ) => {
    const meta = getSortMeta(key);
    return (
      <th
        scope="col"
        aria-sort={meta.ariaSort}
        className={`py-2.5 px-2 font-semibold whitespace-nowrap ${
          align === 'left' ? 'text-left' : 'text-right'
        }`}
      >
        <button
          type="button"
          onClick={() => onSortChange(key)}
          className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
            align === 'right' ? 'ml-auto justify-end' : ''
          }`}
        >
          <span>{label}</span>
          {meta.icon}
        </button>
      </th>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
      {allRowsLength === 0 ? (
        <div className="py-14 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No cached stocks loaded yet.
        </div>
      ) : filteredRowsLength === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          No stocks match this filter.{' '}
          <button
            type="button"
            onClick={onResetAllFilters}
            className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          <FundamentalScreenerMobileCards
            items={pageData.items}
            selectedTickers={selectedTickers}
            onToggleRow={onToggleRow}
            onOpenTickerInStudy={onOpenTickerInStudy}
            onAddTickerToNotes={onAddTickerToNotes}
          />

          <div className="hidden md:block overflow-x-auto screener-scroll">
            <table className="w-full text-xs border-collapse" data-testid="fund-screener-table">
              <caption className="sr-only">
                Fundamental stock screener results across cached NSE/BSE stocks
              </caption>
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th scope="col" className="py-2.5 pl-4 pr-1 w-9 text-left">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={onTogglePage}
                      aria-label="Select all stocks on this page"
                      data-testid="fund-screener-select-page"
                      className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                    />
                  </th>
                  {renderSortableTh('ticker', 'Stock', 'left')}
                  {renderSortableTh('mcap', 'MCap')}
                  <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                    CMP
                  </th>
                  {renderSortableTh('day_change', 'Day %')}
                  {renderSortableTh('pe_asc', 'P/E')}
                  {renderSortableTh('roce', 'RoCE')}
                  {renderSortableTh('roe', 'ROE')}
                  <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                    Guidance
                  </th>
                  <th scope="col" className="py-2.5 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pageData.items.map((row) => {
                  const isSelected = selectedTickers.has(row.ticker);
                  return (
                    <tr
                      key={row.ticker}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-1 w-9">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleRow(row.ticker)}
                          aria-label={`Select ${row.ticker} for custom basket`}
                          data-testid={`fund-screener-select-${row.ticker}`}
                          className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {row.ticker}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                          {row.companyName}
                          {row.industry ? ` · ${row.industry}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.marketCapCr !== null ? formatCrores(row.marketCapCr, 0) : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.cmp !== null ? formatCurrencyInr(row.cmp, 0) : '—'}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap font-semibold ${
                          row.dayChangePct === null
                            ? 'text-slate-400 font-normal'
                            : row.dayChangePct >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {formatFundPct(row.dayChangePct, true)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatFundPe(row.stockPE)}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                          row.rocePct !== null && row.rocePct >= HIGH_ROCE_THRESHOLD
                            ? 'font-bold text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {formatFundPct(row.rocePct)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatFundPct(row.roePct)}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {row.hasGuidance ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            Guided
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`fund-screener-open-study-${row.ticker}`}
                            onClick={() => onOpenTickerInStudy(row.ticker)}
                            className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            <span>Open Study</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`fund-screener-add-note-${row.ticker}`}
                            onClick={() => onAddTickerToNotes(row.ticker)}
                            className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
                          >
                            <StickyNote className="w-3 h-3" aria-hidden="true" />
                            <span>{row.hasNote ? 'Edit Note' : 'Add to Notes'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="font-mono tabular-nums" data-testid="fund-screener-range">
              Showing {pageData.startIndex + 1}–{pageData.endIndex} of{' '}
              {filteredRowsLength.toLocaleString('en-IN')}
            </span>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={pageData.currentPage <= 1}
                data-testid="fund-screener-prev-page"
                onClick={() => onPageChange(Math.max(1, pageData.currentPage - 1))}
                className="inline-flex items-center gap-0.5 h-8 sm:h-7 px-2.5 sm:px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>
              <span className="font-mono tabular-nums px-1.5">
                {pageData.currentPage} / {pageData.totalPages}
              </span>
              <button
                type="button"
                disabled={pageData.currentPage >= pageData.totalPages}
                data-testid="fund-screener-next-page"
                onClick={() => onPageChange(Math.min(pageData.totalPages, pageData.currentPage + 1))}
                className="inline-flex items-center gap-0.5 h-8 sm:h-7 px-2.5 sm:px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
});
