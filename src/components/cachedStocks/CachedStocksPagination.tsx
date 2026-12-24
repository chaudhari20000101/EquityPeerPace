import { memo, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

const PAGE_SIZE_OPTIONS = [25, 50, 100, 200] as const;

interface CachedStocksPaginationProps {
  showingFrom: number;
  showingTo: number;
  filteredCount: number;
  totalCount: number;
  activeFilterCount: number;
  selectedCount: number;
  page: number;
  totalPages: number;
  pageSize: number;
  pageJumpInput: string;
  onPageSizeChange: (size: number) => void;
  onPageChange: (page: number) => void;
  onPageJumpInputChange: (val: string) => void;
  onPageJumpSubmit: (e: FormEvent) => void;
}

export const CachedStocksPagination = memo(function CachedStocksPagination({
  showingFrom,
  showingTo,
  filteredCount,
  totalCount,
  activeFilterCount,
  selectedCount,
  page,
  totalPages,
  pageSize,
  pageJumpInput,
  onPageSizeChange,
  onPageChange,
  onPageJumpInputChange,
  onPageJumpSubmit,
}: CachedStocksPaginationProps) {
  const commitJump = () => {
    const parsed = Number.parseInt(pageJumpInput, 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(Math.max(1, parsed), totalPages);
      onPageChange(clamped);
      onPageJumpInputChange(String(clamped));
    } else {
      onPageJumpInputChange(String(page));
    }
  };

  return (
    <div
      className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400"
      data-testid="cached-stocks-pagination"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span data-testid="cached-stocks-showing-summary" className="font-mono tabular-nums">
          Showing {showingFrom}–{showingTo} of {filteredCount}{' '}
          {filteredCount === 1 ? 'stock' : 'stocks'}
        </span>
        {activeFilterCount > 0 && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            ({totalCount} total cached)
          </span>
        )}
        {selectedCount > 0 && (
          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            · {selectedCount} picked
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <label className="inline-flex items-center gap-1.5 text-[11px]">
          <span>Rows:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Cached stocks rows per page"
            data-testid="cached-stocks-page-size"
            className="h-9 sm:h-7 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(1)}
            aria-label="First page of cached stocks"
            title="Jump to first page (Page 1)"
            data-testid="cached-page-first"
            className="hidden sm:inline-flex items-center justify-center gap-1 h-7 px-2 mr-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <ChevronsLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>First</span>
          </button>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            aria-label="Previous page of cached stocks"
            title="Previous page (-1)"
            data-testid="cached-page-prev"
            className="inline-flex items-center justify-center gap-1 h-9 sm:h-7 px-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-xs sm:text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <form onSubmit={onPageJumpSubmit} className="inline-flex items-center gap-1 px-1">
            <span className="text-[11px]">Page</span>
            <input
              type="number"
              min={1}
              max={totalPages}
              value={pageJumpInput}
              onChange={(e) => onPageJumpInputChange(e.target.value)}
              onBlur={commitJump}
              aria-label="Jump to page number"
              data-testid="cached-page-jump-input"
              className="h-9 sm:h-7 w-12 px-1.5 text-center text-xs font-mono tabular-nums bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            <span className="text-[11px] font-mono tabular-nums" data-testid="cached-page-total">
              of {totalPages}
            </span>
          </form>

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            aria-label="Next page of cached stocks"
            title="Next page (+1)"
            data-testid="cached-page-next"
            className="inline-flex items-center justify-center gap-1 h-9 sm:h-7 px-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-xs sm:text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(totalPages)}
            aria-label="Last page of cached stocks"
            title={`Jump to last page (Page ${totalPages})`}
            data-testid="cached-page-last"
            className="hidden sm:inline-flex items-center justify-center gap-1 h-7 px-2 ml-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <span>Last</span>
            <ChevronsRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
});
