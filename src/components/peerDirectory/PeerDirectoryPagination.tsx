import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from './peerDirectoryHelpers.ts';

interface PeerDirectoryPaginationProps {
  pageSize: number;
  currentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  filteredCount: number;
  onChangePageSize: (size: number) => void;
  onLoadMore: () => void;
  onGoToPage: (page: number) => void;
}

export function PeerDirectoryPagination({
  pageSize,
  currentPage,
  totalPages,
  startIndex,
  endIndex,
  filteredCount,
  onChangePageSize,
  onLoadMore,
  onGoToPage,
}: PeerDirectoryPaginationProps) {
  return (
    <div
      data-testid="directory-pagination-bar"
      className="px-3.5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <span>Show</span>
        <div
          role="group"
          aria-label="Peer groups per page"
          className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded overflow-hidden bg-white dark:bg-slate-900"
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => onChangePageSize(size)}
              aria-pressed={pageSize === size}
              data-testid={`page-size-${size}`}
              className={`min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 px-2 sm:h-6 font-mono tabular-nums cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                pageSize === size
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {size}
            </button>
          ))}
        </div>
        <span className="font-mono tabular-nums">
          · {startIndex}–{endIndex} of {filteredCount}
        </span>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {currentPage === 1 && filteredCount > endIndex && (
            <button
              type="button"
              data-testid="directory-load-more-btn"
              onClick={onLoadMore}
              className="h-9 sm:h-7 px-3 mr-1 inline-flex items-center gap-1 rounded border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer text-xs sm:text-[11px] font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <span>Load more ({Math.min(DEFAULT_PAGE_SIZE, filteredCount - endIndex)})</span>
            </button>
          )}
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onGoToPage(1)}
            aria-label="First page"
            title="Jump to first page (Page 1)"
            data-testid="pagination-first"
            className="hidden sm:inline-flex h-7 px-2 mr-1 items-center justify-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <ChevronsLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>First</span>
          </button>
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onGoToPage(currentPage - 1)}
            aria-label="Previous page"
            title="Previous page (-1)"
            data-testid="pagination-prev"
            className="h-9 sm:h-7 px-2.5 inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-xs sm:text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Prev</span>
          </button>
          <span
            className="px-2 font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap"
            data-testid="pagination-status"
          >
            Page {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onGoToPage(currentPage + 1)}
            aria-label="Next page"
            title="Next page (+1)"
            data-testid="pagination-next"
            className="h-9 sm:h-7 px-2.5 inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-xs sm:text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onGoToPage(totalPages)}
            aria-label="Last page"
            title={`Jump to last page (Page ${totalPages})`}
            data-testid="pagination-last"
            className="hidden sm:inline-flex h-7 px-2 ml-1 items-center justify-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <span>Last</span>
            <ChevronsRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
