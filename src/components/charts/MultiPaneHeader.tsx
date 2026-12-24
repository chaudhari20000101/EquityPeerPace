import {
  Calculator,
  ChevronDown,
  ChevronRight,
  FileDown,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { SavedChartLayout } from '../../types/financial.ts';
import { ChartLayoutsPopover } from './ChartLayoutsPopover.tsx';

interface MultiPaneHeaderProps {
  paneCount: number;
  isSingleVisible: boolean;
  activeSoloTicker: string | null;
  effectiveFairComparison: boolean;
  useMultiYAxis: boolean;
  reportingLagDays: number;
  isCollapsed: boolean;
  onToggleCollapse?: () => void;
  savedLayouts: SavedChartLayout[];
  onApplyLayout?: (layout: SavedChartLayout) => void;
  onSaveLayout?: (name: string) => void;
  onDeleteLayout?: (id: string) => void;
  customMetricsCount: number;
  showCustomMetricButton: boolean;
  onOpenCustomModal: () => void;
  exportingPdf: boolean;
  canExportPdf: boolean;
  onExportPdf: () => void;
  isDefaultPanes: boolean;
  onResetDefaultPanes: () => void;
  onAddPane: () => void;
}

export function MultiPaneHeader({
  paneCount,
  isSingleVisible,
  activeSoloTicker,
  effectiveFairComparison,
  useMultiYAxis,
  reportingLagDays,
  isCollapsed,
  onToggleCollapse,
  savedLayouts,
  onApplyLayout,
  onSaveLayout,
  onDeleteLayout,
  customMetricsCount,
  showCustomMetricButton,
  onOpenCustomModal,
  exportingPdf,
  canExportPdf,
  onExportPdf,
  isDefaultPanes,
  onResetDefaultPanes,
  onAddPane,
}: MultiPaneHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div className="flex items-start gap-2 min-w-0">
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            data-testid="collapse-section-charts-btn"
            aria-expanded={!isCollapsed}
            title={isCollapsed ? 'Expand Charts section' : 'Collapse Charts section'}
            className="mt-0.5 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer shrink-0"
          >
            {isCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Synchronized Multi-Pane Line Charts
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Weekly aligned timeline ({paneCount} {paneCount === 1 ? 'pane' : 'panes'})
            {' · '}
            {isSingleVisible
              ? activeSoloTicker
                ? `Solo view (${activeSoloTicker}) · actual values`
                : 'Single-stock view · actual values'
              : effectiveFairComparison
                ? 'Indexed to 0% at zoomed window start'
                : useMultiYAxis
                  ? 'Independent Y-axis per peer (auto-fit to pane height)'
                  : 'Absolute values (shared Y-axis)'}
            {' · '}
            {reportingLagDays > 0
              ? `Quarterly results offset +${reportingLagDays}d for realistic announcement lag`
              : 'Quarterly results aligned to raw quarter-end dates'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onApplyLayout && (
          <ChartLayoutsPopover
            savedLayouts={savedLayouts}
            onApplyLayout={onApplyLayout}
            onSaveLayout={onSaveLayout}
            onDeleteLayout={onDeleteLayout}
          />
        )}

        {showCustomMetricButton && (
          <button
            type="button"
            data-testid="open-custom-ratio-btn"
            onClick={onOpenCustomModal}
            title="Define custom ratio formulas across metrics (e.g. P/E ÷ ROE or FCF conversion)"
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Calculator
              className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400"
              aria-hidden="true"
            />
            <span>Custom Ratio{customMetricsCount > 0 ? ` (${customMetricsCount})` : ''}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onExportPdf}
          disabled={exportingPdf || !canExportPdf}
          data-testid="export-charts-pdf-btn"
          title="Export current multi-pane charts, applied filters, zoom window, and visible guidance overlays as a high-resolution PDF report"
          className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed shadow-xs"
        >
          <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{exportingPdf ? 'Exporting PDF...' : 'Export PDF'}</span>
        </button>

        {!isDefaultPanes && (
          <button
            type="button"
            onClick={onResetDefaultPanes}
            data-testid="reset-default-panes-btn"
            title="Restore default parameter panes for this basket"
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>
        )}

        <button
          type="button"
          onClick={onAddPane}
          className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Chart Pane</span>
        </button>
      </div>
    </div>
  );
}
