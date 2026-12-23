import { useMemo, useState } from 'react';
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
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { getPeerColor } from '../utils/formatters.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import { ScatterTooltipCard } from './scatter/ScatterTooltipCard.tsx';
import { ScatterQuadrantSidebar } from './scatter/ScatterQuadrantSidebar.tsx';
import {
  ScatterControlsBar,
  ScatterMobilePresetStrip,
} from './scatter/ScatterControlsBar.tsx';
import {
  buildValuationGrowthScatter,
  generateScatterCsv,
  type ScatterMetricId,
  type ValuationGrowthScatterPoint,
} from '../utils/valuationScenarios.ts';
import { useTheme } from '../context/ThemeContext.tsx';

interface ValuationGrowthScatterProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}

function formatAxisVal(value: number, unit: 'x' | '%'): string {
  return unit === 'x' ? `${Math.round(value * 10) / 10}x` : `${Math.round(value * 10) / 10}%`;
}

export function ValuationGrowthScatter({
  peers,
  guidanceByTicker,
  credibilityByTicker,
  focalTicker,
  onFocusPeer,
}: ValuationGrowthScatterProps) {
  const { isDark } = useTheme();
  const [xMetric, setXMetric] = useState<ScatterMetricId>('ttm_pe');
  const [yMetric, setYMetric] = useState<ScatterMetricId>('sales_growth_yoy');
  const [exported, setExported] = useState(false);

  const scatter = useMemo(
    () =>
      buildValuationGrowthScatter({
        peers,
        xMetric,
        yMetric,
        guidanceByTicker,
        credibilityByTicker,
      }),
    [peers, xMetric, yMetric, guidanceByTicker, credibilityByTicker],
  );

  const domains = useMemo(() => {
    if (scatter.points.length === 0) {
      return {
        xMin: 0,
        xMax: 50,
        yMin: 0,
        yMax: 40,
      };
    }
    const xs = scatter.points.map((p) => p.x);
    const ys = scatter.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const padX = Math.max((maxX - minX) * 0.16, Math.abs(maxX) * 0.08, 2);
    const padY = Math.max((maxY - minY) * 0.18, Math.abs(maxY) * 0.08, 2);
    return {
      xMin: scatter.xDef.unit === 'x' ? Math.max(0, Math.floor(minX - padX)) : Math.floor(minX - padX),
      xMax: Math.ceil(maxX + padX),
      yMin: Math.floor(minY - padY),
      yMax: Math.ceil(maxY + padY),
    };
  }, [scatter.points, scatter.xDef.unit]);

  const handleExportCsv = () => {
    if (scatter.points.length === 0) return;
    const csv = generateScatterCsv(scatter);
    const slug = peers
      .slice(0, 4)
      .map((p) => p.ticker.toLowerCase())
      .join('-');
    triggerCsvDownload(csv, `equitypeerpace-scatter-${slug || 'basket'}.csv`);
    setExported(true);
    window.setTimeout(() => setExported(false), 2000);
  };

  const handleApplyPreset = (nextX: ScatterMetricId, nextY: ScatterMetricId) => {
    setXMetric(nextX);
    setYMetric(nextY);
  };

  const quadrantTone = (q: ValuationGrowthScatterPoint['quadrant']) => {
    if (q === 'ideal') return 'text-emerald-700 dark:text-emerald-400';
    if (q === 'premium_growth') return 'text-blue-700 dark:text-blue-400';
    if (q === 'cheap_slow') return 'text-amber-700 dark:text-amber-400';
    return 'text-red-700 dark:text-red-400';
  };

  const quadrantName = (q: ValuationGrowthScatterPoint['quadrant']) => {
    const l = scatter.quadrantLabels;
    if (scatter.xDef.lowerIsBetter) {
      if (q === 'ideal') return l.topLeft;
      if (q === 'premium_growth') return l.topRight;
      if (q === 'cheap_slow') return l.bottomLeft;
      return l.bottomRight;
    }
    if (q === 'ideal') return l.topRight;
    if (q === 'premium_growth') return l.topLeft;
    if (q === 'cheap_slow') return l.bottomRight;
    return l.bottomLeft;
  };

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
      data-testid="valuation-growth-scatter-panel"
    >
      <ScatterControlsBar
        xMetric={xMetric}
        yMetric={yMetric}
        hasPoints={scatter.points.length > 0}
        exported={exported}
        onChangeX={setXMetric}
        onChangeY={setYMetric}
        onApplyPreset={handleApplyPreset}
        onExportCsv={handleExportCsv}
      />

      {/* Main Content */}
      <div className="p-4">
        <ScatterMobilePresetStrip
          xMetric={xMetric}
          yMetric={yMetric}
          onApplyPreset={handleApplyPreset}
        />

        {scatter.points.length === 0 ? (
          <div className="h-[340px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-md px-4">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No peers have both {scatter.xDef.shortLabel} and {scatter.yDef.shortLabel}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
              Forward metrics require imported management guidance. Switch to{' '}
              <button
                type="button"
                onClick={() => handleApplyPreset('ttm_pe', 'sales_growth_yoy')}
                className="text-blue-700 dark:text-blue-400 underline font-medium cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                P/E vs Sales YoY
              </button>{' '}
              or load guidance for this peer basket.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-8">
              {/* Top quadrant key */}
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">
                <span>{scatter.quadrantLabels.topLeft}</span>
                <span>{scatter.quadrantLabels.topRight}</span>
              </div>

              <div
                className="h-[340px] sm:h-[370px] w-full border border-slate-100 dark:border-slate-800 rounded-md bg-slate-50/30 dark:bg-slate-950/30"
                role="region"
                aria-label="Valuation versus growth scatter chart"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 20, right: 26, bottom: 26, left: 10 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#1E293B' : '#E2E8F0'}
                    />

                    {/* Subtle tint for the ideal quadrant */}
                    {scatter.medianX !== null && scatter.medianY !== null && (
                      <ReferenceArea
                        x1={scatter.xDef.lowerIsBetter ? domains.xMin : scatter.medianX}
                        x2={scatter.xDef.lowerIsBetter ? scatter.medianX : domains.xMax}
                        y1={scatter.medianY}
                        y2={domains.yMax}
                        fill={isDark ? '#064E3B' : '#ECFDF5'}
                        fillOpacity={isDark ? 0.25 : 0.6}
                      />
                    )}

                    <XAxis
                      type="number"
                      dataKey="x"
                      name={scatter.xDef.shortLabel}
                      domain={[domains.xMin, domains.xMax]}
                      tickFormatter={(v) => formatAxisVal(Number(v), scatter.xDef.unit)}
                      tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B', fontFamily: 'IBM Plex Mono' }}
                      stroke={isDark ? '#334155' : '#CBD5E1'}
                      label={{
                        value: scatter.xDef.label,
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
                      name={scatter.yDef.shortLabel}
                      domain={[domains.yMin, domains.yMax]}
                      tickFormatter={(v) => formatAxisVal(Number(v), scatter.yDef.unit)}
                      tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B', fontFamily: 'IBM Plex Mono' }}
                      stroke={isDark ? '#334155' : '#CBD5E1'}
                      width={52}
                      label={{
                        value: scatter.yDef.shortLabel,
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

                    {scatter.medianX !== null && (
                      <ReferenceLine
                        x={scatter.medianX}
                        stroke={isDark ? '#64748B' : '#94A3B8'}
                        strokeDasharray="4 4"
                        strokeWidth={1.25}
                        label={{
                          value: `Med ${formatAxisVal(scatter.medianX, scatter.xDef.unit)}`,
                          position: 'insideTopRight',
                          fill: isDark ? '#CBD5E1' : '#475569',
                          fontSize: 10,
                          fontFamily: 'IBM Plex Mono',
                        }}
                      />
                    )}
                    {scatter.medianY !== null && (
                      <ReferenceLine
                        y={scatter.medianY}
                        stroke={isDark ? '#64748B' : '#94A3B8'}
                        strokeDasharray="4 4"
                        strokeWidth={1.25}
                        label={{
                          value: `Med ${formatAxisVal(scatter.medianY, scatter.yDef.unit)}`,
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
                            xLabel={scatter.xDef.shortLabel}
                            xUnit={scatter.xDef.unit}
                            yLabel={scatter.yDef.shortLabel}
                            yUnit={scatter.yDef.unit}
                            quadrantLabel={quadrantName(pt.quadrant)}
                            quadrantToneClass={quadrantTone(pt.quadrant)}
                          />
                        );
                      }}
                    />

                    <Scatter
                      data={scatter.points}
                      onClick={(entry) => {
                        const pt = entry?.payload as ValuationGrowthScatterPoint | undefined;
                        if (pt?.ticker) onFocusPeer(pt.ticker);
                      }}
                      className="cursor-pointer"
                    >
                      {scatter.points.map((pt) => {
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
                <span>{scatter.quadrantLabels.bottomLeft}</span>
                <span>{scatter.quadrantLabels.bottomRight}</span>
              </div>
            </div>

            <ScatterQuadrantSidebar
              points={scatter.points}
              omittedTickers={scatter.omittedTickers}
              xUnit={scatter.xDef.unit}
              yUnit={scatter.yDef.unit}
              focalTicker={focalTicker}
              isDark={isDark}
              onFocusPeer={onFocusPeer}
              getQuadrantTone={quadrantTone}
              getQuadrantName={quadrantName}
            />
          </div>
        )}
      </div>
    </div>
  );
}
