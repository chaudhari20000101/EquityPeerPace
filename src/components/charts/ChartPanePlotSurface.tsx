import { useEffect, useMemo, useRef, useState, type WheelEvent as ReactWheelEvent } from 'react';
import {
  CartesianGrid,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import type {
  CompanyPeerData,
  MetricDefinition,
  MetricKey,
  PriceDataSource,
  ValuationBandStats,
} from '../../types/financial.ts';
import type { AlignedChartRow } from '../../utils/valuation.ts';
import type { ChartEventMarker } from '../../utils/valuationScenarios.ts';
import { formatShortDate } from '../../utils/formatters.ts';
import type { VerticalWindow } from '../../utils/chartVerticalZoom.ts';
import { ChartTooltipContent } from './ChartTooltipContent.tsx';
import { PaneVerticalScrollbar } from './PaneVerticalScrollbar.tsx';
import { renderChartPaneYAxes } from './ChartPaneSubParts.tsx';
import {
  renderEventMarkerReferenceLines,
  renderPeerActualLines,
  renderPeerGuidanceLines,
  renderValuationBandReferenceLines,
} from './ChartPaneLines.tsx';

interface ChartPanePlotSurfaceProps {
  paneId: string;
  paneMetric: MetricKey;
  metricDef: MetricDefinition;
  idx: number;
  data: AlignedChartRow[];
  hasGuidanceSeries: boolean;
  guidedTickerSet: Set<string>;
  visiblePeersWithIdx: Array<{ peer: CompanyPeerData; peerIdx: number }>;
  visibleTickers: string[];
  peerColorByTicker: Record<string, string>;
  priceSourceByTicker: Record<string, PriceDataSource | undefined>;
  focalTicker: string | null;
  effectiveFairComparison: boolean;
  useMultiYAxis: boolean;
  displayedAxisOrder: string[];
  peerDomains: Record<string, [number, number]> | null;
  zoomedSharedDomain: [number, number] | null;
  sharedDomainSpan: number | undefined;
  verticalWindow: VerticalWindow;
  isYZoomed: boolean;
  valuationBandStats: ValuationBandStats | null;
  showEvents: boolean;
  paneEventMarkers: ChartEventMarker[];
  eventMarkersByDate: Record<string, ChartEventMarker>;
  showBoundaryRef: boolean;
  lastHistoricalDate: string | null;
  boundaryYAxisId: string | undefined;
  paneHeightClass: string;
  isDark: boolean;
  onPaneWheel: (paneId: string, e: ReactWheelEvent<HTMLDivElement>) => void;
  onUpdateVerticalWindow: (
    paneId: string,
    updater: (prev: VerticalWindow) => VerticalWindow,
  ) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
}

export function ChartPanePlotSurface({
  paneId,
  paneMetric,
  metricDef,
  idx,
  data,
  hasGuidanceSeries,
  guidedTickerSet,
  visiblePeersWithIdx,
  visibleTickers,
  peerColorByTicker,
  priceSourceByTicker,
  focalTicker,
  effectiveFairComparison,
  useMultiYAxis,
  displayedAxisOrder,
  peerDomains,
  zoomedSharedDomain,
  sharedDomainSpan,
  verticalWindow,
  isYZoomed,
  valuationBandStats,
  showEvents,
  paneEventMarkers,
  eventMarkersByDate,
  showBoundaryRef,
  lastHistoricalDate,
  boundaryYAxisId,
  paneHeightClass,
  isDark,
  onPaneWheel,
  onUpdateVerticalWindow,
  onOpenGuidanceTrail,
}: ChartPanePlotSurfaceProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(
    () => idx < 2 || typeof IntersectionObserver === 'undefined',
  );

  useEffect(() => {
    if (idx < 2 || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }
    const el = surfaceRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsNearViewport(entry.isIntersecting);
      },
      { rootMargin: '360px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [idx]);

  const { tickersWithActualDots, tickersWithGuidMarkers } = useMemo(() => {
    const actual = new Set<string>();
    const guid = new Set<string>();
    if (!metricDef.isStepSeries && !hasGuidanceSeries) {
      return { tickersWithActualDots: actual, tickersWithGuidMarkers: guid };
    }
    for (const row of data) {
      if (metricDef.isStepSeries && row.actualDots) {
        for (const ticker of Object.keys(row.actualDots)) {
          if (row.actualDots[ticker]) actual.add(ticker);
        }
      }
      if (hasGuidanceSeries && row.guidMarkers) {
        for (const ticker of Object.keys(row.guidMarkers)) {
          if (row.guidMarkers[ticker]) guid.add(ticker);
        }
      }
    }
    return { tickersWithActualDots: actual, tickersWithGuidMarkers: guid };
  }, [data, metricDef.isStepSeries, hasGuidanceSeries]);

  return (
    <div
      ref={surfaceRef}
      data-testid={`pane-chart-surface-${idx}`}
      role="region"
      aria-label={`${metricDef.label} trend chart`}
      onWheel={(e) => onPaneWheel(paneId, e)}
      className={`flex items-stretch ${paneHeightClass}`}
    >
      <div className="flex-1 min-w-0 pl-1 pr-1.5 pt-3 pb-2">
        {!isNearViewport ? (
          <div
            aria-hidden="true"
            className="w-full h-full rounded border border-dashed border-slate-200/80 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-900/30"
          />
        ) : (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            syncId="peer-lens-weekly"
            margin={{ top: 8, right: useMultiYAxis ? 6 : 16, left: 2, bottom: 4 }}
            onClick={(chartState) => {
              const activePayload = (
                chartState as {
                  activePayload?: { payload?: AlignedChartRow }[];
                } | null
              )?.activePayload;
              const row = activePayload?.[0]?.payload;
              const markers = row?.guidMarkers;
              if (markers) {
                const preferred =
                  (focalTicker && markers[focalTicker]) ||
                  visibleTickers.map((t) => markers[t]).find(Boolean);
                if (preferred) {
                  onOpenGuidanceTrail(preferred.ticker, preferred.entryId);
                }
              } else if (row?.guidMarker) {
                onOpenGuidanceTrail(row.guidMarker.ticker, row.guidMarker.entryId);
              }
            }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={isDark ? '#1E293B' : '#E2E8F0'}
              vertical={useMultiYAxis}
              horizontal={!useMultiYAxis}
            />
            <XAxis
              dataKey="date"
              tickFormatter={formatShortDate}
              minTickGap={42}
              tick={{
                fontSize: 11,
                fill: isDark ? '#94A3B8' : '#64748B',
                fontFamily: 'IBM Plex Mono',
              }}
              axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
              tickLine={false}
            />

            {renderChartPaneYAxes({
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
            })}

            <Tooltip
              content={
                <ChartTooltipContent
                  unit={metricDef.unit}
                  fairComparison={effectiveFairComparison}
                  peerOrder={visibleTickers}
                  peerColorByTicker={peerColorByTicker}
                  priceSourceByTicker={priceSourceByTicker}
                  showPriceSource={
                    paneMetric === 'stock_price' ||
                    paneMetric === 'hist_pe' ||
                    paneMetric.startsWith('val_')
                  }
                  eventMarkersByDate={showEvents ? eventMarkersByDate : undefined}
                />
              }
            />

            {effectiveFairComparison && (
              <ReferenceLine
                y={0}
                ifOverflow="hidden"
                stroke={isDark ? '#64748B' : '#94A3B8'}
                strokeDasharray="4 4"
              />
            )}

            {valuationBandStats &&
              renderValuationBandReferenceLines(valuationBandStats, useMultiYAxis, isDark)}

            {showBoundaryRef && lastHistoricalDate && (
              <ReferenceLine
                x={lastHistoricalDate}
                yAxisId={boundaryYAxisId}
                stroke={isDark ? '#64748B' : '#94A3B8'}
                strokeDasharray="3 3"
                label={{
                  value: 'Latest Reported',
                  position: 'insideTopRight',
                  fill: isDark ? '#94A3B8' : '#64748B',
                  fontSize: 10,
                  fontFamily: 'IBM Plex Mono',
                }}
              />
            )}

            {showEvents &&
              renderEventMarkerReferenceLines(paneEventMarkers, boundaryYAxisId, isDark)}

            {renderPeerActualLines({
              visiblePeersWithIdx,
              focalTicker,
              metricDef,
              useMultiYAxis,
              isDark,
              tickersWithActualDots,
            })}

            {hasGuidanceSeries &&
              renderPeerGuidanceLines({
                visiblePeersWithIdx,
                guidedTickerSet,
                useMultiYAxis,
                isDark,
                onOpenGuidanceTrail,
                tickersWithGuidMarkers,
              })}
          </LineChart>
        </ResponsiveContainer>
        )}
      </div>
      {isYZoomed && (
        <PaneVerticalScrollbar
          paneIdx={idx}
          metricLabel={metricDef.shortLabel}
          window={verticalWindow}
          onChange={(next) => onUpdateVerticalWindow(paneId, () => next)}
        />
      )}
    </div>
  );
}
