import type { CompanyPeerData, GuidanceReliabilityHeatmapData } from '../../types/financial.ts';
import { getQuarterBadgeStyle, getTierBadgeStyle } from './guidanceHeatmapStyles.ts';

export interface PeerGuidanceSummaryCardProps {
  peer: CompanyPeerData;
  peerColor: string;
  entryCount: number;
  heatmap: GuidanceReliabilityHeatmapData;
  isSelected: boolean;
  onSelect: () => void;
}

/**
 * Compact peer-level guidance card showing the stock's 4-quarter mini Reliability Heatmap
 * and color-coded hit-rate badge, allowing instant side-by-side comparison across all peers.
 */
export function PeerGuidanceSummaryCard({
  peer,
  peerColor,
  entryCount,
  heatmap,
  isSelected,
  onSelect,
}: PeerGuidanceSummaryCardProps) {
  const tierInfo = getTierBadgeStyle(heatmap.reliabilityTier);
  const hitCount = heatmap.inRangeCount + heatmap.beatCount;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isSelected}
      data-testid={`peer-guidance-card-${peer.ticker}`}
      onClick={onSelect}
      className={`w-full text-left p-3.5 rounded-md border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
        isSelected
          ? 'bg-white dark:bg-slate-900 border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20 dark:ring-blue-500/30'
          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/50 dark:hover:bg-slate-800/50'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-xs shrink-0"
            style={{ backgroundColor: peerColor }}
            aria-hidden="true"
          />
          <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
            {peer.ticker}
          </span>
          {entryCount > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              ({entryCount})
            </span>
          )}
        </div>

        <span
          data-testid={`peer-reliability-badge-${peer.ticker}`}
          className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold font-mono tabular-nums rounded whitespace-nowrap shrink-0 ${tierInfo.className}`}
        >
          {heatmap.evaluatedCount > 0
            ? `${heatmap.withinOrBeatPct}% (${hitCount}/${heatmap.evaluatedCount})`
            : 'No 4Q Data'}
        </span>
      </div>

      <div
        className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5"
        title={peer.companyName}
      >
        {peer.companyName}
      </div>

      <div
        className="grid grid-cols-4 gap-1.5 mt-2.5"
        aria-label={`Last 4 quarters reliability for ${peer.ticker}`}
      >
        {heatmap.quarters.map((q) => {
          const style = getQuarterBadgeStyle(q.status);
          const qHit = q.inRangeCount + q.beatCount;
          const tooltip =
            q.evaluatedCount > 0
              ? `${q.quarterLabel}: ${style.label} (${q.inRangeCount} in-range, ${q.beatCount} beat, ${q.missedCount} missed out of ${q.evaluatedCount})`
              : `${q.quarterLabel}: No quarterly guidance recorded`;

          return (
            <div
              key={q.quarterEndDate}
              title={tooltip}
              className={`px-1 py-1 rounded text-center transition-colors ${style.className}`}
            >
              <div className="text-[9px] font-mono leading-tight opacity-80 truncate">
                {q.shortLabel}
              </div>
              <div className="text-[10px] font-semibold font-mono tabular-nums leading-tight mt-0.5">
                {q.evaluatedCount > 0 ? `${style.shortText} ${qHit}/${q.evaluatedCount}` : '—'}
              </div>
            </div>
          );
        })}
      </div>
    </button>
  );
}
