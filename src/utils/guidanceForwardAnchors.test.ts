import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { findNearestRowIndex } from './guidance/guidanceForwardAnchors.ts';
import type { AlignedChartRow } from './valuation.ts';

describe('guidanceForwardAnchors.findNearestRowIndex', () => {
  const dayMs = 24 * 60 * 60 * 1000;
  const baseMs = Date.parse('2026-03-31T00:00:00Z');
  const rows: AlignedChartRow[] = [
    { date: '2026-03-01', timestamp: baseMs - 30 * dayMs },
    { date: '2026-03-29', timestamp: baseMs - 2 * dayMs },
    { date: '2026-05-01', timestamp: baseMs + 31 * dayMs },
  ];

  it('returns the closest row index within the 16-day tolerance window', () => {
    assert.equal(findNearestRowIndex(rows, baseMs), 1);
    assert.equal(findNearestRowIndex(rows, baseMs - 28 * dayMs), 0);
  });

  it('returns -1 when no row is within 16 days or rows are empty', () => {
    assert.equal(findNearestRowIndex(rows, baseMs + 100 * dayMs), -1);
    assert.equal(findNearestRowIndex([], baseMs), -1);
  });
});
