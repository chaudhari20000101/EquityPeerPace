import type { ReactElement } from 'react';
import { Line } from 'recharts';
import type { CompanyPeerData } from '../../types/financial.ts';
import type { AlignedChartRow } from '../../utils/valuation.ts';
import { getPeerGuidanceDataKeys } from '../../utils/guidance.ts';
import { getPeerColor } from '../../utils/formatters.ts';
import { getMarkerVerdictColor } from './ChartTooltipContent.tsx';

interface GuidanceDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: AlignedChartRow;
}

/**
 * Pure Recharts `<Line>` element builder for peer guidance Low/Mid/High overlays
 * with interactive revision trail markers. Returned directly so `<LineChart>`
 * sees direct Recharts children.
 */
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
              ? (dotProps: GuidanceDotProps) => {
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
              ? (dotProps: GuidanceDotProps) => {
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
              ? (dotProps: GuidanceDotProps) => {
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
