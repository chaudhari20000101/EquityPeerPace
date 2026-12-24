import { memo, useMemo, useState } from 'react';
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

interface PeerRadarOverlayChartProps {
  rows: PeerRadarMatrixRow[];
  axes: RadarChartAxisDatum[];
  granularity: RadarMatrixAxisGranularity;
  focalTicker: string | null;
  isSinglePeer: boolean;
  isDark: boolean;
  onFocusPeer: (ticker: string) => void;
}

interface OverlayTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: RadarChartAxisDatum }>;
  rows: PeerRadarMatrixRow[];
  hiddenTickers: Set<string>;
  isDark: boolean;
}

function OverlayRadarTooltip({
  active,
  payload,
  rows,
  hiddenTickers,
  isDark,
}: OverlayTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const axis = payload[0]?.payload;
  if (!axis) return null;

  const visibleRows = rows.filter((r) => !hiddenTickers.has(r.ticker));

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md rounded-md p-3 text-xs min-w-[230px]">
      <div className="font-semibold text-slate-900 dark:text-slate-100 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
        {axis.label}
      </div>
      <div className="space-y-1 font-mono tabular-nums">
        {visibleRows.map((row) => {
          const val = axis[row.ticker];
          const score = typeof val === 'number' && Number.isFinite(val) ? val : null;
          const isUnratedGuidance =
            (axis.axisKey === 'guidance' || axis.axisKey === 'guidance_hit') &&
            row.hitRatePct === null;

          return (
            <div key={row.ticker} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: getPeerColor(row.peerIndex, isDark) }}
                  aria-hidden="true"
                />
                <span className="font-semibold">{row.ticker}</span>
              </span>
              <span className="text-slate-900 dark:text-slate-100 font-semibold">
                {isUnratedGuidance
                  ? 'Unrated'
                  : score !== null
                    ? `${Math.round(score)}/100`
                    : '—'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const PeerRadarOverlayChart = memo(function PeerRadarOverlayChart({
  rows,
  axes,
  granularity,
  focalTicker,
  isSinglePeer,
  isDark,
  onFocusPeer,
}: PeerRadarOverlayChartProps) {
  const [hiddenTickers, setHiddenTickers] = useState<Set<string>>(() => new Set());
  const [showBasketAvg, setShowBasketAvg] = useState(true);
  const benchmarkColor = isDark ? '#F59E0B' : '#D97706';

  const visibleRows = useMemo(
    () => rows.filter((r) => !hiddenTickers.has(r.ticker)),
    [rows, hiddenTickers],
  );

  const toggleTickerVisibility = (ticker: string) => {
    setHiddenTickers((prev) => {
      const next = new Set(prev);
      if (next.has(ticker)) {
        next.delete(ticker);
      } else if (rows.length - next.size > 1) {
        next.add(ticker);
      }
      return next;
    });
  };

  return (
    <div
      data-testid="radar-matrix-overlay-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {rows.map((row) => {
            const hidden = hiddenTickers.has(row.ticker);
            const isFocal = focalTicker === row.ticker;
            const color = getPeerColor(row.peerIndex, isDark);
            return (
              <div key={row.ticker} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (hidden) {
                      toggleTickerVisibility(row.ticker);
                    }
                    onFocusPeer(row.ticker);
                  }}
                  aria-pressed={!hidden && isFocal}
                  data-testid={`radar-overlay-chip-${row.ticker}`}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs rounded-l border transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                    hidden
                      ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 line-through'
                      : isFocal
                        ? 'bg-blue-50/80 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-slate-900 dark:text-slate-100 font-semibold'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: color, opacity: hidden ? 0.35 : 1 }}
                    aria-hidden="true"
                  />
                  <span className="font-mono">{row.ticker}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleTickerVisibility(row.ticker)}
                  aria-label={`${hidden ? 'Show' : 'Hide'} ${row.ticker} on radar overlay`}
                  aria-pressed={!hidden}
                  title={hidden ? `Show ${row.ticker}` : `Hide ${row.ticker}`}
                  className="inline-flex items-center justify-center min-h-[36px] sm:min-h-0 min-w-[36px] sm:min-w-[26px] px-1.5 py-1 text-[10px] font-medium border border-l-0 border-slate-200 dark:border-slate-700 rounded-r bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                >
                  {hidden ? '+' : '×'}
                </button>
              </div>
            );
          })}
        </div>

        {!isSinglePeer && (
          <button
            type="button"
            onClick={() => setShowBasketAvg((prev) => !prev)}
            aria-pressed={showBasketAvg}
            className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
              showBasketAvg
                ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <span
              className="w-3 h-0.5 border-t-2 border-dashed shrink-0"
              style={{ borderColor: benchmarkColor }}
              aria-hidden="true"
            />
            <span>Basket Avg</span>
          </button>
        )}
      </div>

      <div
        className="w-full h-[310px] sm:h-[360px]"
        role="region"
        aria-label={`Multi-peer overlay radar (${granularity === 'pillars' ? '4 pillars' : '7 metrics'})`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="72%" data={axes}>
            <PolarGrid stroke={isDark ? '#334155' : '#E2E8F0'} />
            <PolarAngleAxis
              dataKey="shortLabel"
              tick={{
                fill: isDark ? '#CBD5E1' : '#334155',
                fontSize: 11.5,
                fontWeight: 600,
              }}
            />
            <PolarRadiusAxis
              angle={granularity === 'pillars' ? 45 : 64}
              domain={[0, 100]}
              tickCount={5}
              tick={{
                fill: isDark ? '#64748B' : '#94A3B8',
                fontSize: 10,
                fontFamily: 'IBM Plex Mono, monospace',
              }}
            />
            <Tooltip
              content={
                <OverlayRadarTooltip
                  rows={rows}
                  hiddenTickers={hiddenTickers}
                  isDark={isDark}
                />
              }
            />
            {!isSinglePeer && showBasketAvg && (
              <Radar
                name="Basket Avg"
                dataKey="benchmarkScore"
                stroke={benchmarkColor}
                strokeWidth={1.75}
                strokeDasharray="4 3"
                fill={benchmarkColor}
                fillOpacity={0.08}
                isAnimationActive={false}
              />
            )}
            {visibleRows.map((row) => {
              const color = getPeerColor(row.peerIndex, isDark);
              const isFocal = focalTicker === row.ticker;
              return (
                <Radar
                  key={row.ticker}
                  name={row.ticker}
                  dataKey={row.ticker}
                  stroke={color}
                  strokeWidth={isFocal ? 2.75 : 1.75}
                  fill={color}
                  fillOpacity={isFocal ? 0.24 : 0.1}
                  isAnimationActive={false}
                />
              );
            })}
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
});
