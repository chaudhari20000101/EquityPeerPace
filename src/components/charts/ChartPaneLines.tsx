import type { ReactElement } from 'react';
import { Line, ReferenceLine } from 'recharts';
import type { CompanyPeerData, MetricDefinition, ValuationBandStats } from '../../types/financial.ts';
import type { AlignedChartRow } from '../../utils/valuation.ts';
import type { ChartEventMarker } from '../../utils/valuationScenarios.ts';
import { formatMultiple, getPeerColor } from '../../utils/formatters.ts';
import type {
  EventLabelLayout,
  EventLabelPlacement,
} from './chartEventLabelLayout.ts';
import {
  EVENT_LABEL_BASE_OFFSET,
  EVENT_LABEL_ROW_HEIGHT,
} from './chartEventLabelLayout.ts';

export { renderPeerGuidanceLines } from './ChartPaneGuidanceLines.tsx';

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

interface EventLabelRenderProps {
  viewBox?: { x?: number; y?: number; width?: number; height?: number };
}

function renderEventMarkerLabel(params: {
  marker: ChartEventMarker;
  placement?: EventLabelPlacement;
  strokeColor: string;
  haloColor: string;
}) {
  const { marker, placement, strokeColor, haloColor } = params;
  return (props: EventLabelRenderProps) => {
    const x = props.viewBox?.x;
    const y = props.viewBox?.y;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null as unknown as ReactElement;
    }
    const row = placement?.row ?? 0;
    const textAnchor = placement?.textAnchor ?? 'middle';
    const xOffset = placement?.xOffset ?? 0;
    const baselineY = y - EVENT_LABEL_BASE_OFFSET - row * EVENT_LABEL_ROW_HEIGHT;
    return (
      <g className="recharts-reference-line-label">
        <title>{`${marker.title}${marker.detail ? ` — ${marker.detail}` : ''}`}</title>
        {row > 0 && (
          <line
            x1={x}
            y1={y}
            x2={x}
            y2={baselineY + 2}
            stroke={strokeColor}
            strokeOpacity={0.5}
            strokeWidth={1}
          />
        )}
        <text
          x={x + xOffset}
          y={baselineY}
          textAnchor={textAnchor}
          fill={strokeColor}
          stroke={haloColor}
          strokeWidth={3.5}
          strokeLinejoin="round"
          paintOrder="stroke"
          fontSize={9.5}
          fontWeight={700}
          fontFamily="IBM Plex Mono, ui-monospace, monospace"
        >
          {marker.label}
        </text>
      </g>
    );
  };
}

export function renderEventMarkerReferenceLines(
  paneEventMarkers: ChartEventMarker[],
  boundaryYAxisId: string | undefined,
  isDark: boolean,
  labelLayout?: EventLabelLayout,
) {
  const haloColor = isDark ? '#0F172A' : '#FFFFFF';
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
        label={
          isRev
            ? renderEventMarkerLabel({
                marker: em,
                placement: labelLayout?.byId[em.id],
                strokeColor,
                haloColor,
              })
            : {
                value: em.label,
                position: 'insideBottomLeft',
                fill: strokeColor,
                fontSize: 9,
                fontWeight: 500,
                fontFamily: 'IBM Plex Mono',
              }
        }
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
