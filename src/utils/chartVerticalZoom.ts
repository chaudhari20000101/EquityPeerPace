export {
  applyVerticalWindowToDomain,
  computeBaseSharedDomain,
  formatZoomAwareAxisTick,
} from './chartVerticalDomain.ts';

export interface VerticalWindow {
  /** Normalized lower bound in [0, 1], where 0 = auto-fit domain min */
  bottom: number;
  /** Normalized upper bound in [0, 1], where 1 = auto-fit domain max */
  top: number;
}

export const DEFAULT_VERTICAL_WINDOW: VerticalWindow = Object.freeze({
  bottom: 0,
  top: 1,
});

/** Minimum normalized Y span (0.05 = 20x vertical zoom). */
export const MIN_VERTICAL_SPAN = 0.05;
/** Maximum normalized Y span (1.0 = 1x auto-fit). */
export const MAX_VERTICAL_SPAN = 1;
/** Multiplicative span factor per zoom-in click (~1.43x per step). */
export const VERTICAL_ZOOM_IN_FACTOR = 0.7;
/** Multiplicative span factor per zoom-out click. */
export const VERTICAL_ZOOM_OUT_FACTOR = 1 / VERTICAL_ZOOM_IN_FACTOR;
/** Fraction of the currently visible Y span shifted per Pan Up / Pan Down click. */
export const VERTICAL_PAN_STEP_RATIO = 0.25;

const EPSILON = 1e-4;

export function isDefaultVerticalWindow(win?: VerticalWindow | null): boolean {
  if (!win) return true;
  return win.bottom <= EPSILON && win.top >= 1 - EPSILON;
}

export function clampVerticalWindow(win: VerticalWindow): VerticalWindow {
  const rawBottom = Number.isFinite(win.bottom) ? win.bottom : 0;
  const rawTop = Number.isFinite(win.top) ? win.top : 1;
  const orderedBottom = Math.min(rawBottom, rawTop);
  const orderedTop = Math.max(rawBottom, rawTop);

  let span = orderedTop - orderedBottom;
  if (span >= 1 - 0.005) {
    return DEFAULT_VERTICAL_WINDOW;
  }
  if (span < MIN_VERTICAL_SPAN) {
    span = MIN_VERTICAL_SPAN;
  }
  if (span > MAX_VERTICAL_SPAN) {
    span = MAX_VERTICAL_SPAN;
  }

  // Keep midpoint when span was expanded to MIN_VERTICAL_SPAN
  let bottom = orderedBottom;
  if (orderedTop - orderedBottom < MIN_VERTICAL_SPAN) {
    const mid = (orderedBottom + orderedTop) / 2;
    bottom = mid - span / 2;
  }

  const maxBottom = Math.max(0, 1 - span);
  bottom = Math.min(Math.max(bottom, 0), maxBottom);
  const top = Math.min(1, bottom + span);

  return {
    bottom: Math.round(bottom * 1_000_000) / 1_000_000,
    top: Math.round(top * 1_000_000) / 1_000_000,
  };
}

export function getVerticalZoomLevel(win?: VerticalWindow | null): number {
  if (isDefaultVerticalWindow(win)) return 1;
  const safe = clampVerticalWindow(win!);
  const span = Math.max(MIN_VERTICAL_SPAN, safe.top - safe.bottom);
  return 1 / span;
}

/**
 * Scales the vertical viewport around `anchorRatio` (0 = bottom of current view,
 * 0.5 = vertical midpoint, 1 = top of current view).
 * `factor < 1` zooms in (smaller span); `factor > 1` zooms out (larger span).
 */
export function zoomVerticalWindow(
  win: VerticalWindow,
  factor: number,
  anchorRatio = 0.5,
): VerticalWindow {
  const safe = clampVerticalWindow(win);
  const clampedAnchor = Math.min(1, Math.max(0, anchorRatio));
  const currentSpan = safe.top - safe.bottom;
  const nextSpan = Math.min(
    MAX_VERTICAL_SPAN,
    Math.max(MIN_VERTICAL_SPAN, currentSpan * factor),
  );

  if (nextSpan >= 1 - 0.005) {
    return DEFAULT_VERTICAL_WINDOW;
  }

  const anchorValue = safe.bottom + currentSpan * clampedAnchor;
  const nextBottom = anchorValue - nextSpan * clampedAnchor;
  const nextTop = nextBottom + nextSpan;

  return clampVerticalWindow({ bottom: nextBottom, top: nextTop });
}

/**
 * Shifts the zoomed vertical window up (`deltaInSpanUnits > 0`) or down (`< 0`)
 * by a fraction of the currently visible span, clamping cleanly within [0, 1].
 */
export function panVerticalWindow(
  win: VerticalWindow,
  deltaInSpanUnits: number,
): VerticalWindow {
  if (isDefaultVerticalWindow(win)) return DEFAULT_VERTICAL_WINDOW;
  const safe = clampVerticalWindow(win);
  const span = safe.top - safe.bottom;
  const delta = span * deltaInSpanUnits;
  return clampVerticalWindow({
    bottom: safe.bottom + delta,
    top: safe.top + delta,
  });
}

/**
 * Maps a vertical window to a scrollbar top ratio in [0, 1]:
 *   0 = scrolled to the very top (highest Y values, top === 1)
 *   1 = scrolled to the very bottom (lowest Y values, bottom === 0)
 */
export function getVerticalScrollTopRatio(win?: VerticalWindow | null): number {
  if (isDefaultVerticalWindow(win)) return 0;
  const safe = clampVerticalWindow(win!);
  const span = safe.top - safe.bottom;
  const scrollable = 1 - span;
  if (scrollable <= EPSILON) return 0;
  return Math.min(1, Math.max(0, (1 - safe.top) / scrollable));
}

/**
 * Sets the vertical window position from a scrollbar top ratio in [0, 1]
 * (0 = top / highest values, 1 = bottom / lowest values) while preserving zoom level.
 */
export function setVerticalWindowFromScrollTop(
  win: VerticalWindow,
  scrollTopRatio: number,
): VerticalWindow {
  if (isDefaultVerticalWindow(win)) return DEFAULT_VERTICAL_WINDOW;
  const safe = clampVerticalWindow(win);
  const span = safe.top - safe.bottom;
  const clampedRatio = Math.min(1, Math.max(0, scrollTopRatio));
  const scrollable = 1 - span;
  const nextTop = 1 - clampedRatio * scrollable;
  const nextBottom = nextTop - span;
  return clampVerticalWindow({ bottom: nextBottom, top: nextTop });
}
