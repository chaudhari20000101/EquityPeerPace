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
import { Check, Download } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
  getPeerColor,
} from '../utils/formatters.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import {
  buildValuationGrowthScatter,
  generateScatterCsv,
  SCATTER_METRIC_DEFS,
  SCATTER_PRESETS,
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
      {/* Controls Bar */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="scatter-x-select"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              X:
            </label>
            <select
              id="scatter-x-select"
              data-testid="scatter-x-select"
              value={xMetric}
              onChange={(e) => setXMetric(e.target.value as ScatterMetricId)}
              className="h-7 px-2 text-xs font-medium bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {SCATTER_METRIC_DEFS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="scatter-y-select"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Y:
            </label>
            <select
              id="scatter-y-select"
              data-testid="scatter-y-select"
              value={yMetric}
              onChange={(e) => setYMetric(e.target.value as ScatterMetricId)}
              className="h-7 px-2 text-xs font-medium bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {SCATTER_METRIC_DEFS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden xl:flex items-center gap-1 pl-2 ml-1 border-l border-slate-200 dark:border-slate-700">
            {SCATTER_PRESETS.map((preset) => {
              const active = preset.xMetric === xMetric && preset.yMetric === yMetric;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setXMetric(preset.xMetric);
                    setYMetric(preset.yMetric);
                  }}
                  className={`h-7 px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={scatter.points.length === 0}
          data-testid="export-scatter-csv-btn"
          className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          {exported ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Exported</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>CSV</span>
            </>
          )}
        </button>
      </div>

      {/* Main Content */}
      <div className="p-4">
        {/* Compact Preset Strip for smaller viewports */}
        <div className="flex xl:hidden flex-wrap items-center gap-1.5 mb-3">
          {SCATTER_PRESETS.map((preset) => {
            const active = preset.xMetric === xMetric && preset.yMetric === yMetric;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setXMetric(preset.xMetric);
                  setYMetric(preset.yMetric);
                }}
                className={`h-6 px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {scatter.points.length === 0 ? (
          <div className="h-[340px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-md px-4">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No peers have both {scatter.xDef.shortLabel} and {scatter.yDef.shortLabel}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
              Forward metrics require imported management guidance. Switch to{' '}
              <button
                type="button"
                onClick={() => {
                  setXMetric('ttm_pe');
                  setYMetric('sales_growth_yoy');
                }}
                className="text-blue-700 dark:text-blue-400 underline font-medium cursor-pointer"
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

              <div className="h-[370px] w-full border border-slate-100 dark:border-slate-800 rounded-md bg-slate-50/30 dark:bg-slate-950/30">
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
                          <div className="bg-white/98 dark:bg-slate-900/98 border border-slate-200 dark:border-slate-700 shadow-lg rounded-md px-3 py-2.5 text-xs min-w-[220px]">
                            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
                              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                {pt.ticker}
                              </span>
                              <span className={`text-[10px] font-semibold ${quadrantTone(pt.quadrant)}`}>
                                {quadrantName(pt.quadrant)}
                              </span>
                            </div>
                            <div className="space-y-1 font-mono tabular-nums text-[11px]">
                              <div className="flex justify-between gap-4">
                                <span className="font-sans text-slate-500 dark:text-slate-400">
                                  {scatter.xDef.shortLabel}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {formatAxisVal(pt.x, scatter.xDef.unit)}
                                </span>
                              </div>
                              <div className="flex justify-between gap-4">
                                <span className="font-sans text-slate-500 dark:text-slate-400">
                                  {scatter.yDef.shortLabel}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {formatAxisVal(pt.y, scatter.yDef.unit)}
                                </span>
                              </div>
                              <div className="flex justify-between gap-4 pt-1 border-t border-slate-100 dark:border-slate-800">
                                <span className="font-sans text-slate-500 dark:text-slate-400">CMP / Mkt Cap</span>
                                <span className="text-slate-700 dark:text-slate-300">
                                  {formatCurrencyInr(pt.cmp, 0)} · {formatCrores(pt.marketCapCr, 0)}
                                </span>
                              </div>
                              {pt.fwdPe !== null && (
                                <div className="flex justify-between gap-4">
                                  <span className="font-sans text-slate-500 dark:text-slate-400">
                                    Fwd P/E {pt.horizonLabel ? `(${pt.horizonLabel})` : ''}
                                  </span>
                                  <span className="text-slate-700 dark:text-slate-300">
                                    {formatMultiple(pt.fwdPe, 1)}
                                  </span>
                                </div>
                              )}
                              {pt.fwdSalesGrowthPct !== null && (
                                <div className="flex justify-between gap-4">
                                  <span className="font-sans text-slate-500 dark:text-slate-400">
                                    Guided Sales %
                                  </span>
                                  <span className="text-slate-700 dark:text-slate-300">
                                    {formatPercent(pt.fwdSalesGrowthPct, 1, true)}
                                  </span>
                                </div>
                              )}
                              {pt.hitRatePct !== null && (
                                <div className="flex justify-between gap-4">
                                  <span className="font-sans text-slate-500 dark:text-slate-400">
                                    Hit Rate
                                  </span>
                                  <span className="text-slate-700 dark:text-slate-300">
                                    {pt.hitRatePct}%
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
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

            {/* Right-side Summary Ranking Table */}
            <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Quadrant Breakdown
                </span>
                <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  Bubble = Mkt Cap
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[340px] overflow-y-auto">
                {[...scatter.points]
                  .sort((a, b) => {
                    const rank = { ideal: 0, premium_growth: 1, cheap_slow: 2, caution: 3 };
                    return rank[a.quadrant] - rank[b.quadrant];
                  })
                  .map((pt) => {
                    const isFocal = focalTicker === pt.ticker;
                    return (
                      <button
                        key={pt.ticker}
                        type="button"
                        onClick={() => onFocusPeer(pt.ticker)}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isFocal
                            ? 'bg-blue-50/70 dark:bg-blue-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: getPeerColor(pt.peerIndex, isDark) }}
                            />
                            <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                              {pt.ticker}
                            </span>
                          </div>
                          <div className={`text-[10px] font-medium mt-0.5 truncate ${quadrantTone(pt.quadrant)}`}>
                            {quadrantName(pt.quadrant)}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums text-[11px] shrink-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatAxisVal(pt.x, scatter.xDef.unit)} · {formatAxisVal(pt.y, scatter.yDef.unit)}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {formatCrores(pt.marketCapCr, 0)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
              </div>
              {scatter.omittedTickers.length > 0 && (
                <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] text-slate-500 dark:text-slate-400">
                  Omitted (missing data):{' '}
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {scatter.omittedTickers.join(', ')}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
