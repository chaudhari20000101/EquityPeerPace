import { Info } from 'lucide-react';
import { YAxis } from 'recharts';
import type {
  CompanyPeerData,
  MetricDefinition,
  MetricKey,
  ValuationBandStats,
} from '../../types/financial.ts';
import { formatMultiple, getPeerColor } from '../../utils/formatters.ts';
import {
  applyVerticalWindowToDomain,
  formatZoomAwareAxisTick,
  type VerticalWindow,
} from '../../utils/chartVerticalZoom.ts';

interface ChartPaneBannersProps {
  idx: number;
  paneMetric: MetricKey;
  valuationBandStats: ValuationBandStats | null;
  derivationNote: string | null;
}

export function ChartPaneBanners({
  idx,
  paneMetric,
  valuationBandStats,
  derivationNote,
}: ChartPaneBannersProps) {
  return (
    <>
      {valuationBandStats && (
        <div
          data-testid={`pane-valuation-bands-${idx}`}
          className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400"
        >
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {valuationBandStats.ticker} Bands
          </span>
          {valuationBandStats.current !== null && (
            <span>
              Curr:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatMultiple(valuationBandStats.current, 1)}
              </strong>
            </span>
          )}
          <span>
            Med:{' '}
            <strong className="text-amber-700 dark:text-amber-400">
              {formatMultiple(valuationBandStats.median, 1)}
            </strong>
          </span>
          <span>
            -1σ:{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {formatMultiple(valuationBandStats.lower1Sd, 1)}
            </strong>
          </span>
          <span>
            +1σ:{' '}
            <strong className="text-red-700 dark:text-red-400">
              {formatMultiple(valuationBandStats.upper1Sd, 1)}
            </strong>
          </span>
          {valuationBandStats.zScore !== null && (
            <span
              className={`font-semibold ${
                valuationBandStats.zScore >= 1
                  ? 'text-red-700 dark:text-red-400'
                  : valuationBandStats.zScore <= -1
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              ({valuationBandStats.zScore >= 0 ? '+' : ''}
              {valuationBandStats.zScore.toFixed(1)}σ vs Mean)
            </span>
          )}
        </div>
      )}

      {derivationNote && (
        <div
          data-testid={`pane-derivation-note-${paneMetric}`}
          className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-amber-50/50 dark:bg-amber-950/20 text-[11px] leading-snug text-slate-600 dark:text-slate-300 flex items-start gap-1.5"
        >
          <Info
            className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              How it&apos;s derived:
            </span>{' '}
            {derivationNote}
          </span>
        </div>
      )}
    </>
  );
}

interface RenderChartPaneYAxesArgs {
  useMultiYAxis: boolean;
  visiblePeersWithIdx: Array<{ peer: CompanyPeerData; peerIdx: number }>;
  displayedAxisOrder: string[];
  peerDomains: Record<string, [number, number]> | null;
  zoomedSharedDomain: [number, number] | null;
  sharedDomainSpan: number | undefined;
  verticalWindow: VerticalWindow;
  isYZoomed: boolean;
  metricDef: MetricDefinition;
  effectiveFairComparison: boolean;
  isDark: boolean;
}

/**
 * Pure Recharts direct-child render helper for shared or multi-peer YAxes.
 */
export function renderChartPaneYAxes({
  useMultiYAxis,
  visiblePeersWithIdx,
  displayedAxisOrder,
  peerDomains,
  zoomedSharedDomain,
  sharedDomainSpan,
  verticalWindow,
  isYZoomed,
  metricDef,
  effectiveFairComparison,
  isDark,
}: RenderChartPaneYAxesArgs) {
  if (!useMultiYAxis) {
    return (
      <YAxis
        width={62}
        domain={zoomedSharedDomain ?? ['auto', 'auto']}
        allowDataOverflow={isYZoomed}
        tickCount={6}
        tickFormatter={(v) =>
          formatZoomAwareAxisTick(
            Number(v),
            metricDef.unit,
            effectiveFairComparison,
            sharedDomainSpan,
          )
        }
        tick={{
          fontSize: 11,
          fill: isDark ? '#94A3B8' : '#64748B',
          fontFamily: 'IBM Plex Mono',
        }}
        axisLine={false}
        tickLine={false}
      />
    );
  }

  return visiblePeersWithIdx.map(({ peer, peerIdx }) => {
    const color = getPeerColor(peerIdx, isDark);
    const slotPos = displayedAxisOrder.indexOf(peer.ticker);
    const isVisibleAxis = slotPos >= 0;
    const orientation: 'left' | 'right' = slotPos % 2 === 1 ? 'right' : 'left';
    const basePeerDomain = peerDomains?.[peer.ticker];
    const domain = basePeerDomain
      ? applyVerticalWindowToDomain(basePeerDomain, verticalWindow)
      : (['auto', 'auto'] as [string, string]);
    const peerDomainSpan =
      isYZoomed &&
      Array.isArray(domain) &&
      typeof domain[0] === 'number' &&
      typeof domain[1] === 'number'
        ? domain[1] - domain[0]
        : undefined;

    return (
      <YAxis
        key={`yaxis-${peer.ticker}`}
        yAxisId={peer.ticker}
        orientation={orientation}
        hide={!isVisibleAxis}
        width={isVisibleAxis ? 54 : 0}
        domain={domain}
        allowDataOverflow={isYZoomed}
        tickCount={6}
        tickFormatter={(v) =>
          formatZoomAwareAxisTick(Number(v), metricDef.unit, false, peerDomainSpan)
        }
        tick={{ fontSize: 10, fill: color, fontFamily: 'IBM Plex Mono' }}
        axisLine={{ stroke: color, strokeOpacity: 0.45 }}
        tickLine={{ stroke: color, strokeOpacity: 0.4 }}
      />
    );
  });
}
