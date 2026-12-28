import type { ChartEventMarker } from '../../utils/valuationScenarios.ts';

export interface EventLabelPlacement {
  marker: ChartEventMarker;
  /** 0 = closest above plot area, 1 = middle lane, 2 = top lane */
  row: number;
  /** Normalized horizontal position in [0, 1] across the visible timeline */
  ratio: number;
  textAnchor: 'start' | 'middle' | 'end';
  xOffset: number;
}

export interface EventLabelLayout {
  placements: EventLabelPlacement[];
  byId: Record<string, EventLabelPlacement>;
  rowCount: number;
  /** Recommended top chart margin (px) so every top label renders fully inside the SVG */
  recommendedTopMargin: number;
}

export const EVENT_LABEL_ROW_HEIGHT = 14;
export const EVENT_LABEL_BASE_OFFSET = 6;
export const EVENT_LABEL_MAX_ROWS = 4;

function estimateHalfWidthRatio(label: string, plotWidthPx: number): number {
  const safePlotWidth = Math.max(220, plotWidthPx);
  // True width at 9.5px monospace (~6.2px/char) + 10px inter-label breathing room.
  const fullPx = label.length * 6.2 + 10;
  return Math.max(0.03, Math.min(0.26, fullPx / safePlotWidth / 2));
}

function resolveAnchor(ratio: number): {
  textAnchor: 'start' | 'middle' | 'end';
  xOffset: number;
} {
  if (ratio <= 0.14) return { textAnchor: 'start', xOffset: 2 };
  if (ratio >= 0.86) return { textAnchor: 'end', xOffset: -2 };
  return { textAnchor: 'middle', xOffset: 0 };
}

function computeOccupiedInterval(
  ratio: number,
  label: string,
  anchor: 'start' | 'middle' | 'end',
  plotWidthPx: number,
): [number, number] {
  const half = estimateHalfWidthRatio(label, plotWidthPx);
  const width = half * 2;
  if (anchor === 'start') return [ratio, ratio + width];
  if (anchor === 'end') return [ratio - width, ratio];
  return [ratio - half, ratio + half];
}

/**
 * Assigns vertical lanes above the chart plot area for guidance-revision markers
 * so adjacent event labels never clip at the top SVG edge or collide horizontally.
 */
export function computeEventLabelLayout(
  markers: ChartEventMarker[],
  visibleStartTs: number | null,
  visibleEndTs: number | null,
  maxRows: number = EVENT_LABEL_MAX_ROWS,
  plotWidthPx: number = 320,
): EventLabelLayout {
  const topMarkers = markers
    .filter((m) => m.kind === 'guidance_revision')
    .sort((a, b) => a.timestamp - b.timestamp);

  if (topMarkers.length === 0) {
    return {
      placements: [],
      byId: {},
      rowCount: 0,
      recommendedTopMargin: 10,
    };
  }

  const start =
    visibleStartTs !== null && Number.isFinite(visibleStartTs)
      ? visibleStartTs
      : topMarkers[0].timestamp;
  const end =
    visibleEndTs !== null && Number.isFinite(visibleEndTs)
      ? visibleEndTs
      : topMarkers[topMarkers.length - 1].timestamp;
  const span = Math.max(1, end - start);

  const safeMaxRows = Math.max(1, Math.floor(maxRows));
  const rowEnds: number[] = Array.from({ length: safeMaxRows }, () => -Infinity);
  const placements: EventLabelPlacement[] = [];
  const byId: Record<string, EventLabelPlacement> = {};
  let maxRowUsed = 0;

  for (const marker of topMarkers) {
    const rawRatio = (marker.timestamp - start) / span;
    const ratio = Math.max(0, Math.min(1, Number.isFinite(rawRatio) ? rawRatio : 0.5));
    const { textAnchor, xOffset } = resolveAnchor(ratio);
    const [segStart, segEnd] = computeOccupiedInterval(ratio, marker.label, textAnchor, plotWidthPx);

    // Pick lowest row whose previous label ended before this label begins.
    let chosenRow = -1;
    for (let r = 0; r < safeMaxRows; r++) {
      if (rowEnds[r] <= segStart) {
        chosenRow = r;
        break;
      }
    }
    if (chosenRow === -1) {
      // Every lane is busy; choose the lane with the largest clearance (earliest end).
      let earliestEnd = Infinity;
      chosenRow = 0;
      for (let r = 0; r < safeMaxRows; r++) {
        if (rowEnds[r] < earliestEnd) {
          earliestEnd = rowEnds[r];
          chosenRow = r;
        }
      }
    }

    rowEnds[chosenRow] = Math.max(rowEnds[chosenRow], segEnd);
    if (chosenRow > maxRowUsed) maxRowUsed = chosenRow;

    const placement: EventLabelPlacement = {
      marker,
      row: chosenRow,
      ratio,
      textAnchor,
      xOffset,
    };
    placements.push(placement);
    byId[marker.id] = placement;
  }

  const rowCount = maxRowUsed + 1;
  const recommendedTopMargin = Math.max(
    10,
    EVENT_LABEL_BASE_OFFSET + rowCount * EVENT_LABEL_ROW_HEIGHT + 4,
  );

  return {
    placements,
    byId,
    rowCount,
    recommendedTopMargin,
  };
}
