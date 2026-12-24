import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  VERTICAL_PAN_STEP_RATIO,
  VERTICAL_ZOOM_IN_FACTOR,
  VERTICAL_ZOOM_OUT_FACTOR,
  panVerticalWindow,
  zoomVerticalWindow,
  type VerticalWindow,
} from '../../utils/chartVerticalZoom.ts';

interface ChartPaneHeaderActionsProps {
  paneId: string;
  idx: number;
  totalPanes: number;
  hasAnyPlottedValue: boolean;
  hasGuidanceSeries: boolean;
  isPaneMinimized: boolean;
  isYZoomed: boolean;
  yZoomLevel: number;
  canYZoomIn: boolean;
  canYPanUp: boolean;
  canYPanDown: boolean;
  onMovePane: (paneId: string, direction: 'up' | 'down') => void;
  onRemovePane: (paneId: string) => void;
  onToggleMinimize: (paneId: string) => void;
  onUpdateVerticalWindow: (
    paneId: string,
    updater: (prev: VerticalWindow) => VerticalWindow,
  ) => void;
  onResetVerticalWindow: (paneId: string) => void;
}

export function ChartPaneHeaderActions({
  paneId,
  idx,
  totalPanes,
  hasAnyPlottedValue,
  hasGuidanceSeries,
  isPaneMinimized,
  isYZoomed,
  yZoomLevel,
  canYZoomIn,
  canYPanUp,
  canYPanDown,
  onMovePane,
  onRemovePane,
  onToggleMinimize,
  onUpdateVerticalWindow,
  onResetVerticalWindow,
}: ChartPaneHeaderActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {(hasAnyPlottedValue || hasGuidanceSeries) && (
        <div className="inline-flex items-center gap-1.5">
          {isYZoomed && (
            <button
              type="button"
              data-testid={`pane-y-reset-${idx}`}
              onClick={() => onResetVerticalWindow(paneId)}
              title="Reset Y-axis vertical zoom for this pane"
              className="inline-flex items-center gap-1 h-9 sm:h-6 px-2 sm:px-1.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-[11px] font-mono font-medium tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span>{yZoomLevel.toFixed(1)}×</span>
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
          <div
            data-testid={`pane-y-controls-${idx}`}
            className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700"
            title="Per-pane Y-axis vertical zoom & scroll (Tip: Alt + Mouse Wheel over chart)"
          >
            <span className="px-1.5 text-[10px] font-mono font-semibold text-slate-400 dark:text-slate-500 select-none">
              Y
            </span>
            <button
              type="button"
              data-testid={`pane-y-zoom-out-${idx}`}
              onClick={() =>
                onUpdateVerticalWindow(paneId, (prev) =>
                  zoomVerticalWindow(prev, VERTICAL_ZOOM_OUT_FACTOR),
                )
              }
              disabled={!isYZoomed}
              aria-label={`Zoom out Y-axis for Chart ${idx + 1}`}
              title="Zoom out Y-axis (Alt + Scroll Down)"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid={`pane-y-zoom-in-${idx}`}
              onClick={() =>
                onUpdateVerticalWindow(paneId, (prev) =>
                  zoomVerticalWindow(prev, VERTICAL_ZOOM_IN_FACTOR),
                )
              }
              disabled={!canYZoomIn}
              aria-label={`Zoom in Y-axis for Chart ${idx + 1}`}
              title="Zoom in Y-axis (Alt + Scroll Up)"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid={`pane-y-pan-up-${idx}`}
              onClick={() =>
                onUpdateVerticalWindow(paneId, (prev) =>
                  panVerticalWindow(prev, VERTICAL_PAN_STEP_RATIO),
                )
              }
              disabled={!canYPanUp}
              aria-label={`Scroll Y-axis up for Chart ${idx + 1}`}
              title="Scroll Y-axis up toward higher values"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
            >
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid={`pane-y-pan-down-${idx}`}
              onClick={() =>
                onUpdateVerticalWindow(paneId, (prev) =>
                  panVerticalWindow(prev, -VERTICAL_PAN_STEP_RATIO),
                )
              }
              disabled={!canYPanDown}
              aria-label={`Scroll Y-axis down for Chart ${idx + 1}`}
              title="Scroll Y-axis down toward lower values"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {totalPanes > 1 && (
        <div className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700">
          <button
            type="button"
            onClick={() => onMovePane(paneId, 'up')}
            disabled={idx === 0}
            aria-label={`Move Chart ${idx + 1} up`}
            title="Move pane up"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
          >
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onMovePane(paneId, 'down')}
            disabled={idx === totalPanes - 1}
            aria-label={`Move Chart ${idx + 1} down`}
            title="Move pane down"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
          >
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {totalPanes > 2 && (
        <button
          type="button"
          onClick={() => onRemovePane(paneId)}
          aria-label={`Remove Chart ${idx + 1}`}
          title="Remove pane"
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}

      <button
        type="button"
        data-testid={`pane-minimize-btn-${idx}`}
        onClick={() => onToggleMinimize(paneId)}
        aria-expanded={!isPaneMinimized}
        aria-label={isPaneMinimized ? `Expand Chart ${idx + 1}` : `Minimize Chart ${idx + 1}`}
        title={isPaneMinimized ? 'Expand chart pane' : 'Minimize chart pane'}
        className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {isPaneMinimized ? (
          <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
