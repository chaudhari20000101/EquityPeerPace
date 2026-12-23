import type { CompanyPeerData } from '../../types/financial.ts';
import type { FundamentalRadarAxisPoint } from '../../utils/focalPeerRadar.ts';
import { getPeerColor } from '../../utils/formatters.ts';

export type RadarViewMode = 'focal_vs_avg' | 'all_peers';

export function formatAxisRawPct(val: number | null, isGrowth: boolean): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  const sign = isGrowth && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}

export function formatDeltaPct(delta: number | null): string {
  if (delta === null || !Number.isFinite(delta)) return '—';
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(1)}%`;
}

interface RadarTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: FundamentalRadarAxisPoint;
  }>;
  peers: CompanyPeerData[];
  focalTicker: string | null;
  focalColor: string;
  peerAvgColor: string;
  viewMode: RadarViewMode;
  isDark: boolean;
}

export function PeerRadarTooltip({
  active,
  payload,
  peers,
  focalTicker,
  focalColor,
  peerAvgColor,
  viewMode,
  isDark,
}: RadarTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const axisPoint = payload[0]?.payload;
  if (!axisPoint) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md dark:shadow-xl rounded-md p-3 text-xs min-w-[240px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-2 border-b border-slate-100 dark:border-slate-800">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {axisPoint.axisLabel}
        </span>
        {axisPoint.minRaw !== null && axisPoint.maxRaw !== null && (
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
            {formatAxisRawPct(axisPoint.minRaw, axisPoint.isGrowth)} –{' '}
            {formatAxisRawPct(axisPoint.maxRaw, axisPoint.isGrowth)}
          </span>
        )}
      </div>

      {viewMode === 'focal_vs_avg' ? (
        <div className="space-y-1.5 font-mono tabular-nums">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 font-sans font-semibold text-slate-900 dark:text-slate-100">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: focalColor }}
                aria-hidden="true"
              />
              <span className="font-mono">{focalTicker ?? 'Focal'}</span>
            </span>
            <span className="text-slate-800 dark:text-slate-200">
              <strong>{formatAxisRawPct(axisPoint.focalRaw, axisPoint.isGrowth)}</strong>
              <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                ({axisPoint.focalHasData ? `${Math.round(axisPoint.focalScore)}/100` : '—'})
              </span>
            </span>
          </div>

          {axisPoint.peerAvgHasData && (
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 font-sans font-medium text-slate-600 dark:text-slate-300">
                <span
                  className="w-2.5 h-0.5 shrink-0 border-t-2 border-dashed"
                  style={{ borderColor: peerAvgColor }}
                  aria-hidden="true"
                />
                <span>Peer Avg ({axisPoint.peerAvgCount})</span>
              </span>
              <span className="text-slate-700 dark:text-slate-300">
                <strong>{formatAxisRawPct(axisPoint.peerAvgRaw, axisPoint.isGrowth)}</strong>
                <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                  ({Math.round(axisPoint.peerAvgScore)}/100)
                </span>
              </span>
            </div>
          )}

          {axisPoint.deltaRaw !== null && (
            <div className="flex items-center justify-between gap-3 pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <span className="font-sans text-slate-500 dark:text-slate-400">
                vs Peer Group Avg
              </span>
              <span
                className={`font-semibold ${
                  axisPoint.deltaRaw > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : axisPoint.deltaRaw < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {formatDeltaPct(axisPoint.deltaRaw)}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          {peers.map((peer, idx) => {
            const raw = axisPoint.rawByTicker[peer.ticker] ?? null;
            const score = axisPoint.scoresByTicker[peer.ticker] ?? null;
            return (
              <div
                key={peer.ticker}
                className="flex items-center justify-between gap-3 font-mono tabular-nums"
              >
                <span className="inline-flex items-center gap-1.5 font-sans font-medium text-slate-800 dark:text-slate-200">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: getPeerColor(idx, isDark) }}
                    aria-hidden="true"
                  />
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {peer.ticker}
                  </span>
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formatAxisRawPct(raw, axisPoint.isGrowth)}
                  </strong>
                  <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                    ({score !== null ? `${Math.round(score)}/100` : '—'})
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
