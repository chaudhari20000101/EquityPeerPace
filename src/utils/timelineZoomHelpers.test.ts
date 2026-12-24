import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFocalSparklinePath,
  computeNextZoomFromDrag,
  computeNextZoomFromHandleKey,
  findLastHistoricalIdx,
  MIN_ZOOM_SPAN,
} from '../components/charts/timelineZoomHelpers.ts';
import type { TimelineSlot } from './valuation.ts';

function makeTimeline(histCount: number, futureCount = 0): TimelineSlot[] {
  const slots: TimelineSlot[] = [];
  for (let i = 0; i < histCount + futureCount; i++) {
    slots.push({
      date: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`,
      timestamp: i * 604800,
      isFuture: i >= histCount,
    });
  }
  return slots;
}

describe('timelineZoomHelpers', () => {
  it('finds the last historical index accurately', () => {
    assert.equal(findLastHistoricalIdx(makeTimeline(10, 4)), 9);
    assert.equal(findLastHistoricalIdx(makeTimeline(8, 0)), 7);
  });

  it('builds a valid SVG path only from historical points', () => {
    const timeline = makeTimeline(3, 2);
    const path = buildFocalSparklinePath(
      {
        weeklyPrices: [
          { date: timeline[0].date, timestamp: 1, close: 100 },
          { date: timeline[1].date, timestamp: 2, close: 150 },
          { date: timeline[2].date, timestamp: 3, close: 200 },
        ],
      } as never,
      timeline,
    );
    assert.match(path, /^M0\.0,30\.0 L250\.0,18\.0 L500\.0,6\.0$/);
  });

  it('clamps drag and keyboard handle adjustments to MIN_ZOOM_SPAN', () => {
    const origin = { start: 10, end: 30 };
    assert.deepEqual(
      computeNextZoomFromDrag({ mode: 'move', originWindow: origin, total: 50, deltaIdx: 5 }),
      { start: 15, end: 35 },
    );
    const squeezed = computeNextZoomFromDrag({
      mode: 'left',
      originWindow: origin,
      total: 50,
      deltaIdx: 99,
    });
    assert.equal(squeezed.end - squeezed.start, MIN_ZOOM_SPAN);
    assert.deepEqual(
      computeNextZoomFromHandleKey({ side: 'right', key: 'End', zoomWindow: origin, total: 50 }),
      { start: 10, end: 49 },
    );
    assert.equal(
      computeNextZoomFromHandleKey({ side: 'left', key: 'Enter', zoomWindow: origin, total: 50 }),
      null,
    );
  });
});
