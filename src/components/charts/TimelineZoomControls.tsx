import { ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { formatShortDate } from '../../utils/formatters.ts';
import { panZoomWindow, zoomWindowAroundCenter, type ZoomWindow } from '../../utils/valuation.ts';

interface TimelineZoomControlsProps {
  zoomWindow: ZoomWindow;
  total: number;
  startDate: string;
  endDate: string;
  visibleWeeks: number;
  isFullRange: boolean;
  canPanLeft: boolean;
  canPanRight: boolean;
  canZoomIn: boolean;
  canZoomOut: boolean;
  panStep: number;
  onZoomChange: (next: ZoomWindow) => void;
  onResetZoom: () => void;
}

export function TimelineZoomControls({
  zoomWindow,
  total,
  startDate,
  endDate,
  visibleWeeks,
  isFullRange,
  canPanLeft,
  canPanRight,
  canZoomIn,
  canZoomOut,
  panStep,
  onZoomChange,
  onResetZoom,
}: TimelineZoomControlsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          X-Axis Zoom &amp; Scroll
        </span>
        <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
          ·
        </span>
        <span
          data-testid="zoom-date-range"
          className="font-mono tabular-nums font-medium text-blue-700 dark:text-blue-400"
        >
          {startDate ? formatShortDate(startDate) : '—'} –{' '}
          {endDate ? formatShortDate(endDate) : '—'}
        </span>
        <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
          ·
        </span>
        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {visibleWeeks} / {total} wks
        </span>
        <span className="hidden lg:inline text-slate-400 dark:text-slate-500">
          (Syncs all charts · Drag handles or Ctrl/Shift+Wheel over charts)
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onZoomChange(panZoomWindow(zoomWindow, total, -panStep))}
          disabled={!canPanLeft}
          aria-label="Scroll timeline left"
          title="Scroll timeline earlier"
          className="inline-flex items-center justify-center h-9 w-9 sm:h-7 sm:w-7 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(zoomWindowAroundCenter(zoomWindow, total, 0.7))}
          disabled={!canZoomIn}
          aria-label="Zoom in X-axis"
          title="Zoom in all panes"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 sm:px-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Zoom In</span>
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(zoomWindowAroundCenter(zoomWindow, total, 1.4))}
          disabled={!canZoomOut}
          aria-label="Zoom out X-axis"
          title="Zoom out all panes"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 sm:px-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Zoom Out</span>
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(panZoomWindow(zoomWindow, total, panStep))}
          disabled={!canPanRight}
          aria-label="Scroll timeline right"
          title="Scroll timeline later"
          className="inline-flex items-center justify-center h-9 w-9 sm:h-7 sm:w-7 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetZoom}
          disabled={isFullRange}
          aria-label="Reset X-axis zoom"
          title="Reset zoom to full range"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 sm:px-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap ml-1"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
}
