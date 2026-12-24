import type { TimeframeRange } from '../../types/financial.ts';
import type { TimelineSlot } from './timelineAndZoom.ts';

export interface ZoomWindow {
  start: number;
  end: number;
}

const MIN_ZOOM_SPAN = 12; // Minimum ~1 quarter visible
const QUARTER_MS = (365.25 / 4) * 24 * 60 * 60 * 1000;
const DEFAULT_PAST_QUARTERS = 13;
const DEFAULT_FUTURE_QUARTERS = 4;

export function clampZoomWindow(
  start: number,
  end: number,
  totalLength: number,
  minSpan = MIN_ZOOM_SPAN,
): ZoomWindow {
  if (totalLength <= 1) return { start: 0, end: 0 };
  const maxIdx = totalLength - 1;
  const effectiveMinSpan = Math.min(minSpan, maxIdx);

  let s = Math.round(start);
  let e = Math.round(end);

  if (s > e) {
    const tmp = s;
    s = e;
    e = tmp;
  }

  s = Math.max(0, Math.min(maxIdx - effectiveMinSpan, s));
  e = Math.max(s + effectiveMinSpan, Math.min(maxIdx, e));

  if (e - s < effectiveMinSpan) {
    s = Math.max(0, e - effectiveMinSpan);
  }

  return { start: s, end: e };
}

export function getInitialZoomWindowForTimeframe(
  timeline: TimelineSlot[],
  range: TimeframeRange,
): ZoomWindow {
  const total = timeline.length;
  if (total <= 1) return { start: 0, end: 0 };
  if (range === '5y') return { start: 0, end: total - 1 };

  let lastHistIdx = total - 1;
  for (let i = total - 1; i >= 0; i--) {
    if (!timeline[i].isFuture) {
      lastHistIdx = i;
      break;
    }
  }

  const lastHistMs = timeline[lastHistIdx].timestamp;
  const pastQuarters = range === '1y' ? 4 : DEFAULT_PAST_QUARTERS;
  const startCutoffMs = lastHistMs - pastQuarters * QUARTER_MS;
  const endCutoffMs = lastHistMs + DEFAULT_FUTURE_QUARTERS * QUARTER_MS;

  const startIdx = timeline.findIndex((slot) => slot.timestamp >= startCutoffMs);

  let endIdx = lastHistIdx;
  for (let i = lastHistIdx; i < total; i++) {
    if (timeline[i].timestamp <= endCutoffMs) {
      endIdx = i;
    } else {
      break;
    }
  }

  return clampZoomWindow(startIdx >= 0 ? startIdx : 0, endIdx, total);
}

export function zoomWindowAroundCenter(
  current: ZoomWindow,
  totalLength: number,
  factor: number,
  minSpan = MIN_ZOOM_SPAN,
): ZoomWindow {
  if (totalLength <= 1) return { start: 0, end: 0 };
  const maxIdx = totalLength - 1;
  const currentSpan = Math.max(1, current.end - current.start);
  const center = (current.start + current.end) / 2;
  const effectiveMinSpan = Math.min(minSpan, maxIdx);
  const nextSpan = Math.max(
    effectiveMinSpan,
    Math.min(maxIdx, Math.round(currentSpan * factor)),
  );

  let nextStart = Math.round(center - nextSpan / 2);
  let nextEnd = nextStart + nextSpan;

  if (nextStart < 0) {
    nextStart = 0;
    nextEnd = nextSpan;
  }
  if (nextEnd > maxIdx) {
    nextEnd = maxIdx;
    nextStart = Math.max(0, maxIdx - nextSpan);
  }

  return clampZoomWindow(nextStart, nextEnd, totalLength, minSpan);
}

export function panZoomWindow(
  current: ZoomWindow,
  totalLength: number,
  deltaSteps: number,
): ZoomWindow {
  if (totalLength <= 1) return { start: 0, end: 0 };
  const maxIdx = totalLength - 1;
  const span = current.end - current.start;
  let nextStart = Math.round(current.start + deltaSteps);
  nextStart = Math.max(0, Math.min(maxIdx - span, nextStart));
  return { start: nextStart, end: nextStart + span };
}
