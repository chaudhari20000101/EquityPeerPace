import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus } from 'lucide-react';
import type {
  GuidanceDriftQuarterPoint,
  GuidanceDriftSeriesData,
  GuidanceMetric,
} from '../types/financial.ts';
import { formatCrores, formatCurrencyInr, formatPercent } from '../utils/formatters.ts';

interface GuidanceDriftChartProps {
  ticker: string;
  drift: GuidanceDriftSeriesData;
  onLogQuarterCell: (metric: GuidanceMetric, quarterLabel: string) => void;
}

const ORDERED_METRICS: GuidanceMetric[] = ['sales', 'opm', 'net_profit', 'eps'];

function formatMetricUnitValue(val: number, metric: GuidanceMetric): string {
  if (metric === 'opm') return formatPercent(val, 1);
  if (metric === 'eps') return formatCurrencyInr(val, 1);
  return formatCrores(val, 0);
}

function formatSignedPct(val: number | null): string {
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
  visibleMetrics: Set<GuidanceMetric>;
  drift: GuidanceDriftSeriesData;
}

function DriftTooltip({ active, payload, visibleMetrics, drift }: DriftTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const activeDetails = ORDERED_METRICS.filter(
    (m) => visibleMetrics.has(m) && point.details[m] != null,
  ).map((m) => point.details[m]!);

  if (activeDetails.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 shadow-sm rounded-md p-3 text-xs min-w-[230px]">
      <div className="font-semibold text-slate-900 pb-1.5 mb-2 border-b border-slate-100 flex items-center justify-between gap-4">
        <span>{point.quarterLabel}</span>
        <span className="text-[11px] font-normal text-slate-500">Actual vs. Midpoint</span>
      </div>
      <div className="space-y-2">
        {activeDetails.map((detail) => {
          const summary = drift.summaries[detail.metric];
          const isPositive = (detail.driftPct ?? 0) > 0;
          const isNegative = (detail.driftPct ?? 0) < 0;
          return (
            <div key={detail.metric} className="space-y-0.5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: summary.color }}
                    aria-hidden="true"
                  />
                  <span>{summary.shortLabel}</span>
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    isPositive
                      ? 'text-emerald-700'
                      : isNegative
                        ? 'text-red-700'
                        : 'text-slate-700'
                  }`}
                >
                  {formatSignedPct(detail.driftPct)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums pl-3.5">
                <span>Mid: {formatMetricUnitValue(detail.guidedMid, detail.metric)}</span>
                <span>Act: {formatMetricUnitValue(detail.actual, detail.metric)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GuidanceDriftChart({
  ticker,
  drift,
  onLogQuarterCell,
}: GuidanceDriftChartProps) {
  const [visibleMetrics, setVisibleMetrics] = useState<Set<GuidanceMetric>>(
    () => new Set<GuidanceMetric>(ORDERED_METRICS),
  );

  const toggleMetric = (metric: GuidanceMetric) => {
    setVisibleMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(metric)) {
        if (next.size <= 1) return prev; // Keep at least 1 metric visible
        next.delete(metric);
      } else {
        next.add(metric);
      }
      return next;
    });
  };

  const hasData = drift.totalEvaluatedPoints > 0;
  const latestQuarterLabel =
    drift.points[drift.points.length - 1]?.quarterLabel ?? 'Sep 2025';

  // Compute clean symmetric or padded Y-domain so 0% baseline is always clearly framed
  const activeValues: number[] = [];
  for (const pt of drift.points) {
    for (const metric of ORDERED_METRICS) {
      if (!visibleMetrics.has(metric)) continue;
      const v = pt[metric];
      if (typeof v === 'number' && Number.isFinite(v)) activeValues.push(v);
    }
  }
  const maxAbs = activeValues.reduce((acc, v) => Math.max(acc, Math.abs(v)), 0);
  const yBound = Math.max(10, Math.ceil((maxAbs * 1.2) / 10) * 10);
  const yTicks = [-yBound, -yBound / 2, 0, yBound / 2, yBound];

  return (
    <div
      className="px-5 py-4 border-b border-slate-200 bg-white space-y-3"
      data-testid="guidance-drift-section"
    >
      {/* Header Row + Metric Toggles */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h4 className="font-display text-sm font-bold text-slate-900">
              Guidance Drift Trend — {ticker} (Last 4 Quarters)
            </h4>
            {drift.overallAvgDriftPct !== null && (
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                · Avg Delta:{' '}
                <strong
                  className={
                    drift.overallAvgDriftPct > 0
                      ? 'text-emerald-700'
                      : drift.overallAvgDriftPct < 0
                        ? 'text-red-700'
                        : 'text-slate-800'
                  }
                >
                  {formatSignedPct(drift.overallAvgDriftPct)}
                </strong>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Percentage delta between reported actuals and management&apos;s guidance midpoint ·
            Above 0% indicates conservative guidance (beat), below 0% indicates over-estimation
          </p>
        </div>

        {/* Metric Toggle Controls */}
        <div
          className="flex flex-wrap items-center gap-1.5 shrink-0"
          role="group"
          aria-label="Toggle Guidance Drift metric lines"
          data-testid="guidance-drift-toggles"
        >
          {ORDERED_METRICS.map((metric) => {
            const summary = drift.summaries[metric];
            const isActive = visibleMetrics.has(metric);
            const hasMetricPoints = summary.evaluatedQuarters > 0;
            return (
              <button
                key={metric}
                type="button"
                onClick={() => toggleMetric(metric)}
                aria-pressed={isActive}
                data-testid={`drift-toggle-${metric}`}
                title={
                  hasMetricPoints
                    ? `${summary.label}: Avg drift ${formatSignedPct(summary.avgDriftPct)} (${summary.evaluatedQuarters}Q)`
                    : `${summary.label}: No evaluated quarters yet`
                }
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-300 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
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
                      isActive ? 'opacity-85' : 'text-slate-500'
                    }`}
                  >
                    {formatSignedPct(summary.avgDriftPct)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Area or Empty State */}
      {hasData ? (
        <>
          <div className="w-full h-[230px]" data-testid="guidance-drift-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={drift.points}
                margin={{ top: 10, right: 24, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  padding={{ left: 20, right: 28 }}
                  tick={{ fill: '#475569', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[-yBound, yBound]}
                  ticks={yTicks}
                  tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v}%`}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <ReferenceLine
                  y={0}
                  stroke="#64748B"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
                <Tooltip
                  content={
                    <DriftTooltip visibleMetrics={visibleMetrics} drift={drift} />
                  }
                />
                {ORDERED_METRICS.map((metric) => {
                  if (!visibleMetrics.has(metric)) return null;
                  const summary = drift.summaries[metric];
                  return (
                    <Line
                      key={metric}
                      type="monotone"
                      dataKey={metric}
                      name={summary.shortLabel}
                      stroke={summary.color}
                      strokeWidth={2.25}
                      connectNulls
                      dot={{
                        r: 4,
                        fill: '#FFFFFF',
                        stroke: summary.color,
                        strokeWidth: 2,
                      }}
                      activeDot={{
                        r: 5.5,
                        fill: summary.color,
                        stroke: '#FFFFFF',
                        strokeWidth: 2,
                      }}
                      isAnimationActive={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Quiet Inline Metric Bias Strip */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
            {ORDERED_METRICS.map((metric) => {
              const s = drift.summaries[metric];
              const active = visibleMetrics.has(metric);
              return (
                <div
                  key={metric}
                  className={`inline-flex items-center gap-1.5 ${
                    active ? 'opacity-100' : 'opacity-45'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: s.color }}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-slate-800">{s.shortLabel}:</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatSignedPct(s.avgDriftPct)}
                  </span>
                  <span className="text-slate-400">({s.bias})</span>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div
          className="py-6 px-4 bg-slate-50/70 border border-dashed border-slate-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          data-testid="guidance-drift-empty"
        >
          <div className="text-xs text-slate-600 space-y-0.5">
            <div className="font-semibold text-slate-800">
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
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Log {latestQuarterLabel} Guidance</span>
          </button>
        </div>
      )}
    </div>
  );
}
