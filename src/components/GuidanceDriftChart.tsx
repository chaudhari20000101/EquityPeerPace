import { useEffect, useState } from 'react';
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
import type { GuidanceDriftSeriesData, GuidanceMetric } from '../types/financial.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { GuidanceDriftTooltip } from './guidance/GuidanceDriftTooltip.tsx';
import {
  GuidanceDriftBiasStrip,
  GuidanceDriftEmptyState,
  GuidanceDriftHeader,
} from './guidance/GuidanceDriftChrome.tsx';

interface GuidanceDriftChartProps {
  ticker: string;
  drift: GuidanceDriftSeriesData;
  onLogQuarterCell: (metric: GuidanceMetric, quarterLabel: string) => void;
}

const DEFAULT_METRICS: GuidanceMetric[] = ['sales', 'opm', 'net_profit', 'eps'];


export function GuidanceDriftChart({
  ticker,
  drift,
  onLogQuarterCell,
}: GuidanceDriftChartProps) {
  const { isDark } = useTheme();
  const orderedMetrics =
    drift.activeMetrics && drift.activeMetrics.length > 0
      ? drift.activeMetrics
      : DEFAULT_METRICS;

  const [visibleMetrics, setVisibleMetrics] = useState<Set<GuidanceMetric>>(
    () => new Set<GuidanceMetric>(orderedMetrics),
  );

  // Auto-enable any newly activated expanded metrics when switching peers or logging new metrics
  const activeKey = orderedMetrics.join(',');
  useEffect(() => {
    setVisibleMetrics((prev) => {
      const next = new Set(prev);
      for (const m of orderedMetrics) {
        if (!DEFAULT_METRICS.includes(m)) {
          next.add(m);
        }
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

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
    for (const metric of orderedMetrics) {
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
      className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
      data-testid="guidance-drift-section"
    >
      <GuidanceDriftHeader
        ticker={ticker}
        drift={drift}
        orderedMetrics={orderedMetrics}
        visibleMetrics={visibleMetrics}
        onToggleMetric={toggleMetric}
      />

      {/* Chart Area or Empty State */}
      {hasData ? (
        <>
          <div
            className="w-full h-[230px]"
            data-testid="guidance-drift-chart"
            role="region"
            aria-label={`${ticker} guidance drift trend chart`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={drift.points}
                margin={{ top: 10, right: 24, left: 4, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? '#1E293B' : '#E2E8F0'}
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  padding={{ left: 20, right: 28 }}
                  tick={{
                    fill: isDark ? '#94A3B8' : '#475569',
                    fontSize: 11,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[-yBound, yBound]}
                  ticks={yTicks}
                  tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v}%`}
                  tick={{
                    fill: isDark ? '#94A3B8' : '#64748B',
                    fontSize: 11,
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <ReferenceLine
                  y={0}
                  stroke={isDark ? '#94A3B8' : '#64748B'}
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
                <Tooltip
                  content={
                    <GuidanceDriftTooltip
                      orderedMetrics={orderedMetrics}
                      visibleMetrics={visibleMetrics}
                      drift={drift}
                    />
                  }
                />
                {orderedMetrics.map((metric) => {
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
                        fill: isDark ? '#0F172A' : '#FFFFFF',
                        stroke: summary.color,
                        strokeWidth: 2,
                      }}
                      activeDot={{
                        r: 5.5,
                        fill: summary.color,
                        stroke: isDark ? '#0F172A' : '#FFFFFF',
                        strokeWidth: 2,
                      }}
                      isAnimationActive={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>

          <GuidanceDriftBiasStrip
            drift={drift}
            orderedMetrics={orderedMetrics}
            visibleMetrics={visibleMetrics}
          />
        </>
      ) : (
        <GuidanceDriftEmptyState
          ticker={ticker}
          latestQuarterLabel={latestQuarterLabel}
          onLogQuarterCell={onLogQuarterCell}
        />
      )}
    </div>
  );
}
