import { memo } from 'react';
import { GripVertical } from 'lucide-react';
import type {
  CustomFormulaMetric,
  MetricCategory,
  MetricDefinition,
  MetricKey,
} from '../../types/financial.ts';
import type { VerticalWindow } from '../../utils/chartVerticalZoom.ts';
import { MetricSelectorDropdown } from '../MetricSelectorDropdown.tsx';
import { ChartPaneHeaderActions } from './ChartPaneHeaderActions.tsx';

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

      <ChartPaneHeaderActions
        paneId={paneId}
        idx={idx}
        totalPanes={totalPanes}
        hasAnyPlottedValue={hasAnyPlottedValue}
        hasGuidanceSeries={hasGuidanceSeries}
        isPaneMinimized={isPaneMinimized}
        isYZoomed={isYZoomed}
        yZoomLevel={yZoomLevel}
        canYZoomIn={canYZoomIn}
        canYPanUp={canYPanUp}
        canYPanDown={canYPanDown}
        onMovePane={onMovePane}
        onRemovePane={onRemovePane}
        onToggleMinimize={onToggleMinimize}
        onUpdateVerticalWindow={onUpdateVerticalWindow}
        onResetVerticalWindow={onResetVerticalWindow}
      />
    </div>
  );
});
