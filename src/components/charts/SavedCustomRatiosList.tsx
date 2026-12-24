import { Trash2 } from 'lucide-react';
import type { CustomFormulaMetric, MetricUnit } from '../../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
} from '../../utils/formatters.ts';

export function formatFormulaPreviewValue(val: number | null, unit: MetricUnit): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (unit === '%') return formatPercent(val, 1);
  if (unit === 'Cr') return formatCrores(val, 0);
  if (unit === 'INR') return formatCurrencyInr(val, 1);
  return formatMultiple(val, 2);
}

interface CustomFormulaPreviewProps {
  items: { ticker: string; value: number | null }[];
  unit: MetricUnit;
}

export function CustomFormulaPreview({ items, unit }: CustomFormulaPreviewProps) {
  if (items.length === 0) return null;
  return (
    <div
      data-testid="custom-ratio-preview"
      className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60"
    >
      <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
        Latest Computed Values Across Active Peers
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
        {items.map((item) => (
          <span key={item.ticker} className="text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {item.ticker}:
            </span>{' '}
            {formatFormulaPreviewValue(item.value, unit)}
          </span>
        ))}
      </div>
    </div>
  );
}

interface SavedCustomRatiosListProps {
  customMetrics: CustomFormulaMetric[];
  onDeleteCustomMetric: (key: CustomFormulaMetric['key']) => void;
  onAddPaneWithMetric?: (key: CustomFormulaMetric['key']) => void;
  onClose: () => void;
}

export function SavedCustomRatiosList({
  customMetrics,
  onDeleteCustomMetric,
  onAddPaneWithMetric,
  onClose,
}: SavedCustomRatiosListProps) {
  if (customMetrics.length === 0) return null;
  return (
    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Saved Custom Ratios ({customMetrics.length})
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded">
        {customMetrics.map((m) => (
          <div
            key={m.key}
            className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
          >
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {m.label}{' '}
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  ({m.unit})
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {m.formula}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onAddPaneWithMetric && (
                <button
                  type="button"
                  onClick={() => {
                    onAddPaneWithMetric(m.key);
                    onClose();
                  }}
                  className="h-9 sm:h-7 px-2.5 sm:px-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
                >
                  + Chart
                </button>
              )}
              <button
                type="button"
                onClick={() => onDeleteCustomMetric(m.key)}
                aria-label={`Delete ${m.label}`}
                className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
