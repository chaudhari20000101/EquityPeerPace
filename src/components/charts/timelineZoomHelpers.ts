import type { CompanyPeerData } from '../../types/financial.ts';
import type { TimelineSlot, ZoomWindow } from '../../utils/valuation.ts';
import { clampZoomWindow, panZoomWindow } from '../../utils/valuation.ts';

export const MIN_ZOOM_SPAN = 12;
export type ZoomDragMode = 'move' | 'left' | 'right' | null;

export function findLastHistoricalIdx(timeline: TimelineSlot[]): number {
  const total = timeline.length;
  for (let i = total - 1; i >= 0; i--) {
    if (!timeline[i].isFuture) return i;
  }
  return total - 1;
}

export function buildFocalSparklinePath(
  focalPeer: CompanyPeerData | null,
  timeline: TimelineSlot[],
): string {
  const total = timeline.length;
  if (!focalPeer || total < 2) return '';
  const maxIdx = Math.max(1, total - 1);
  const priceByDate = new Map(focalPeer.weeklyPrices.map((p) => [p.date, p.close]));
  const pts: { x: number; y: number }[] = [];
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let i = 0; i < total; i++) {
    if (timeline[i].isFuture) continue;
    const close = priceByDate.get(timeline[i].date);
    if (typeof close === 'number' && Number.isFinite(close)) {
      if (close < minVal) minVal = close;
      if (close > maxVal) maxVal = close;
      pts.push({ x: (i / maxIdx) * 1000, y: close });
    }
  }
  if (pts.length < 2 || maxVal <= minVal) return '';

  return pts
    .map((pt, idx) => {
      const yNorm = 30 - ((pt.y - minVal) / (maxVal - minVal)) * 24;
      return `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${yNorm.toFixed(1)}`;
    })
    .join(' ');
}

export function computeNextZoomFromDrag(params: {
  mode: Exclude<ZoomDragMode, null>;
  originWindow: ZoomWindow;
  total: number;
  deltaIdx: number;
}): ZoomWindow {
  const { mode, originWindow, total, deltaIdx } = params;
  if (mode === 'move') {
    return panZoomWindow(originWindow, total, deltaIdx);
  }
  if (mode === 'left') {
    const nextStart = Math.min(originWindow.end - MIN_ZOOM_SPAN, originWindow.start + deltaIdx);
    return clampZoomWindow(nextStart, originWindow.end, total, MIN_ZOOM_SPAN);
  }
  const nextEnd = Math.max(originWindow.start + MIN_ZOOM_SPAN, originWindow.end + deltaIdx);
  return clampZoomWindow(originWindow.start, nextEnd, total, MIN_ZOOM_SPAN);
}

export function computeNextZoomFromHandleKey(params: {
  side: 'left' | 'right';
  key: string;
  zoomWindow: ZoomWindow;
  total: number;
}): ZoomWindow | null {
  const { side, key, zoomWindow, total } = params;
  if (side === 'left') {
    if (key === 'ArrowLeft') {
      return clampZoomWindow(zoomWindow.start - 4, zoomWindow.end, total, MIN_ZOOM_SPAN);
    }
    if (key === 'ArrowRight') {
      return clampZoomWindow(zoomWindow.start + 4, zoomWindow.end, total, MIN_ZOOM_SPAN);
    }
    if (key === 'Home') {
      return clampZoomWindow(0, zoomWindow.end, total, MIN_ZOOM_SPAN);
    }
    if (key === 'End') {
      return clampZoomWindow(
        zoomWindow.end - MIN_ZOOM_SPAN,
        zoomWindow.end,
        total,
        MIN_ZOOM_SPAN,
      );
    }
    return null;
  }

  if (key === 'ArrowLeft') {
    return clampZoomWindow(zoomWindow.start, zoomWindow.end - 4, total, MIN_ZOOM_SPAN);
  }
  if (key === 'ArrowRight') {
    return clampZoomWindow(zoomWindow.start, zoomWindow.end + 4, total, MIN_ZOOM_SPAN);
  }
  if (key === 'Home') {
    return clampZoomWindow(
      zoomWindow.start,
      zoomWindow.start + MIN_ZOOM_SPAN,
      total,
      MIN_ZOOM_SPAN,
    );
  }
  if (key === 'End') {
    return clampZoomWindow(zoomWindow.start, total - 1, total, MIN_ZOOM_SPAN);
  }
  return null;
}
