import type {
  CompanyPeerData,
  GuidanceHeatmapCell,
  GuidanceMetric,
  GuidanceReliabilityHeatmapData,
  HeatmapCellStatus,
  HeatmapQuarterStatus,
  ReliabilityTier,
} from '../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatPercent,
} from '../utils/formatters.ts';

function formatMetricActual(val: number, metric: GuidanceMetric): string {
  if (metric === 'opm') return formatPercent(val, 1);
  if (metric === 'eps') return formatCurrencyInr(val, 1);
  return formatCrores(val, 0);
}

function formatMetricBand(low: number, high: number, metric: GuidanceMetric): string {
  if (metric === 'opm') {
    return `${low.toFixed(1)}–${high.toFixed(1)}%`;
  }
  if (metric === 'eps') {
    return `₹${low.toFixed(1)}–${high.toFixed(1)}`;
  }
  return `${formatCrores(low, 0)}–${formatCrores(high, 0)}`;
}

function getTierBadgeStyle(tier: ReliabilityTier): {
  label: string;
  className: string;
} {
  switch (tier) {
    case 'High':
      return {
        label: 'High Reliability',
        className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
      };
    case 'Moderate':
      return {
        label: 'Moderate',
        className: 'bg-amber-50 text-amber-800 border border-amber-200',
      };
    case 'Low':
      return {
        label: 'Low Reliability',
        className: 'bg-red-50 text-red-800 border border-red-200',
      };
    default:
      return {
        label: 'No 4Q Data',
        className: 'bg-slate-100 text-slate-600 border border-slate-200',
      };
  }
}

function getQuarterBadgeStyle(status: HeatmapQuarterStatus): {
  shortText: string;
  label: string;
  className: string;
} {
  switch (status) {
    case 'in_range':
      return {
        shortText: 'In',
        label: 'In Range',
        className: 'bg-blue-50 text-blue-800 border border-blue-200',
      };
    case 'beat':
      return {
        shortText: 'Beat',
        label: 'Beat Range',
        className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
      };
    case 'mixed':
      return {
        shortText: 'Mix',
        label: 'Mixed',
        className: 'bg-amber-50 text-amber-800 border border-amber-200',
      };
    case 'missed':
      return {
        shortText: 'Miss',
        label: 'Missed',
        className: 'bg-red-50 text-red-800 border border-red-200',
      };
    case 'pending':
      return {
        shortText: 'Pend',
        label: 'Pending',
        className: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
    default:
      return {
        shortText: '—',
        label: 'Not Guided',
        className: 'bg-slate-50 text-slate-400 border border-slate-200/80',
      };
  }
}

function getCellBadgeStyle(status: HeatmapCellStatus): {
  label: string;
  cellClass: string;
  badgeClass: string;
} {
  switch (status) {
    case 'in_range':
      return {
        label: 'In Range',
        cellClass: 'bg-blue-50/70 border-blue-200 hover:bg-blue-50',
        badgeClass: 'bg-blue-100 text-blue-800 border border-blue-200',
      };
    case 'beat':
      return {
        label: 'Beat',
        cellClass: 'bg-emerald-50/70 border-emerald-200 hover:bg-emerald-50',
        badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
      };
    case 'missed':
      return {
        label: 'Missed',
        cellClass: 'bg-red-50/70 border-red-200 hover:bg-red-50',
        badgeClass: 'bg-red-100 text-red-800 border border-red-200',
      };
    case 'pending':
      return {
        label: 'Pending',
        cellClass: 'bg-amber-50/50 border-amber-200 hover:bg-amber-50',
        badgeClass: 'bg-amber-100 text-amber-800 border border-amber-200',
      };
    default:
      return {
        label: '—',
        cellClass:
          'bg-slate-50/60 border-dashed border-slate-200 hover:border-blue-400 hover:bg-blue-50/30',
        badgeClass: 'text-slate-400',
      };
  }
}

interface PeerGuidanceSummaryCardProps {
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
          ? 'bg-white border-blue-600 ring-1 ring-blue-600/20'
          : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
      }`}
    >
      {/* Top row: Ticker + Reliability Badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-xs shrink-0"
            style={{ backgroundColor: peerColor }}
            aria-hidden="true"
          />
          <span className="font-mono text-xs font-bold text-slate-900 truncate">
            {peer.ticker}
          </span>
          {entryCount > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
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

      {/* Company Name */}
      <div className="text-[11px] text-slate-500 truncate mt-0.5" title={peer.companyName}>
        {peer.companyName}
      </div>

      {/* Mini 4-Quarter Reliability Heatmap Strip */}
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
    const phrase = cell.rawPhrase ? ` · Phrasing: "${cell.rawPhrase}"` : '';
    return `${cell.quarterLabel} · ${statusLabel} · Actual ${actualText} vs. Guided ${band}${phrase}. Click to view revision trail.`;
  };

  return (
    <div
      data-testid="guidance-reliability-heatmap"
      className="px-5 py-4 border-b border-slate-200 bg-white space-y-3"
    >
      {/* Header Row: Title + Reliability Summary Badges + Legend */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h4 className="text-xs font-bold text-slate-900 tracking-tight">
            Guidance Reliability Heatmap
          </h4>
          <span className="text-xs text-slate-500">· Last 4 Reported Quarters</span>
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

        {/* Quantitative Breakdown + Color Legend */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-blue-100 text-blue-800 border border-blue-200">
              In Range
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800">
              {heatmap.inRangeCount}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
              Beat
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800">
              {heatmap.beatCount}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-red-100 text-red-800 border border-red-200">
              Missed
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800">
              {heatmap.missedCount}
            </span>
          </span>
          {heatmap.strictInRangePct !== null && (
            <span className="text-slate-500 font-mono tabular-nums whitespace-nowrap">
              · Exact Band: <strong className="text-slate-800">{heatmap.strictInRangePct}%</strong>
            </span>
          )}
        </div>
      </div>

      {/* Heatmap Matrix Grid */}
      {heatmap.quarters.length === 0 ? (
        <div className="text-xs text-slate-500 py-2">
          Quarterly Screener.in history is not available for {ticker} yet.
        </div>
      ) : (
        <div className="overflow-x-auto screener-scroll">
          <div className="min-w-[620px]">
            {/* Column Headers (Last 4 Quarters + Row Hit Rate) */}
            <div className="grid grid-cols-[150px_repeat(4,minmax(0,1fr))_92px] gap-2 pb-1.5 text-[11px] font-semibold text-slate-600">
              <div className="pl-1">Metric</div>
              {heatmap.quarters.map((q) => {
                const qStyle = getQuarterBadgeStyle(q.status);
                return (
                  <div
                    key={q.quarterEndDate}
                    className="flex items-center justify-between gap-1 px-1"
                  >
                    <span className="font-mono text-slate-800">{q.quarterLabel}</span>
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

            {/* Metric Rows */}
            <div className="space-y-1.5">
              {heatmap.rows.map((row) => {
                const rowHits = row.inRangeCount + row.beatCount;
                const rowHitPct =
                  row.evaluatedCount > 0
                    ? Math.round((rowHits / row.evaluatedCount) * 100)
                    : null;
                const rowRateClass =
                  rowHitPct === null
                    ? 'text-slate-400'
                    : rowHitPct >= 75
                      ? 'text-emerald-700'
                      : rowHitPct >= 50
                        ? 'text-amber-700'
                        : 'text-red-700';

                return (
                  <div
                    key={row.metric}
                    className="grid grid-cols-[150px_repeat(4,minmax(0,1fr))_92px] gap-2 items-stretch"
                  >
                    <div className="flex items-center pl-1 text-xs font-medium text-slate-800">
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
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded whitespace-nowrap ${style.badgeClass}`}
                                >
                                  {style.label}
                                </span>
                                {cell.variancePct !== null && (
                                  <span className="text-[10px] font-mono tabular-nums font-medium text-slate-600 whitespace-nowrap">
                                    {formatPercent(cell.variancePct, 1, true)}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-mono tabular-nums text-slate-700 truncate">
                                {cell.actual !== null
                                  ? `Act ${formatMetricActual(cell.actual, cell.metric)}`
                                  : 'Awaiting actual'}
                                {cell.resolvedRange && (
                                  <span className="text-slate-500">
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
                            <div className="h-full min-h-[34px] flex items-center justify-center text-[11px] font-mono text-slate-400 group-hover:text-blue-700">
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

      {/* Subtle instructional caption when no quarterly guidance has been recorded yet */}
      {heatmap.evaluatedCount === 0 && (
        <p className="text-[11px] text-slate-500">
          Click any quarter cell above to log past quarterly guidance for{' '}
          <strong className="font-mono text-slate-700">{ticker}</strong>, or use{' '}
          <strong>Search Guidance</strong> / <strong>LLM Prompt &amp; Import</strong> to populate
          historical 4-quarter ranges automatically.
        </p>
      )}
    </div>
  );
}
