import {
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { getPeerColor } from '../../utils/formatters.ts';
import type { ValuationGrowthScatterPoint } from '../../utils/valuationScenarios.ts';
import { ScatterTooltipCard } from './ScatterTooltipCard.tsx';
import { formatScatterAxisVal } from './scatterDomainHelpers.ts';

interface ScatterPlotAreaProps {
  points: ValuationGrowthScatterPoint[];
  xLabel: string;
  xShortLabel: string;
  xUnit: 'x' | '%';
  yShortLabel: string;
  yUnit: 'x' | '%';
  lowerIsBetter: boolean;
  medianX: number | null;
  medianY: number | null;
  quadrantLabels: {
    topLeft: string;
    topRight: string;
    bottomLeft: string;
    bottomRight: string;
  };
  domains: { xMin: number; xMax: number; yMin: number; yMax: number };
  focalTicker: string | null;
  isDark: boolean;
  onFocusPeer: (ticker: string) => void;
  getQuadrantTone: (q: ValuationGrowthScatterPoint['quadrant']) => string;
  getQuadrantName: (q: ValuationGrowthScatterPoint['quadrant']) => string;
}

export function ScatterPlotArea({
  points,
  xLabel,
  xShortLabel,
  xUnit,
  yShortLabel,
  yUnit,
  lowerIsBetter,
  medianX,
  medianY,
  quadrantLabels,
  domains,
  focalTicker,
  isDark,
  onFocusPeer,
  getQuadrantTone,
  getQuadrantName,
}: ScatterPlotAreaProps) {
  return (
    <div className="lg:col-span-8">
      <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">
        <span>{quadrantLabels.topLeft}</span>
        <span>{quadrantLabels.topRight}</span>
      </div>

      <div
        className="h-[340px] sm:h-[370px] w-full border border-slate-100 dark:border-slate-800 rounded-md bg-slate-50/30 dark:bg-slate-950/30"
        role="region"
        aria-label="Valuation versus growth scatter chart"
      >
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 20, right: 26, bottom: 26, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1E293B' : '#E2E8F0'} />

            {medianX !== null && medianY !== null && (
              <ReferenceArea
                x1={lowerIsBetter ? domains.xMin : medianX}
                x2={lowerIsBetter ? medianX : domains.xMax}
                y1={medianY}
                y2={domains.yMax}
                fill={isDark ? '#064E3B' : '#ECFDF5'}
                fillOpacity={isDark ? 0.25 : 0.6}
              />
            )}

            <XAxis
              type="number"
              dataKey="x"
              name={xShortLabel}
              domain={[domains.xMin, domains.xMax]}
              tickFormatter={(v) => formatScatterAxisVal(Number(v), xUnit)}
              tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B', fontFamily: 'IBM Plex Mono' }}
              stroke={isDark ? '#334155' : '#CBD5E1'}
              label={{
                value: xLabel,
                position: 'insideBottom',
                offset: -16,
                fill: isDark ? '#94A3B8' : '#475569',
                fontSize: 11,
                fontWeight: 600,
              }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name={yShortLabel}
              domain={[domains.yMin, domains.yMax]}
              tickFormatter={(v) => formatScatterAxisVal(Number(v), yUnit)}
              tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B', fontFamily: 'IBM Plex Mono' }}
              stroke={isDark ? '#334155' : '#CBD5E1'}
              width={52}
              label={{
                value: yShortLabel,
                angle: -90,
                position: 'insideLeft',
                offset: 6,
                fill: isDark ? '#94A3B8' : '#475569',
                fontSize: 11,
                fontWeight: 600,
                style: { textAnchor: 'middle' },
              }}
            />
            <ZAxis type="number" dataKey="z" range={[110, 560]} />

            {medianX !== null && (
              <ReferenceLine
                x={medianX}
                stroke={isDark ? '#64748B' : '#94A3B8'}
                strokeDasharray="4 4"
                strokeWidth={1.25}
                label={{
                  value: `Med ${formatScatterAxisVal(medianX, xUnit)}`,
                  position: 'insideTopRight',
                  fill: isDark ? '#CBD5E1' : '#475569',
                  fontSize: 10,
                  fontFamily: 'IBM Plex Mono',
                }}
              />
            )}
            {medianY !== null && (
              <ReferenceLine
                y={medianY}
                stroke={isDark ? '#64748B' : '#94A3B8'}
                strokeDasharray="4 4"
                strokeWidth={1.25}
                label={{
                  value: `Med ${formatScatterAxisVal(medianY, yUnit)}`,
                  position: 'insideTopLeft',
                  fill: isDark ? '#CBD5E1' : '#475569',
                  fontSize: 10,
                  fontFamily: 'IBM Plex Mono',
                }}
              />
            )}

            <Tooltip
              cursor={{ strokeDasharray: '3 3', stroke: isDark ? '#475569' : '#94A3B8' }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const pt = payload[0]?.payload as ValuationGrowthScatterPoint | undefined;
                if (!pt) return null;
                return (
                  <ScatterTooltipCard
                    point={pt}
                    xLabel={xShortLabel}
                    xUnit={xUnit}
                    yLabel={yShortLabel}
                    yUnit={yUnit}
                    quadrantLabel={getQuadrantName(pt.quadrant)}
                    quadrantToneClass={getQuadrantTone(pt.quadrant)}
                  />
                );
              }}
            />

            <Scatter
              data={points}
              onClick={(entry) => {
                const pt = entry?.payload as ValuationGrowthScatterPoint | undefined;
                if (pt?.ticker) onFocusPeer(pt.ticker);
              }}
              className="cursor-pointer"
            >
              {points.map((pt) => {
                const color = getPeerColor(pt.peerIndex, isDark);
                const isFocal = focalTicker === pt.ticker;
                return (
                  <Cell
                    key={pt.ticker}
                    fill={color}
                    fillOpacity={focalTicker && !isFocal ? 0.55 : 0.9}
                    stroke={isFocal ? (isDark ? '#F8FAFC' : '#0F172A') : isDark ? '#0F172A' : '#FFFFFF'}
                    strokeWidth={isFocal ? 2.2 : 1.25}
                  />
                );
              })}
              <LabelList
                dataKey="ticker"
                position="top"
                offset={8}
                style={{
                  fontSize: 10,
                  fontFamily: 'IBM Plex Mono',
                  fontWeight: 600,
                  fill: isDark ? '#E2E8F0' : '#1E293B',
                  pointerEvents: 'none',
                }}
              />
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 px-1">
        <span>{quadrantLabels.bottomLeft}</span>
        <span>{quadrantLabels.bottomRight}</span>
      </div>
    </div>
  );
}
