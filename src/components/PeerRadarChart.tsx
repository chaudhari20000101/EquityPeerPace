import { useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { CompanyPeerData } from '../types/financial.ts';
import { computeFocalVsPeerRadar } from '../utils/focalPeerRadar.ts';
import { getPeerColor } from '../utils/formatters.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import {
  PeerRadarTooltip,
  formatAxisRawPct,
  formatDeltaPct,
  type RadarViewMode,
} from './peerMatrix/PeerRadarTooltip.tsx';

interface PeerRadarChartProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}

export function PeerRadarChart({
  peers,
  focalTicker,
  onFocusPeer,
}: PeerRadarChartProps) {
  const { isDark } = useTheme();
  const [viewMode, setViewMode] = useState<RadarViewMode>('focal_vs_avg');

  const radarData = useMemo(
    () => computeFocalVsPeerRadar(peers, focalTicker),
    [peers, focalTicker]
  );

  const focalIdx = Math.max(
    0,
    peers.findIndex((p) => p.ticker === radarData.focalTicker)
  );
  const focalColor = getPeerColor(focalIdx, isDark);
  const peerAvgColor = isDark ? '#F59E0B' : '#D97706';

  const effectiveMode: RadarViewMode = radarData.isSinglePeer ? 'focal_vs_avg' : viewMode;

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 flex flex-col justify-between h-full"
      data-testid="peer-radar-panel"
    >
      {/* Header & Mode Switcher */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Fundamental Strength Radar
          </h3>

          {!radarData.isSinglePeer ? (
            <div
              className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
              role="group"
              aria-label="Radar comparison mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('focal_vs_avg')}
                aria-pressed={effectiveMode === 'focal_vs_avg'}
                data-testid="radar-mode-focal-vs-avg"
                className={`px-2.5 sm:px-2 py-1 sm:py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                  effectiveMode === 'focal_vs_avg'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                vs Peer Avg
              </button>
              <button
                type="button"
                onClick={() => setViewMode('all_peers')}
                aria-pressed={effectiveMode === 'all_peers'}
                data-testid="radar-mode-all-peers"
                className={`px-2.5 sm:px-2 py-1 sm:py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                  effectiveMode === 'all_peers'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                All Peers
              </button>
            </div>
          ) : (
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              0–100 Scale
            </span>
          )}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {radarData.isSinglePeer
            ? 'Single stock active — add 2+ peers to benchmark against the peer group average.'
            : effectiveMode === 'focal_vs_avg'
              ? `Comparing ${radarData.focalTicker} against the average of ${radarData.peerGroupCount} other ${radarData.peerGroupCount === 1 ? 'peer' : 'peers'} across OPM, Sales Growth, EPS Growth, RoCE, and ROE.`
              : 'All active peers overlaid on a 0–100 normalized scale across OPM, Sales Growth, EPS Growth, RoCE, and ROE.'}
        </p>
      </div>

      {/* Interactive Focal Stock Selector & Series Key */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {peers.map((peer, idx) => {
            const isActiveFocal = radarData.focalTicker === peer.ticker;
            return (
              <button
                key={peer.ticker}
                type="button"
                onClick={() => onFocusPeer(peer.ticker)}
                aria-pressed={isActiveFocal}
                data-testid={`radar-peer-chip-${peer.ticker}`}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-2 py-1.5 sm:py-1 text-xs rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                  isActiveFocal
                    ? 'bg-blue-50/80 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-slate-900 dark:text-slate-100 font-semibold'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: getPeerColor(idx, isDark) }}
                  aria-hidden="true"
                />
                <span className="font-mono">{peer.ticker}</span>
              </button>
            );
          })}
        </div>

        {effectiveMode === 'focal_vs_avg' && !radarData.isSinglePeer && (
          <div
            className="inline-flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 shrink-0"
            data-testid="radar-peer-avg-legend"
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-4 h-0.5 border-t-2 border-dashed"
                style={{ borderColor: peerAvgColor }}
                aria-hidden="true"
              />
              <span className="font-medium">Peer Avg ({radarData.peerGroupCount})</span>
            </span>
          </div>
        )}
      </div>

      {/* Recharts Radar Visualization */}
      {radarData.hasAnyMetricData ? (
        <div
          className="w-full h-[270px] my-1"
          data-testid="peer-radar-chart"
          role="region"
          aria-label="Fundamental strength radar chart"
        >
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart
              cx="50%"
              cy="50%"
              outerRadius="70%"
              data={radarData.axes}
            >
              <PolarGrid stroke={isDark ? '#334155' : '#E2E8F0'} />
              <PolarAngleAxis
                dataKey="shortLabel"
                tick={{
                  fill: isDark ? '#CBD5E1' : '#334155',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
              <PolarRadiusAxis
                angle={54}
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
                  <PeerRadarTooltip
                    peers={peers}
                    focalTicker={radarData.focalTicker}
                    focalColor={focalColor}
                    peerAvgColor={peerAvgColor}
                    viewMode={effectiveMode}
                    isDark={isDark}
                  />
                }
              />

              {effectiveMode === 'focal_vs_avg' ? (
                <>
                  {!radarData.isSinglePeer && (
                    <Radar
                      name={`Peer Avg (${radarData.peerGroupCount})`}
                      dataKey="peerAvgScore"
                      stroke={peerAvgColor}
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      fill={peerAvgColor}
                      fillOpacity={isDark ? 0.16 : 0.14}
                      isAnimationActive={false}
                    />
                  )}
                  <Radar
                    name={radarData.focalTicker ?? 'Focal'}
                    dataKey="focalScore"
                    stroke={focalColor}
                    strokeWidth={2.5}
                    fill={focalColor}
                    fillOpacity={isDark ? 0.28 : 0.24}
                    isAnimationActive={false}
                  />
                </>
              ) : (
                peers.map((peer, idx) => {
                  const color = getPeerColor(idx, isDark);
                  const isActiveFocal = radarData.focalTicker === peer.ticker;
                  const hasFocus = Boolean(radarData.focalTicker) && peers.length > 1;
                  return (
                    <Radar
                      key={peer.ticker}
                      name={peer.ticker}
                      dataKey={peer.ticker}
                      stroke={color}
                      strokeWidth={isActiveFocal ? 2.5 : hasFocus ? 1.5 : 2}
                      fill={color}
                      fillOpacity={isActiveFocal ? 0.24 : hasFocus ? 0.08 : 0.16}
                      isAnimationActive={false}
                    />
                  );
                })
              )}
            </RadarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-500 dark:text-slate-400 text-center">
          Insufficient financial metrics in the active basket to plot the radar profile.
        </div>
      )}

      {/* 5-Axis Focal vs Peer Group Average Comparison Breakdown */}
      <div
        className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2"
        data-testid="radar-metric-summary"
      >
        {!radarData.isSinglePeer && radarData.comparableMetricCount > 0 && (
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {radarData.focalTicker} vs Peer Avg
            </span>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Above avg on{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {radarData.beatsPeerAvgCount}/{radarData.comparableMetricCount}
              </strong>{' '}
              metrics
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
          {radarData.axes.map((axis) => {
            const deltaClass =
              axis.deltaRaw === null
                ? 'text-slate-400 dark:text-slate-500'
                : axis.deltaRaw > 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : axis.deltaRaw < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400';

            return (
              <div
                key={axis.axisKey}
                className="flex items-center justify-between gap-2 min-w-0"
              >
                <span className="text-slate-500 dark:text-slate-400 truncate">
                  {axis.shortLabel}
                </span>
                <span className="font-mono tabular-nums whitespace-nowrap flex items-center gap-1.5">
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formatAxisRawPct(axis.focalRaw, axis.isGrowth)}
                  </strong>
                  {!radarData.isSinglePeer && axis.peerAvgHasData && (
                    <>
                      <span className="text-slate-400 dark:text-slate-500">
                        / {formatAxisRawPct(axis.peerAvgRaw, axis.isGrowth)}
                      </span>
                      <span className={`font-semibold ${deltaClass}`}>
                        ({formatDeltaPct(axis.deltaRaw)})
                      </span>
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
