import type { FocalVsPeerRadarData } from '../../utils/focalPeerRadar.ts';
import { formatAxisRawPct, formatDeltaPct } from './PeerRadarTooltip.tsx';

interface PeerRadarSummaryGridProps {
  radarData: FocalVsPeerRadarData;
}

export function PeerRadarSummaryGrid({ radarData }: PeerRadarSummaryGridProps) {
  return (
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
            <div key={axis.axisKey} className="flex items-center justify-between gap-2 min-w-0">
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
  );
}
