import type { ReactElement } from 'react';
import { Line, ReferenceLine } from 'recharts';
import type { CompanyPeerData, MetricDefinition, ValuationBandStats } from '../../types/financial.ts';
import type { AlignedChartRow } from '../../utils/valuation.ts';
import type { ChartEventMarker } from '../../utils/valuationScenarios.ts';
import { getPeerGuidanceDataKeys } from '../../utils/guidance.ts';
import { formatMultiple, getPeerColor } from '../../utils/formatters.ts';
import { getMarkerVerdictColor } from './ChartTooltipContent.tsx';

interface ActualDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: AlignedChartRow;
}

/**
 * Pure Recharts child element builders. Recharts inspects direct children of
 * `<LineChart>`, so these helpers return `<ReferenceLine>` / `<Line>` elements
 * directly instead of wrapping them in React component functions.
 */
export function renderValuationBandReferenceLines(
  valuationBandStats: ValuationBandStats,
  useMultiYAxis: boolean,
  isDark: boolean,
) {
  const yAxisId = useMultiYAxis ? valuationBandStats.ticker : undefined;
  return [
    <ReferenceLine
      key="band-median"
      y={valuationBandStats.median}
      yAxisId={yAxisId}
      ifOverflow="hidden"
      stroke={isDark ? '#FBBF24' : '#D97706'}
      strokeWidth={1.35}
      strokeDasharray="6 3"
      label={{
        value: `Med ${formatMultiple(valuationBandStats.median, 1)}`,
        position: 'insideTopRight',
        fill: isDark ? '#FBBF24' : '#B45309',
        fontSize: 10,
        fontFamily: 'IBM Plex Mono',
      }}
    />,
    <ReferenceLine
      key="band-upper-1sd"
      y={valuationBandStats.upper1Sd}
      yAxisId={yAxisId}
      ifOverflow="hidden"
      stroke={isDark ? '#F87171' : '#DC2626'}
      strokeOpacity={0.65}
      strokeWidth={1.1}
      strokeDasharray="2 4"
      label={{
        value: `+1σ ${formatMultiple(valuationBandStats.upper1Sd, 1)}`,
        position: 'insideTopLeft',
        fill: isDark ? '#F87171' : '#DC2626',
        fontSize: 10,
        fontFamily: 'IBM Plex Mono',
      }}
    />,
    <ReferenceLine
      key="band-lower-1sd"
      y={valuationBandStats.lower1Sd}
      yAxisId={yAxisId}
      ifOverflow="hidden"
      stroke={isDark ? '#34D399' : '#059669'}
      strokeOpacity={0.65}
      strokeWidth={1.1}
      strokeDasharray="2 4"
      label={{
        value: `-1σ ${formatMultiple(valuationBandStats.lower1Sd, 1)}`,
        position: 'insideBottomLeft',
        fill: isDark ? '#34D399' : '#059669',
        fontSize: 10,
        fontFamily: 'IBM Plex Mono',
      }}
    />,
  ];
}

export function renderEventMarkerReferenceLines(
  paneEventMarkers: ChartEventMarker[],
  boundaryYAxisId: string | undefined,
  isDark: boolean,
) {
  return paneEventMarkers.map((em) => {
    const isRev = em.kind === 'guidance_revision';
    const strokeColor = isRev
      ? em.direction === 'raised'
        ? isDark
          ? '#34D399'
          : '#059669'
        : em.direction === 'lowered'
          ? isDark
            ? '#F87171'
            : '#DC2626'
          : isDark
            ? '#60A5FA'
            : '#2563EB'
      : isDark
        ? '#64748B'
        : '#94A3B8';
    return (
      <ReferenceLine
        key={em.id}
        x={em.date}
        yAxisId={boundaryYAxisId}
        stroke={strokeColor}
        strokeOpacity={isRev ? 0.85 : 0.45}
        strokeDasharray={isRev ? '4 2' : '2 4'}
        label={{
          value: em.label,
          position: isRev ? 'top' : 'insideBottomLeft',
          fill: strokeColor,
          fontSize: 9,
          fontWeight: isRev ? 700 : 500,
          fontFamily: 'IBM Plex Mono',
        }}
      />
    );
  });
}

export function renderPeerActualLines(params: {
  visiblePeersWithIdx: Array<{ peer: CompanyPeerData; peerIdx: number }>;
  focalTicker: string | null;
  metricDef: MetricDefinition;
  useMultiYAxis: boolean;
  isDark: boolean;
  tickersWithActualDots?: Set<string>;
}) {
  const {
    visiblePeersWithIdx,
    focalTicker,
    metricDef,
    useMultiYAxis,
    isDark,
    tickersWithActualDots,
  } = params;
  const dotContrast = isDark ? '#0F172A' : '#FFFFFF';

  return visiblePeersWithIdx.map(({ peer, peerIdx }) => {
    const isFocal = focalTicker === peer.ticker;
    const peerColor = getPeerColor(peerIdx, isDark);
    const hasDots =
      metricDef.isStepSeries &&
      (!tickersWithActualDots || tickersWithActualDots.has(peer.ticker));
    return (
      <Line
        key={peer.ticker}
        yAxisId={useMultiYAxis ? peer.ticker : undefined}
        type={metricDef.isStepSeries ? 'linear' : 'monotone'}
        dataKey={peer.ticker}
        name={peer.ticker}
        stroke={peerColor}
        strokeWidth={isFocal ? 2.4 : 1.75}
        dot={
          hasDots
            ? (dotProps: ActualDotProps) => {
                const periodLabel = dotProps.payload?.actualDots?.[peer.ticker];
                if (
                  !periodLabel ||
                  typeof dotProps.cx !== 'number' ||
                  typeof dotProps.cy !== 'number' ||
                  !Number.isFinite(dotProps.cx) ||
                  !Number.isFinite(dotProps.cy)
                ) {
                  return null as unknown as ReactElement;
                }
                return (
                  <circle
                    key={`${peer.ticker}-dot-${dotProps.index ?? 0}`}
                    cx={dotProps.cx}
                    cy={dotProps.cy}
                    r={isFocal ? 4 : 3.25}
                    fill={peerColor}
                    stroke={dotContrast}
                    strokeWidth={1.5}
                    data-actual-dot="true"
                    data-ticker={peer.ticker}
                    data-period={periodLabel}
                  />
                );
              }
            : false
        }
        activeDot={{ r: 4.5, strokeWidth: 1.5, stroke: dotContrast }}
        isAnimationActive={false}
        connectNulls
      />
    );
  });
}

export function renderPeerGuidanceLines(params: {
  visiblePeersWithIdx: Array<{ peer: CompanyPeerData; peerIdx: number }>;
  guidedTickerSet: Set<string>;
  useMultiYAxis: boolean;
  isDark: boolean;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  tickersWithGuidMarkers?: Set<string>;
}) {
  const {
    visiblePeersWithIdx,
    guidedTickerSet,
    useMultiYAxis,
    isDark,
    onOpenGuidanceTrail,
    tickersWithGuidMarkers,
  } = params;
  const dotBg = isDark ? '#0F172A' : '#FFFFFF';

  return visiblePeersWithIdx
    .filter(({ peer }) => guidedTickerSet.has(peer.ticker))
    .flatMap(({ peer, peerIdx }) => {
      const peerColor = getPeerColor(peerIdx, isDark);
      const peerYAxisId = useMultiYAxis ? peer.ticker : undefined;
      const { lowKey, midKey, highKey } = getPeerGuidanceDataKeys(peer.ticker);
      const hasMarkers = !tickersWithGuidMarkers || tickersWithGuidMarkers.has(peer.ticker);

      return [
        <Line
          key={`${peer.ticker}-guid-high`}
          yAxisId={peerYAxisId}
          type="linear"
          dataKey={highKey}
          name={`${peer.ticker} Guidance High`}
          stroke={peerColor}
          strokeOpacity={0.62}
          strokeWidth={1.35}
          strokeDasharray="3 3"
          dot={
            hasMarkers
              ? (dotProps: ActualDotProps) => {
                  const marker = dotProps.payload?.guidMarkers?.[peer.ticker];
                  if (
                    !marker ||
                    typeof dotProps.cx !== 'number' ||
                    typeof dotProps.cy !== 'number' ||
                    !Number.isFinite(dotProps.cx) ||
                    !Number.isFinite(dotProps.cy)
                  ) {
                    return null as unknown as ReactElement;
                  }
                  return (
                    <circle
                      key={`guid-hi-${peer.ticker}-${dotProps.index ?? 0}`}
                      cx={dotProps.cx}
                      cy={dotProps.cy}
                      r={2.75}
                      fill={dotBg}
                      stroke={peerColor}
                      strokeOpacity={0.8}
                      strokeWidth={1.35}
                    />
                  );
                }
              : false
          }
          activeDot={false}
          isAnimationActive={false}
          connectNulls
        />,
        <Line
          key={`${peer.ticker}-guid-low`}
          yAxisId={peerYAxisId}
          type="linear"
          dataKey={lowKey}
          name={`${peer.ticker} Guidance Low`}
          stroke={peerColor}
          strokeOpacity={0.62}
          strokeWidth={1.35}
          strokeDasharray="2 4"
          dot={
            hasMarkers
              ? (dotProps: ActualDotProps) => {
                  const marker = dotProps.payload?.guidMarkers?.[peer.ticker];
                  if (
                    !marker ||
                    typeof dotProps.cx !== 'number' ||
                    typeof dotProps.cy !== 'number' ||
                    !Number.isFinite(dotProps.cx) ||
                    !Number.isFinite(dotProps.cy)
                  ) {
                    return null as unknown as ReactElement;
                  }
                  return (
                    <circle
                      key={`guid-lo-${peer.ticker}-${dotProps.index ?? 0}`}
                      cx={dotProps.cx}
                      cy={dotProps.cy}
                      r={2.75}
                      fill={dotBg}
                      stroke={peerColor}
                      strokeOpacity={0.8}
                      strokeWidth={1.35}
                    />
                  );
                }
              : false
          }
          activeDot={false}
          isAnimationActive={false}
          connectNulls
        />,
        <Line
          key={`${peer.ticker}-guid-mid`}
          yAxisId={peerYAxisId}
          type="linear"
          dataKey={midKey}
          name={`${peer.ticker} Guidance Mid`}
          stroke={peerColor}
          strokeOpacity={0.95}
          strokeWidth={2}
          strokeDasharray="6 3"
          dot={
            hasMarkers
              ? (dotProps: ActualDotProps) => {
                  const marker = dotProps.payload?.guidMarkers?.[peer.ticker];
            if (
              !marker ||
              typeof dotProps.cx !== 'number' ||
              typeof dotProps.cy !== 'number' ||
              !Number.isFinite(dotProps.cx) ||
              !Number.isFinite(dotProps.cy)
            ) {
              return null as unknown as ReactElement;
            }
            const verdictStroke = marker.isHistorical
              ? getMarkerVerdictColor(marker.verdict, isDark)
              : peerColor;
            return (
              <g
                key={`guid-mid-${peer.ticker}-${marker.entryId}-${dotProps.index ?? 0}`}
                data-guidance-marker="true"
                data-guidance-ticker={peer.ticker}
                data-guidance-period={marker.periodLabel}
                data-guidance-verdict={marker.verdict}
                role="button"
                tabIndex={0}
                aria-label={`Open ${peer.ticker} ${marker.periodLabel} guidance revision trail`}
                style={{ cursor: 'pointer' }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onOpenGuidanceTrail(marker.ticker, marker.entryId);
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    ev.stopPropagation();
                    onOpenGuidanceTrail(marker.ticker, marker.entryId);
                  }
                }}
              >
                <circle
                  cx={dotProps.cx}
                  cy={dotProps.cy}
                  r={5.25}
                  fill={marker.isHistorical ? peerColor : dotBg}
                  stroke={verdictStroke}
                  strokeWidth={2}
                />
                {!marker.isHistorical && (
                  <circle cx={dotProps.cx} cy={dotProps.cy} r={2} fill={peerColor} />
                )}
              </g>
            );
          }
              : false
          }
          activeDot={{ r: 5.5, strokeWidth: 2, stroke: peerColor, fill: dotBg }}
          isAnimationActive={false}
          connectNulls
        />,
      ];
    });
}
