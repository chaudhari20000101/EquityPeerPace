import type {
  GuidanceDriftQuarterPoint,
  GuidanceDriftSeriesData,
  GuidanceMetric,
} from '../../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatPercent,
} from '../../utils/formatters.ts';
import { isLowerBetterMetric } from '../../utils/guidance.ts';

export function formatDriftMetricValue(val: number, metric: GuidanceMetric): string {
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return formatPercent(val, 1);
  }
  if (metric === 'eps') return formatCurrencyInr(val, 1);
  if (metric === 'inventory_days') return `${formatIndianNumber(val, 0)} d`;
  return formatCrores(val, 0);
}

export function formatDriftSignedPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
}

interface DriftTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: GuidanceDriftQuarterPoint;
  }>;
  orderedMetrics: GuidanceMetric[];
  visibleMetrics: Set<GuidanceMetric>;
  drift: GuidanceDriftSeriesData;
}

export function GuidanceDriftTooltip({
  active,
  payload,
  orderedMetrics,
  visibleMetrics,
  drift,
}: DriftTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const activeDetails = orderedMetrics
    .filter((m) => visibleMetrics.has(m) && point.details[m] != null)
    .map((m) => point.details[m]!);

  if (activeDetails.length === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm dark:shadow-lg rounded-md p-3 text-xs min-w-[230px]">
      <div className="font-semibold text-slate-900 dark:text-slate-100 pb-1.5 mb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
        <span>{point.quarterLabel}</span>
        <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
          Actual vs. Midpoint
        </span>
      </div>
      <div className="space-y-2">
        {activeDetails.map((detail) => {
          const summary = drift.summaries[detail.metric];
          const lowerBetter = isLowerBetterMetric(detail.metric);
          const rawDrift = detail.driftPct ?? 0;
          const isFavorable = lowerBetter ? rawDrift < 0 : rawDrift > 0;
          const isUnfavorable = lowerBetter ? rawDrift > 0 : rawDrift < 0;
          return (
            <div key={detail.metric} className="space-y-0.5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: summary.color }}
                    aria-hidden="true"
                  />
                  <span>{summary.shortLabel}</span>
                  {detail.guidanceBasis === 'estimated' && (
                    <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                      Est.
                    </span>
                  )}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    isFavorable
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : isUnfavorable
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {formatDriftSignedPct(detail.driftPct)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pl-3.5">
                <span>Mid: {formatDriftMetricValue(detail.guidedMid, detail.metric)}</span>
                <span>Act: {formatDriftMetricValue(detail.actual, detail.metric)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
