import { memo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Maximize2,
  Minimize2,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CustomFormulaMetric,
  MetricCategory,
  MetricDefinition,
  MetricKey,
} from '../../types/financial.ts';
import {
  VERTICAL_PAN_STEP_RATIO,
  VERTICAL_ZOOM_IN_FACTOR,
  VERTICAL_ZOOM_OUT_FACTOR,
  panVerticalWindow,
  zoomVerticalWindow,
  type VerticalWindow,
} from '../../utils/chartVerticalZoom.ts';
import { MetricSelectorDropdown } from '../MetricSelectorDropdown.tsx';

interface ChartPaneHeaderProps {
  paneId: string;
  paneMetric: MetricKey;
  metricDef: MetricDefinition;
  idx: number;
  totalPanes: number;
  hasAnyPlottedValue: boolean;
  hasGuidanceSeries: boolean;
  guidedTickers: string[];
  visibleTickersCount: number;
  effectiveFairComparison: boolean;
  useMultiYAxis: boolean;
  isPaneMinimized: boolean;
  isYZoomed: boolean;
  yZoomLevel: number;
  canYZoomIn: boolean;
  canYPanUp: boolean;
  canYPanDown: boolean;
  availableCategories: Array<{ category: MetricCategory; options: MetricDefinition[] }>;
  customMetrics: CustomFormulaMetric[];
  onDragStart: (idx: number) => void;
  onDragEnd: () => void;
  onMetricChange: (paneId: string, metric: MetricKey) => void;
  onMovePane: (paneId: string, direction: 'up' | 'down') => void;
  onRemovePane: (paneId: string) => void;
  onToggleMinimize: (paneId: string) => void;
  onUpdateVerticalWindow: (
    paneId: string,
    updater: (prev: VerticalWindow) => VerticalWindow,
  ) => void;
  onResetVerticalWindow: (paneId: string) => void;
}

export const ChartPaneHeader = memo(function ChartPaneHeader({
  paneId,
  paneMetric,
  metricDef,
  idx,
  totalPanes,
  hasAnyPlottedValue,
  hasGuidanceSeries,
  guidedTickers,
  visibleTickersCount,
  effectiveFairComparison,
  useMultiYAxis,
  isPaneMinimized,
  isYZoomed,
  yZoomLevel,
  canYZoomIn,
  canYPanUp,
  canYPanDown,
  availableCategories,
  customMetrics,
  onDragStart,
  onDragEnd,
  onMetricChange,
  onMovePane,
  onRemovePane,
  onToggleMinimize,
  onUpdateVerticalWindow,
  onResetVerticalWindow,
}: ChartPaneHeaderProps) {
  return (
    <div
      draggable={totalPanes > 1}
      onDragStart={(e) => {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('button, input, select, [role="combobox"], [role="listbox"]')) {
          e.preventDefault();
          return;
        }
        onDragStart(idx);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(idx));
      }}
      onDragEnd={onDragEnd}
      className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-800/40"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 cursor-grab active:cursor-grabbing -ml-1 p-0.5 rounded"
          title="Drag header to reorder chart pane"
          aria-hidden="true"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </span>
        <span className="text-xs font-mono font-semibold text-slate-400 dark:text-slate-500">
          {String(idx + 1).padStart(2, '0')}
        </span>
        <MetricSelectorDropdown
          id={`pane-select-${paneId}`}
          paneNumber={idx + 1}
          value={paneMetric}
          availableCategories={availableCategories}
          customMetrics={customMetrics}
          onChange={(nextMetric) => onMetricChange(paneId, nextMetric)}
        />

        {hasGuidanceSeries && guidedTickers.length > 0 ? (
          <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="font-mono font-semibold text-blue-800 dark:text-blue-400">
              Guidance (
              {guidedTickers.length <= 3
                ? guidedTickers.join(', ')
                : `${guidedTickers.length} peers`}
              )
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className="w-3.5 border-t-2 border-dashed border-slate-700 dark:border-slate-300"
                aria-hidden="true"
              />
              <span>Mid</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className="w-3.5 border-t border-dotted border-slate-500 dark:border-slate-400"
                aria-hidden="true"
              />
              <span>High / Low</span>
            </span>
            <span className="text-slate-400 dark:text-slate-500">· Peer-colored</span>
            <span className="hidden lg:inline text-slate-400 dark:text-slate-500">
              · Click any marker for Q1→Q4 revision trail
            </span>
          </span>
        ) : (
          <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400">
            {effectiveFairComparison
              ? metricDef.isStepSeries
                ? 'Relative % change · dots mark actual reported periods'
                : 'Relative % Change from Zoomed Window Start'
              : useMultiYAxis
                ? visibleTickersCount > 4
                  ? `Multi Y-axis · all ${visibleTickersCount} peers auto-fit to pane height`
                  : 'Multi Y-axis · each peer auto-fit to pane height'
                : metricDef.isStepSeries
                  ? 'Line with dots at actual reported values'
                  : 'Split-adjusted weekly close'}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(hasAnyPlottedValue || hasGuidanceSeries) && (
          <div className="inline-flex items-center gap-1.5">
            {isYZoomed && (
              <button
                type="button"
                data-testid={`pane-y-reset-${idx}`}
                onClick={() => onResetVerticalWindow(paneId)}
                title="Reset Y-axis vertical zoom for this pane"
                className="inline-flex items-center gap-1 h-7 sm:h-6 px-2 sm:px-1.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-[11px] font-mono font-medium tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
                className="p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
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
                className="p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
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
                className="p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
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
                className="p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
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
              className="p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
            >
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onMovePane(paneId, 'down')}
              disabled={idx === totalPanes - 1}
              aria-label={`Move Chart ${idx + 1} down`}
              title="Move pane down"
              className="p-1.5 sm:p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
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
            className="p-1.5 sm:p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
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
          className="p-1.5 sm:p-1 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {isPaneMinimized ? (
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
});
