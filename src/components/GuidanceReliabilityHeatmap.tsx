import type {
  GuidanceHeatmapCell,
  GuidanceMetric,
  GuidanceReliabilityHeatmapData,
} from '../types/financial.ts';
import { formatPercent } from '../utils/formatters.ts';
import {
  formatMetricActual,
  formatMetricBand,
  getCellBadgeStyle,
  getQuarterBadgeStyle,
  getTierBadgeStyle,
} from './guidance/guidanceHeatmapStyles.ts';

export { PeerGuidanceSummaryCard } from './guidance/PeerGuidanceSummaryCard.tsx';

interface GuidanceReliabilityHeatmapProps {
  ticker: string;
  heatmap: GuidanceReliabilityHeatmapData;
  onOpenTrail: (entryId: string) => void;
  onLogQuarterCell: (metric: GuidanceMetric, quarterLabel: string) => void;
}

/**
 * Detailed 4-Quarter Guidance Reliability Heatmap embedded inside the active company's
 * Guidance Card. Displays each metric (Sales, OPM %, Net Profit, EPS) across the last 4
 * reported Screener quarters with color-coded badges and click-to-inspect / click-to-log actions.
 */
export function GuidanceReliabilityHeatmap({
  ticker,
  heatmap,
  onOpenTrail,
  onLogQuarterCell,
}: GuidanceReliabilityHeatmapProps) {
  const tierInfo = getTierBadgeStyle(heatmap.reliabilityTier);
  const hitCount = heatmap.inRangeCount + heatmap.beatCount;

  const buildCellTooltip = (cell: GuidanceHeatmapCell): string => {
    if (cell.status === 'untracked') {
      return `No quarterly guidance recorded for ${cell.quarterLabel}. Click to log a range for this quarter.`;
    }
    const statusLabel = getCellBadgeStyle(cell.status).label;
    const band = cell.resolvedRange
      ? formatMetricBand(cell.resolvedRange.low, cell.resolvedRange.high, cell.metric)
      : cell.guidedRange
        ? `${cell.guidedRange.low}–${cell.guidedRange.high}`
        : '—';
    const actualText =
      cell.actual !== null ? formatMetricActual(cell.actual, cell.metric) : 'Pending';
    const basisTag = cell.guidanceBasis === 'estimated' ? ' · Estimated' : '';
    const phrase = cell.rawPhrase ? ` · Phrasing: "${cell.rawPhrase}"` : '';
    return `${cell.quarterLabel} · ${statusLabel}${basisTag} · Actual ${actualText} vs. Guided ${band}${phrase}. Click to view revision trail.`;
  };

  return (
    <div
      data-testid="guidance-reliability-heatmap"
      className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Guidance Reliability Heatmap
          </h4>
          <span className="text-xs text-slate-500 dark:text-slate-400">· Last 4 Reported Quarters</span>
          <span
            data-testid="heatmap-reliability-tier-badge"
            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded whitespace-nowrap ${tierInfo.className}`}
          >
            {tierInfo.label}
            {heatmap.evaluatedCount > 0 && (
              <span className="ml-1 font-mono tabular-nums">
                · {heatmap.withinOrBeatPct}% ({hitCount}/{heatmap.evaluatedCount})
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-blue-100 dark:bg-blue-900/70 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-700">
              In Range
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {heatmap.inRangeCount}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700">
              Beat
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {heatmap.beatCount}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-red-100 dark:bg-red-900/70 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-700">
              Missed
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {heatmap.missedCount}
            </span>
          </span>
          {heatmap.strictInRangePct !== null && (
            <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
              · Exact Band:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {heatmap.strictInRangePct}%
              </strong>
            </span>
          )}
        </div>
      </div>

      {heatmap.quarters.length === 0 ? (
        <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
          Quarterly Screener.in history is not available for {ticker} yet.
        </div>
      ) : (
        <div className="overflow-x-auto screener-scroll">
          <div className="min-w-[620px]">
            <div className="grid grid-cols-[150px_repeat(4,minmax(0,1fr))_92px] gap-2 pb-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              <div className="pl-1">Metric</div>
              {heatmap.quarters.map((q) => {
                const qStyle = getQuarterBadgeStyle(q.status);
                return (
                  <div
                    key={q.quarterEndDate}
                    className="flex items-center justify-between gap-1 px-1"
                  >
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {q.quarterLabel}
                    </span>
                    {q.evaluatedCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 text-[9px] font-semibold rounded whitespace-nowrap ${qStyle.className}`}
                      >
                        {qStyle.shortText}
                      </span>
                    )}
                  </div>
                );
              })}
              <div className="text-right pr-1">4Q Hit Rate</div>
            </div>

            <div className="space-y-1.5">
              {heatmap.rows.map((row) => {
                const rowHits = row.inRangeCount + row.beatCount;
                const rowHitPct =
                  row.evaluatedCount > 0
                    ? Math.round((rowHits / row.evaluatedCount) * 100)
                    : null;
                const rowRateClass =
                  rowHitPct === null
                    ? 'text-slate-400 dark:text-slate-500'
                    : rowHitPct >= 75
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : rowHitPct >= 50
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-red-700 dark:text-red-400';

                return (
                  <div
                    key={row.metric}
                    className="grid grid-cols-[150px_repeat(4,minmax(0,1fr))_92px] gap-2 items-stretch"
                  >
                    <div className="flex items-center pl-1 text-xs font-medium text-slate-800 dark:text-slate-200">
                      {row.label}
                    </div>

                    {row.cells.map((cell) => {
                      const style = getCellBadgeStyle(cell.status);
                      const isTracked = cell.status !== 'untracked' && cell.entryId !== null;

                      return (
                        <button
                          key={`${row.metric}-${cell.quarterEndDate}`}
                          type="button"
                          data-testid={`heatmap-cell-${ticker}-${row.metric}-${cell.quarterEndDate}`}
                          title={buildCellTooltip(cell)}
                          onClick={() => {
                            if (isTracked && cell.entryId) {
                              onOpenTrail(cell.entryId);
                            } else {
                              onLogQuarterCell(row.metric, cell.quarterLabel);
                            }
                          }}
                          className={`group px-2.5 py-2 rounded border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${style.cellClass}`}
                        >
                          {isTracked ? (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-flex items-center gap-1 min-w-0">
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded whitespace-nowrap ${style.badgeClass}`}
                                  >
                                    {style.label}
                                  </span>
                                  {cell.guidanceBasis === 'estimated' && (
                                    <span className="text-[9px] font-semibold text-amber-700 dark:text-amber-400">
                                      Est.
                                    </span>
                                  )}
                                </span>
                                {cell.variancePct !== null && (
                                  <span className="text-[10px] font-mono tabular-nums font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {formatPercent(cell.variancePct, 1, true)}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-mono tabular-nums text-slate-700 dark:text-slate-200 truncate">
                                {cell.actual !== null
                                  ? `Act ${formatMetricActual(cell.actual, cell.metric)}`
                                  : 'Awaiting actual'}
                                {cell.resolvedRange && (
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {' '}
                                    / {formatMetricBand(
                                      cell.resolvedRange.low,
                                      cell.resolvedRange.high,
                                      cell.metric,
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="h-full min-h-[34px] flex items-center justify-center text-[11px] font-mono text-slate-400 dark:text-slate-500 group-hover:text-blue-700 dark:group-hover:text-blue-400">
                              <span className="group-hover:hidden">—</span>
                              <span className="hidden group-hover:inline font-sans font-medium">
                                + Log
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}

                    <div className="flex items-center justify-end pr-1 font-mono tabular-nums text-xs font-semibold">
                      <span className={rowRateClass}>
                        {rowHitPct !== null
                          ? `${rowHits}/${row.evaluatedCount} (${rowHitPct}%)`
                          : '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {heatmap.evaluatedCount === 0 && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Click any quarter cell above to log past quarterly guidance for{' '}
          <strong className="font-mono text-slate-700 dark:text-slate-200">{ticker}</strong>, or use{' '}
          <strong className="text-slate-700 dark:text-slate-200">Search Guidance</strong> /{' '}
          <strong className="text-slate-700 dark:text-slate-200">LLM Prompt &amp; Import</strong> to populate
          historical 4-quarter ranges automatically.
        </p>
      )}
    </div>
  );
}
