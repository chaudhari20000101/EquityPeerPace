import { memo } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type {
  FundamentalScreenerRow,
  FundamentalScreenerSort,
} from '../../utils/fundamentalScreener.ts';
import type {
  ScreenerRangeKey,
  ZeroMatchFilterTip,
} from '../../utils/fundamentalScreenerPresets.ts';
import { FundamentalScreenerMobileCards } from './FundamentalScreenerMobileCards.tsx';
import { FundamentalScreenerDesktopTable } from './FundamentalScreenerDesktopTable.tsx';

interface FundamentalScreenerResultsProps {
  allRowsLength: number;
  filteredRowsLength: number;
  zeroMatchTips: ZeroMatchFilterTip[];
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
  onRemoveZeroTip: (tip: ZeroMatchFilterTip) => void;
  onResetAllFilters: () => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onAddTickerToNotes: (ticker: string) => void;
}

export type { ScreenerRangeKey };

export const FundamentalScreenerResults = memo(function FundamentalScreenerResults({
  allRowsLength,
  filteredRowsLength,
  zeroMatchTips,
  pageData,
  sort,
  selectedTickers,
  allPageSelected,
  onSortChange,
  onToggleRow,
  onTogglePage,
  onPageChange,
  onRemoveZeroTip,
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
        <div
          data-testid="fund-screener-zero-tips"
          className="p-6 sm:p-8 max-w-2xl mx-auto text-center space-y-4"
        >
          <div className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400">
            <AlertCircle className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              No stocks match all active filters
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try relaxing one of the blocking constraints below, or reset all filters to view all{' '}
              {allRowsLength.toLocaleString('en-IN')} cached stocks.
            </p>
          </div>

          {zeroMatchTips.length > 0 && (
            <ul className="text-left space-y-1.5 border border-slate-200 dark:border-slate-800 rounded-md divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
              {zeroMatchTips.slice(0, 5).map((tip) => (
                <li
                  key={tip.id}
                  data-testid={`fund-screener-tip-${tip.id}`}
                  className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {tip.label}
                      </span>
                      {tip.kind === 'summary_gap' && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          Statement metric
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {tip.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveZeroTip(tip)}
                    data-testid={`fund-screener-tip-remove-${tip.id}`}
                    className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-6 px-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={onResetAllFilters}
            data-testid="fund-screener-zero-reset-btn"
            className="inline-flex items-center min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Reset all filters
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
