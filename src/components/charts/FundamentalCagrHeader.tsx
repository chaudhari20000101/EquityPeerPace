import { BarChart3, ChevronDown, ChevronRight, Download, Info } from 'lucide-react';
import type {
  FundamentalCagrComparisonResult,
  FundamentalCagrMetric,
  FundamentalCagrSortMode,
} from '../../utils/fundamentalCagrComparison.ts';
import { formatPercent } from '../../utils/formatters.ts';

const METRIC_OPTIONS: { id: FundamentalCagrMetric; label: string }[] = [
  { id: 'revenue', label: 'Revenue' },
  { id: 'pat', label: 'PAT' },
];

const SORT_OPTIONS: { id: FundamentalCagrSortMode; label: string }[] = [
  { id: 'basket', label: 'Basket' },
  { id: 'cagr3y_desc', label: '3Y ↓' },
  { id: 'cagr5y_desc', label: '5Y ↓' },
  { id: 'accel_desc', label: 'Accel ↓' },
];

interface FundamentalCagrHeaderProps {
  metric: FundamentalCagrMetric;
  metricLabel: { short: string; full: string };
  sortMode: FundamentalCagrSortMode;
  isMinimized: boolean;
  peerCount: number;
  comparison: FundamentalCagrComparisonResult;
  bar3yColor: string;
  bar5yColor: string;
  onToggleMinimized: () => void;
  onMetricChange: (metric: FundamentalCagrMetric) => void;
  onSortChange: (sort: FundamentalCagrSortMode) => void;
  onExportCsv: () => void;
}

export function FundamentalCagrHeader({
  metric,
  metricLabel,
  sortMode,
  isMinimized,
  peerCount,
  comparison,
  bar3yColor,
  bar5yColor,
  onToggleMinimized,
  onMetricChange,
  onSortChange,
  onExportCsv,
}: FundamentalCagrHeaderProps) {
  return (
    <>
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onToggleMinimized}
            aria-expanded={!isMinimized}
            data-testid="rev-pat-cagr-minimize-btn"
            title={isMinimized ? 'Expand Revenue/PAT CAGR pane' : 'Minimize Revenue/PAT CAGR pane'}
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer shrink-0"
          >
            {isMinimized ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <BarChart3
            className={`w-4 h-4 shrink-0 ${
              metric === 'revenue'
                ? 'text-violet-700 dark:text-violet-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
            aria-hidden="true"
          />
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            {metricLabel.short} CAGR Comparison (3-Year vs. 5-Year)
          </h2>
          <span className="hidden md:inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-400 ml-2">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: bar3yColor }} />
              3Y CAGR
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: bar5yColor }} />
              5Y CAGR
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Select CAGR metric"
            className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5"
          >
            {METRIC_OPTIONS.map((opt) => {
              const active = metric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`rev-pat-cagr-metric-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onMetricChange(opt.id)}
                  className={`h-9 sm:h-auto px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer ${
                    active
                      ? opt.id === 'revenue'
                        ? 'bg-violet-700 text-white dark:bg-violet-600'
                        : 'bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Sort Revenue and PAT CAGR peers"
            className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5"
          >
            {SORT_OPTIONS.map((opt) => {
              const active = sortMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`rev-pat-cagr-sort-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onSortChange(opt.id)}
                  className={`h-9 sm:h-auto px-2.5 sm:px-2 py-1.5 sm:py-1 text-[11px] font-semibold rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            data-testid="rev-pat-cagr-export-csv-btn"
            disabled={!comparison.hasAnyData}
            title={`Export 3Y and 5Y ${metricLabel.short} CAGR comparison as CSV`}
            className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {!isMinimized && (
        <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/25 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex items-start gap-1.5 min-w-0">
            <Info className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Annual reported {metricLabel.full} from Screener Profit &amp; Loss (excludes TTM &amp; non-positive base/end years).
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums" aria-live="polite">
            <span data-testid="rev-pat-cagr-median-3y">
              Med 3Y:{' '}
              <strong
                className={
                  metric === 'revenue'
                    ? 'text-violet-700 dark:text-violet-400'
                    : 'text-amber-700 dark:text-amber-400'
                }
              >
                {comparison.median3yPct !== null ? formatPercent(comparison.median3yPct, 1, true) : '—'}
              </strong>
              <span className="text-slate-400 dark:text-slate-500"> ({comparison.valid3yCount}/{peerCount})</span>
            </span>
            <span data-testid="rev-pat-cagr-median-5y">
              Med 5Y:{' '}
              <strong
                className={
                  metric === 'revenue'
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-sky-700 dark:text-sky-400'
                }
              >
                {comparison.median5yPct !== null ? formatPercent(comparison.median5yPct, 1, true) : '—'}
              </strong>
              <span className="text-slate-400 dark:text-slate-500"> ({comparison.valid5yCount}/{peerCount})</span>
            </span>
          </div>
        </div>
      )}
    </>
  );
}
