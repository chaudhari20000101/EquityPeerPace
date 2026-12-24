import { memo, useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import type { CompanyPeerData, PeerForwardValuationSummary } from '../../types/financial.ts';
import {
  formatHeatmapTooltip,
  formatOrdinalPercentile,
  getHeatmapCellStyle,
  HEATMAP_METRICS,
  type HeatmapMetricKey,
  type PeerHeatmapScores,
} from '../../utils/peerMatrixHeatmap.ts';
import { getLatestTtmBaseline } from '../../utils/valuation.ts';

interface ValuationPercentileStripProps {
  peers: ReadonlyArray<CompanyPeerData>;
  focalTicker: string | null;
  allScoresByTicker: Record<string, PeerHeatmapScores> | null;
  forwardValuationByTicker: Record<string, PeerForwardValuationSummary>;
  onSelectTab?: (tab: 'metrics' | 'relative' | 'scenarios') => void;
}

interface StripItem {
  key: string;
  label: string;
  valueText: string;
  percentile: number | null;
  direction: 'higher' | 'lower';
  tooltip?: string;
  targetTab?: 'metrics' | 'relative' | 'scenarios';
  testId: string;
}

function formatMultiple(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)}x`;
}

function formatPct(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return `${value.toFixed(1)}%`;
}

function getTierDescriptor(
  percentile: number | null,
  direction: 'higher' | 'lower',
): string | null {
  if (percentile == null || !Number.isFinite(percentile)) return null;
  if (direction === 'lower') {
    if (percentile >= 70) return 'Cheap';
    if (percentile <= 30) return 'Rich';
    return 'Mid';
  }
  if (percentile >= 70) return 'Strong';
  if (percentile <= 30) return 'Lagging';
  return 'Mid';
}

export const ValuationPercentileStrip = memo(function ValuationPercentileStrip({
  peers,
  focalTicker,
  allScoresByTicker,
  forwardValuationByTicker,
  onSelectTab,
}: ValuationPercentileStripProps) {
  const focalPeer = useMemo(
    () => peers.find((p) => p.ticker === focalTicker) ?? peers[0] ?? null,
    [peers, focalTicker],
  );

  const items = useMemo<StripItem[]>(() => {
    if (!focalPeer || !allScoresByTicker || peers.length < 2) return [];
    const scores = allScoresByTicker[focalPeer.ticker];
    if (!scores) return [];

    const fwd = forwardValuationByTicker[focalPeer.ticker];
    const r = focalPeer.screener.topRatios;
    const baseline = getLatestTtmBaseline(focalPeer);

    const buildItem = (
      metricKey: HeatmapMetricKey,
      shortLabel: string,
      valueText: string | null,
      targetTab: 'metrics' | 'relative' | 'scenarios',
    ): StripItem | null => {
      const pct = scores[metricKey];
      if (!valueText && pct == null) return null;
      const meta = HEATMAP_METRICS[metricKey];
      return {
        key: metricKey,
        label: shortLabel,
        valueText: valueText ?? '—',
        percentile: pct,
        direction: meta.direction,
        tooltip: formatHeatmapTooltip(meta.label, pct, meta.direction),
        targetTab,
        testId: `val-pct-chip-${metricKey}`,
      };
    };

    const candidates: Array<StripItem | null> = [
      buildItem('stockPE', 'P/E', formatMultiple(r.stockPE), 'relative'),
      buildItem(
        'trailingEvEbitda',
        'EV/EBITDA',
        formatMultiple(fwd?.trailingEvEbitda),
        'relative',
      ),
      buildItem('forwardPE', 'Fwd P/E', formatMultiple(fwd?.forwardPe?.mid), 'scenarios'),
      buildItem(
        'forwardEvEbitda',
        'Fwd EV/EB',
        formatMultiple(fwd?.forwardEvEbitda?.mid),
        'scenarios',
      ),
      buildItem('ttmOpmPct', 'OPM', formatPct(baseline.opmPct), 'metrics'),
      buildItem('rocePct', 'ROCE', formatPct(r.rocePct), 'metrics'),
    ];

    return candidates.filter((item): item is StripItem => item !== null && item.percentile != null);
  }, [focalPeer, allScoresByTicker, peers.length, forwardValuationByTicker]);

  if (!focalPeer || items.length === 0) return null;

  return (
    <div
      data-testid="valuation-percentile-strip"
      aria-label={`Basket valuation and quality percentiles for ${focalPeer.ticker}`}
      className="flex flex-col sm:flex-row sm:items-center gap-2 px-3 py-2 bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-md"
    >
      <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <BarChart3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
        <span data-testid="valuation-percentile-focal-ticker" className="text-slate-900 dark:text-slate-100">
          {focalPeer.ticker}
        </span>
        <span className="text-slate-400 dark:text-slate-500 font-normal">
          vs {peers.length - 1} {peers.length - 1 === 1 ? 'peer' : 'peers'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        {items.map((item) => {
          const style = getHeatmapCellStyle(item.percentile);
          const tierWord = getTierDescriptor(item.percentile, item.direction);
          const pctLabel =
            item.percentile != null ? formatOrdinalPercentile(item.percentile) : '—';

          const content = (
            <>
              <span className="font-medium text-slate-600 dark:text-slate-300">{item.label}</span>
              <span className="font-semibold tabular-nums">{item.valueText}</span>
              <span className="opacity-85 tabular-nums text-[10px]">
                {pctLabel}
                {tierWord ? ` · ${tierWord}` : ''}
              </span>
            </>
          );

          const baseClass = `inline-flex items-center gap-1.5 min-h-[26px] px-2 py-0.5 text-[11px] rounded border border-slate-200/80 dark:border-slate-700/80 transition-colors whitespace-nowrap ${
            style?.className ?? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`;

          if (onSelectTab && item.targetTab) {
            return (
              <button
                key={item.key}
                type="button"
                data-testid={item.testId}
                title={item.tooltip ? `${item.tooltip} — Click to open ${item.targetTab} view` : undefined}
                onClick={() => onSelectTab(item.targetTab!)}
                className={`${baseClass} min-h-[36px] sm:min-h-[26px] py-1 sm:py-0.5 cursor-pointer hover:brightness-95 dark:hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400`}
              >
                {content}
              </button>
            );
          }

          return (
            <span
              key={item.key}
              data-testid={item.testId}
              title={item.tooltip}
              className={baseClass}
            >
              {content}
            </span>
          );
        })}
      </div>
    </div>
  );
});
