import { memo, useMemo } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type {
  PeerRadarMatrixRow,
  RadarChartAxisDatum,
  RadarMatrixAxisGranularity,
} from '../../utils/peerRadarMatrix.ts';
import { getPeerColor } from '../../utils/formatters.ts';
import {
  SmallMultipleTooltip,
  fmtRadarMultiple,
  fmtRadarPct,
  fmtRadarPp,
  fmtRadarScore,
} from './PeerRadarCardParts.tsx';

interface PeerRadarSmallMultipleCardProps {
  row: PeerRadarMatrixRow;
  axes: RadarChartAxisDatum[];
  granularity: RadarMatrixAxisGranularity;
  isFocal: boolean;
  isSinglePeer: boolean;
  isDark: boolean;
  onFocusPeer: (ticker: string) => void;
}

export const PeerRadarSmallMultipleCard = memo(function PeerRadarSmallMultipleCard({
  row,
  axes,
  granularity,
  isFocal,
  isSinglePeer,
  isDark,
  onFocusPeer,
}: PeerRadarSmallMultipleCardProps) {
  const peerColor = getPeerColor(row.peerIndex, isDark);
  const benchmarkColor = isDark ? '#F59E0B' : '#D97706';

  const chartData = useMemo(() => axes, [axes]);

  const marginDeltaClass =
    row.opmDeltaYoYPp === null
      ? 'text-slate-500 dark:text-slate-400'
      : row.opmDeltaYoYPp > 0.2
        ? 'text-emerald-700 dark:text-emerald-400'
        : row.opmDeltaYoYPp < -0.2
          ? 'text-rose-700 dark:text-rose-400'
          : 'text-slate-600 dark:text-slate-300';

  const guidanceMetTotal = row.beatCount + row.inRangeCount;

  return (
    <article
      data-testid={`radar-matrix-card-${row.ticker}`}
      className={`bg-white dark:bg-slate-900 rounded-md border transition-colors flex flex-col justify-between min-w-0 ${
        isFocal
          ? 'border-blue-500 dark:border-blue-400 ring-1 ring-blue-500/25 dark:ring-blue-400/25'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {/* Interactive Header */}
      <div className="px-3.5 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onFocusPeer(row.ticker)}
          aria-pressed={isFocal}
          data-testid={`radar-matrix-focus-btn-${row.ticker}`}
          className="group min-w-0 text-left min-h-[36px] sm:min-h-0 flex flex-col justify-center rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: peerColor }}
              aria-hidden="true"
            />
            <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400">
              {row.ticker}
            </span>
            {isFocal && (
              <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                · Focal
              </span>
            )}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[190px]">
            {row.companyName}
          </span>
        </button>

        <div className="text-right shrink-0 font-mono tabular-nums">
          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
            {row.compositeScore !== null ? `${Math.round(row.compositeScore)}` : '—'}
            <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
              /100
            </span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            {row.ratedPillarCount}/4 pillars
          </div>
        </div>
      </div>

      {/* Synchronized Recharts Radar */}
      <div
        className="w-full h-[210px] px-1 pt-1"
        role="region"
        aria-label={`${row.ticker} multi-axis radar (${granularity === 'pillars' ? '4 pillars' : '7 metrics'})`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart
            cx="50%"
            cy="52%"
            outerRadius={granularity === 'pillars' ? '66%' : '62%'}
            data={chartData}
          >
            <PolarGrid stroke={isDark ? '#334155' : '#E2E8F0'} />
            <PolarAngleAxis
              dataKey="shortLabel"
              tick={{
                fill: isDark ? '#CBD5E1' : '#334155',
                fontSize: granularity === 'pillars' ? 10.5 : 9.5,
                fontWeight: 600,
              }}
            />
            <PolarRadiusAxis
              angle={45}
              domain={[0, 100]}
              tickCount={3}
              tick={false}
              axisLine={false}
            />
            <Tooltip
              content={
                <SmallMultipleTooltip
                  row={row}
                  isSinglePeer={isSinglePeer}
                  peerColor={peerColor}
                  benchmarkColor={benchmarkColor}
                />
              }
            />
            {!isSinglePeer && (
              <Radar
                name="Basket Avg"
                dataKey="benchmarkScore"
                stroke={benchmarkColor}
                strokeWidth={1.5}
                strokeDasharray="3 3"
                fill={benchmarkColor}
                fillOpacity={isDark ? 0.08 : 0.07}
                isAnimationActive={false}
              />
            )}
            <Radar
              name={row.ticker}
              dataKey={row.ticker}
              stroke={peerColor}
              strokeWidth={2.25}
              fill={peerColor}
              fillOpacity={isFocal ? 0.28 : 0.2}
              isAnimationActive={false}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      {/* 4-Pillar Side-by-Side Micro Readout */}
      <div className="px-3.5 py-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400">
            <span className="truncate">Valuation</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {fmtRadarScore(row.valuationScore)}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[10px] text-slate-600 dark:text-slate-300 truncate">
            {fmtRadarMultiple(row.stockPE)} P/E · {fmtRadarMultiple(row.trailingEvEbitda)} EV
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400">
            <span className="truncate">RoCE / ROE</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {fmtRadarScore(row.capitalReturnScore)}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[10px] text-slate-600 dark:text-slate-300 truncate">
            {fmtRadarPct(row.rocePct)} / {fmtRadarPct(row.roePct)}
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400">
            <span className="truncate">Margin Trend</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {fmtRadarScore(row.marginTrendScore)}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[10px] truncate">
            <span className="text-slate-600 dark:text-slate-300">{fmtRadarPct(row.ttmOpmPct)}</span>
            <span className="text-slate-400 dark:text-slate-500"> · </span>
            <span className={`font-semibold ${marginDeltaClass}`}>
              {fmtRadarPp(row.opmDeltaYoYPp)}
            </span>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400">
            <span className="truncate">Guidance</span>
            <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
              {row.hitRatePct !== null ? `${Math.round(row.hitRatePct)}%` : 'Unrated'}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[10px] text-slate-600 dark:text-slate-300 truncate">
            {row.evaluatedCount > 0
              ? `${guidanceMetTotal}/${row.evaluatedCount} met · ${row.managementStyle}`
              : 'No evaluated history'}
          </div>
        </div>
      </div>
    </article>
  );
});
