import { useMemo } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { CompanyPeerData, PeerRadarAxisPoint } from '../types/financial.ts';
import { computePeerRadarMetrics } from '../utils/valuation.ts';
import { getPeerColor } from '../utils/formatters.ts';

interface PeerRadarChartProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}

function formatAxisRawPct(val: number | null, isGrowth: boolean): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  const sign = isGrowth && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}

interface RadarTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: PeerRadarAxisPoint;
  }>;
  peers: CompanyPeerData[];
}

function PeerRadarTooltip({ active, payload, peers }: RadarTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const axisPoint = payload[0]?.payload;
  if (!axisPoint) return null;

  const isGrowth =
    axisPoint.axisKey === 'revenue_growth' || axisPoint.axisKey === 'eps_growth';

  return (
    <div className="bg-white border border-slate-200 shadow-sm rounded-md p-3 text-xs min-w-[230px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-2 border-b border-slate-100">
        <span className="font-semibold text-slate-900">{axisPoint.axisLabel}</span>
        {axisPoint.minRaw !== null && axisPoint.maxRaw !== null && (
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {formatAxisRawPct(axisPoint.minRaw, isGrowth)} –{' '}
            {formatAxisRawPct(axisPoint.maxRaw, isGrowth)}
          </span>
        )}
      </div>
      <div className="space-y-1.5">
        {peers.map((peer, idx) => {
          const raw = axisPoint.rawByTicker[peer.ticker] ?? null;
          const score = axisPoint.scoresByTicker[peer.ticker] ?? null;
          return (
            <div
              key={peer.ticker}
              className="flex items-center justify-between gap-3 font-mono tabular-nums"
            >
              <span className="inline-flex items-center gap-1.5 font-sans font-medium text-slate-800">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: getPeerColor(idx) }}
                  aria-hidden="true"
                />
                <span className="font-mono font-semibold text-slate-900">
                  {peer.ticker}
                </span>
              </span>
              <span className="text-slate-700">
                <strong className="text-slate-900">
                  {formatAxisRawPct(raw, isGrowth)}
                </strong>
                <span className="text-slate-400 ml-1.5">
                  ({score !== null ? `${Math.round(score)}/100` : '—'})
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PeerRadarChart({
  peers,
  focalTicker,
  onFocusPeer,
}: PeerRadarChartProps) {
  const radarData = useMemo(() => computePeerRadarMetrics(peers), [peers]);

  return (
    <div
      className="bg-white border border-slate-200 rounded-md p-4 flex flex-col justify-between h-full"
      data-testid="peer-radar-panel"
    >
      {/* Header */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Peer Strength Radar
          </h3>
          <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
            0–100 Peer Scale
          </span>
        </div>
        <p className="text-xs text-slate-500">
          {radarData.isSinglePeer
            ? 'Single stock active — neutral 50 baseline shown. Add 2+ peers to compare relative spread.'
            : 'Relative 0–100 normalization across Revenue Growth, OPM, Net Profit Margin, and EPS Growth.'}
        </p>
      </div>

      {/* Interactive Peer Legend */}
      <div className="flex flex-wrap items-center gap-2 pt-3">
        {peers.map((peer, idx) => {
          const isFocal = focalTicker === peer.ticker;
          return (
            <button
              key={peer.ticker}
              type="button"
              onClick={() => onFocusPeer(peer.ticker)}
              aria-pressed={isFocal}
              className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isFocal
                  ? 'bg-blue-50/70 border-blue-300 text-slate-900 font-semibold'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: getPeerColor(idx) }}
                aria-hidden="true"
              />
              <span className="font-mono">{peer.ticker}</span>
            </button>
          );
        })}
      </div>

      {/* Radar Visualization */}
      {radarData.hasAnyMetricData ? (
        <div className="w-full h-[270px] my-1" data-testid="peer-radar-chart">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart
              cx="50%"
              cy="50%"
              outerRadius="70%"
              data={radarData.axes}
            >
              <PolarGrid stroke="#E2E8F0" />
              <PolarAngleAxis
                dataKey="shortLabel"
                tick={{
                  fill: '#334155',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
              <PolarRadiusAxis
                angle={30}
                domain={[0, 100]}
                tickCount={5}
                tick={{
                  fill: '#94A3B8',
                  fontSize: 10,
                  fontFamily: 'IBM Plex Mono, monospace',
                }}
              />
              <Tooltip content={<PeerRadarTooltip peers={peers} />} />
              {peers.map((peer, idx) => {
                const color = getPeerColor(idx);
                const isFocal = focalTicker === peer.ticker;
                const hasFocus = Boolean(focalTicker) && peers.length > 1;
                return (
                  <Radar
                    key={peer.ticker}
                    name={peer.ticker}
                    dataKey={peer.ticker}
                    stroke={color}
                    strokeWidth={isFocal ? 2.5 : hasFocus ? 1.5 : 2}
                    fill={color}
                    fillOpacity={isFocal ? 0.22 : hasFocus ? 0.06 : 0.14}
                    isAnimationActive={false}
                  />
                );
              })}
            </RadarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center py-10 text-xs text-slate-500 text-center">
          Insufficient financial metrics in the active basket to plot the radar profile.
        </div>
      )}

      {/* Compact 4-Axis Basket Spread Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-3 border-t border-slate-100 text-[11px]">
        {radarData.axes.map((axis) => {
          const isGrowth =
            axis.axisKey === 'revenue_growth' || axis.axisKey === 'eps_growth';
          let leaderTicker: string | null = null;
          let leaderVal: number | null = null;
          for (const peer of peers) {
            const v = axis.rawByTicker[peer.ticker];
            if (typeof v === 'number' && (leaderVal === null || v > leaderVal)) {
              leaderVal = v;
              leaderTicker = peer.ticker;
            }
          }
          return (
            <div key={axis.axisKey} className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-slate-500 truncate">{axis.shortLabel}</span>
              <span className="font-mono tabular-nums text-slate-900 whitespace-nowrap">
                {leaderTicker && leaderVal !== null ? (
                  <>
                    <span className="text-slate-500 mr-1">{leaderTicker}</span>
                    <strong>{formatAxisRawPct(leaderVal, isGrowth)}</strong>
                  </>
                ) : (
                  '—'
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
