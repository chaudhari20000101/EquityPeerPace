import { memo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type {
  FundamentalScreenerRow,
  FundamentalScreenerSort,
} from '../../utils/fundamentalScreener.ts';
import { FundamentalScreenerMobileCards } from './FundamentalScreenerMobileCards.tsx';
import { FundamentalScreenerDesktopTable } from './FundamentalScreenerDesktopTable.tsx';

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
            className="inline-flex items-center min-h-[36px] sm:min-h-0 px-1.5 text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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

          <FundamentalScreenerDesktopTable
            items={pageData.items}
            sort={sort}
            selectedTickers={selectedTickers}
            allPageSelected={allPageSelected}
            onSortChange={onSortChange}
            onToggleRow={onToggleRow}
            onTogglePage={onTogglePage}
            onOpenTickerInStudy={onOpenTickerInStudy}
            onAddTickerToNotes={onAddTickerToNotes}
          />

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
                className="inline-flex items-center gap-0.5 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 sm:px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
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
                className="inline-flex items-center gap-0.5 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 sm:px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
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
