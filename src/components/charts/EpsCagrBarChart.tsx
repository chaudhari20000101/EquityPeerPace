import { memo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EpsCagrPeerEntry } from '../../utils/epsCagrComparison.ts';
import { EpsCagrTooltip } from './EpsCagrDetails.tsx';

export type EpsCagrChartDatum = EpsCagrPeerEntry & {
  cagr3yPlot: number | null;
  cagr5yPlot: number | null;
};

interface EpsCagrBarChartProps {
  chartData: EpsCagrChartDatum[];
  median3yPct: number | null;
  median5yPct: number | null;
  focalTicker: string | null;
  isDark: boolean;
  bar3yColor: string;
  bar3yMuted: string;
  bar5yColor: string;
  bar5yMuted: string;
  gridStroke: string;
  tickFill: string;
  onSelectFocalTicker?: (ticker: string) => void;
}

export const EpsCagrBarChart = memo(function EpsCagrBarChart({
  chartData,
  median3yPct,
  median5yPct,
  focalTicker,
  isDark,
  bar3yColor,
  bar3yMuted,
  bar5yColor,
  bar5yMuted,
  gridStroke,
  tickFill,
  onSelectFocalTicker,
}: EpsCagrBarChartProps) {
  return (
    <div
      className="h-[260px] md:h-[310px] w-full"
      role="region"
      aria-label="3-year and 5-year EPS CAGR bar chart"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{ top: 10, right: 20, left: 4, bottom: chartData.length > 8 ? 28 : 8 }}
          barGap={4}
          onClick={(state) => {
            const clickedTicker = (state as { activeLabel?: string } | null)?.activeLabel;
            if (clickedTicker && onSelectFocalTicker) {
              onSelectFocalTicker(clickedTicker);
            }
          }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
          <XAxis
            dataKey="ticker"
            tick={{
              fontSize: 11,
              fill: tickFill,
              fontFamily: 'IBM Plex Mono',
            }}
            interval={0}
            angle={chartData.length > 8 ? -32 : 0}
            textAnchor={chartData.length > 8 ? 'end' : 'middle'}
            height={chartData.length > 8 ? 50 : 28}
            axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
            tickLine={false}
          />
          <YAxis
            width={52}
            tickFormatter={(v) => `${v}%`}
            tick={{
              fontSize: 11,
              fill: tickFill,
              fontFamily: 'IBM Plex Mono',
            }}
            axisLine={false}
            tickLine={false}
          />
          <ReferenceLine y={0} stroke={isDark ? '#64748B' : '#94A3B8'} strokeWidth={1.2} />
          {median3yPct !== null && (
            <ReferenceLine
              y={median3yPct}
              stroke={bar3yColor}
              strokeDasharray="4 4"
              strokeOpacity={0.6}
            />
          )}
          {median5yPct !== null && (
            <ReferenceLine
              y={median5yPct}
              stroke={bar5yColor}
              strokeDasharray="4 4"
              strokeOpacity={0.6}
            />
          )}
          <Tooltip
            cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const entry = payload[0].payload as EpsCagrPeerEntry;
              return (
                <EpsCagrTooltip
                  entry={entry}
                  bar3yColor={bar3yColor}
                  bar5yColor={bar5yColor}
                />
              );
            }}
          />
          <Bar dataKey="cagr3yPlot" name="3Y EPS CAGR %" radius={[3, 3, 0, 0]} maxBarSize={28}>
            {chartData.map((entry) => {
              const isFocal = focalTicker === entry.ticker;
              return (
                <Cell
                  key={`3y-${entry.ticker}`}
                  fill={isFocal || !focalTicker ? bar3yColor : bar3yMuted}
                  fillOpacity={isFocal || !focalTicker ? 1 : 0.72}
                  cursor={onSelectFocalTicker ? 'pointer' : undefined}
                />
              );
            })}
          </Bar>
          <Bar dataKey="cagr5yPlot" name="5Y EPS CAGR %" radius={[3, 3, 0, 0]} maxBarSize={28}>
            {chartData.map((entry) => {
              const isFocal = focalTicker === entry.ticker;
              return (
                <Cell
                  key={`5y-${entry.ticker}`}
                  fill={isFocal || !focalTicker ? bar5yColor : bar5yMuted}
                  fillOpacity={isFocal || !focalTicker ? 1 : 0.72}
                  cursor={onSelectFocalTicker ? 'pointer' : undefined}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
});
