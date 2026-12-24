import { Plus } from 'lucide-react';
import type { GuidanceDriftSeriesData, GuidanceMetric } from '../../types/financial.ts';
import { formatDriftSignedPct } from './GuidanceDriftTooltip.tsx';

interface GuidanceDriftHeaderProps {
  ticker: string;
  drift: GuidanceDriftSeriesData;
  orderedMetrics: GuidanceMetric[];
  visibleMetrics: Set<GuidanceMetric>;
  onToggleMetric: (metric: GuidanceMetric) => void;
}

export function GuidanceDriftHeader({
  ticker,
  drift,
  orderedMetrics,
  visibleMetrics,
  onToggleMetric,
}: GuidanceDriftHeaderProps) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Guidance Drift Trend — {ticker} (Last 4 Quarters)
          </h4>
          {drift.overallAvgDriftPct !== null && (
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              · Avg Delta:{' '}
              <strong
                className={
                  drift.overallAvgDriftPct > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : drift.overallAvgDriftPct < 0
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-800 dark:text-slate-200'
                }
              >
                {formatDriftSignedPct(drift.overallAvgDriftPct)}
              </strong>
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Percentage delta between reported actuals and management&apos;s guidance midpoint · Above
          0% indicates conservative guidance (beat), below 0% indicates over-estimation
        </p>
      </div>

      <div
        className="flex flex-wrap items-center gap-1.5 shrink-0"
        role="group"
        aria-label="Toggle Guidance Drift metric lines"
        data-testid="guidance-drift-toggles"
      >
        {orderedMetrics.map((metric) => {
          const summary = drift.summaries[metric];
          const isActive = visibleMetrics.has(metric);
          const hasMetricPoints = summary.evaluatedQuarters > 0;
          return (
            <button
              key={metric}
              type="button"
              onClick={() => onToggleMetric(metric)}
              aria-pressed={isActive}
              data-testid={`drift-toggle-${metric}`}
              title={
                hasMetricPoints
                  ? `${summary.label}: Avg drift ${formatDriftSignedPct(summary.avgDriftPct)} (${summary.evaluatedQuarters}Q)`
                  : `${summary.label}: No evaluated quarters yet`
              }
              className={`inline-flex items-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
                isActive
                  ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-950'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: summary.color }}
                aria-hidden="true"
              />
              <span>{summary.shortLabel}</span>
              {summary.avgDriftPct !== null && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? 'opacity-85' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {formatDriftSignedPct(summary.avgDriftPct)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function GuidanceDriftBiasStrip({
  drift,
  orderedMetrics,
  visibleMetrics,
}: {
  drift: GuidanceDriftSeriesData;
  orderedMetrics: GuidanceMetric[];
  visibleMetrics: Set<GuidanceMetric>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
      {orderedMetrics.map((metric) => {
        const s = drift.summaries[metric];
        const active = visibleMetrics.has(metric);
        return (
          <div
            key={metric}
            className={`inline-flex items-center gap-1.5 ${active ? 'opacity-100' : 'opacity-45'}`}
          >
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{ backgroundColor: s.color }}
              aria-hidden="true"
            />
            <span className="font-medium text-slate-800 dark:text-slate-200">{s.shortLabel}:</span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatDriftSignedPct(s.avgDriftPct)}
            </span>
            <span className="text-slate-400 dark:text-slate-500">({s.bias})</span>
          </div>
        );
      })}
    </div>
  );
}

export function GuidanceDriftEmptyState({
  ticker,
  latestQuarterLabel,
  onLogQuarterCell,
}: {
  ticker: string;
  latestQuarterLabel: string;
  onLogQuarterCell: (metric: GuidanceMetric, quarterLabel: string) => void;
}) {
  return (
    <div
      className="py-6 px-4 bg-slate-50/70 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      data-testid="guidance-drift-empty"
    >
      <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
        <div className="font-semibold text-slate-800 dark:text-slate-200">
          No quarterly guidance midpoints evaluated for {ticker} yet
        </div>
        <div>
          Log or extract quarterly guidance ranges across the last 4 reported quarters to plot
          historical Actual vs. Midpoint drift (%).
        </div>
      </div>
      <button
        type="button"
        onClick={() => onLogQuarterCell('sales', latestQuarterLabel)}
        className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer self-start sm:self-auto"
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Log {latestQuarterLabel} Guidance</span>
      </button>
    </div>
  );
}
