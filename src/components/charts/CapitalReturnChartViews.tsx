import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getPeerColor } from '../../utils/formatters.ts';
import type { PeerCapitalReturnSummary } from '../../utils/capitalReturnTrend.ts';
import { CapitalReturnTooltip } from './CapitalReturnDetails.tsx';

interface CapitalReturnChartViewsProps {
  viewMode: 'trend' | 'compare';
  summaries: PeerCapitalReturnSummary[];
  trendSeries: Array<Record<string, string | number | null>>;
  compareSeries: Array<{ ticker: string; ROCE: number | null; ROE: number | null }>;
  activeMedian: number | null;
  focalTicker: string | null;
  isDark: boolean;
  onSelectFocalTicker?: (ticker: string) => void;
}

export function CapitalReturnChartViews({
  viewMode,
  summaries,
  trendSeries,
  compareSeries,
  activeMedian,
  focalTicker,
  isDark,
  onSelectFocalTicker,
}: CapitalReturnChartViewsProps) {
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const tickFill = isDark ? '#94A3B8' : '#64748B';
  const roceBarFill = isDark ? '#38BDF8' : '#0284C7';
  const roeBarFill = isDark ? '#A78BFA' : '#7C3AED';
  const medianStroke = isDark ? '#FBBF24' : '#D97706';

  return (
    <div className="p-4">
      {viewMode === 'trend' ? (
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendSeries} margin={{ top: 10, right: 20, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: tickFill }} stroke={gridStroke} />
              <YAxis
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11, fill: tickFill }}
                stroke={gridStroke}
                width={46}
              />
              <Tooltip content={<CapitalReturnTooltip />} />
              {activeMedian !== null && (
                <ReferenceLine
                  y={activeMedian}
                  stroke={medianStroke}
                  strokeDasharray="4 4"
                  label={{
                    value: `Med ${activeMedian.toFixed(1)}%`,
                    position: 'insideTopRight',
                    fill: medianStroke,
                    fontSize: 10,
                  }}
                />
              )}
              {summaries.map((s, idx) => {
                const isFocal = s.ticker === focalTicker;
                return (
                  <Line
                    key={s.ticker}
                    type="monotone"
                    dataKey={s.ticker}
                    name={s.ticker}
                    stroke={getPeerColor(idx, isDark)}
                    strokeWidth={isFocal ? 2.5 : 1.75}
                    dot={{ r: isFocal ? 3.5 : 2.5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={compareSeries} margin={{ top: 10, right: 20, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="ticker" tick={{ fontSize: 11, fill: tickFill }} stroke={gridStroke} />
              <YAxis
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11, fill: tickFill }}
                stroke={gridStroke}
                width={46}
              />
              <Tooltip content={<CapitalReturnTooltip />} />
              <Bar
                dataKey="ROCE"
                name="ROCE %"
                fill={roceBarFill}
                radius={[3, 3, 0, 0]}
                maxBarSize={36}
                isAnimationActive={false}
                onClick={(barData) => {
                  const ticker = (barData?.payload as { ticker?: string } | undefined)?.ticker;
                  if (ticker) onSelectFocalTicker?.(ticker);
                }}
              />
              <Bar
                dataKey="ROE"
                name="ROE %"
                fill={roeBarFill}
                radius={[3, 3, 0, 0]}
                maxBarSize={36}
                isAnimationActive={false}
                onClick={(barData) => {
                  const ticker = (barData?.payload as { ticker?: string } | undefined)?.ticker;
                  if (ticker) onSelectFocalTicker?.(ticker);
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
