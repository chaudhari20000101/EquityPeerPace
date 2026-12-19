import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeGuidanceScreenerSummary,
  filterAndSortGuidanceScreenerRows,
  isGuidanceRaised,
  isHighHitRate,
  type GuidanceScreenerRow,
} from './guidanceScreener.ts';

const SAMPLE_ROWS: GuidanceScreenerRow[] = [
  {
    ticker: 'ALPHA',
    companyName: 'Alpha Labs',
    cmp: 1200,
    marketCapCr: 25000,
    evaluatedCount: 4,
    beatCount: 3,
    inRangeCount: 1,
    missedCount: 0,
    hitRatePct: 100,
    managementStyle: 'Conservative',
    netRevisionTrend: 'raised',
    latestSalesDirection: 'raised',
    latestSalesGrowthLow: 18,
    latestSalesGrowthHigh: 22,
    aiFetchedAt: '2026-12-10T00:00:00Z',
    entryCount: 6,
  },
  {
    ticker: 'BETA',
    companyName: 'Beta Retail',
    cmp: 450,
    marketCapCr: 8000,
    evaluatedCount: 1,
    beatCount: 1,
    inRangeCount: 0,
    missedCount: 0,
    hitRatePct: 100,
    managementStyle: 'Conservative',
    netRevisionTrend: 'raised',
    latestSalesDirection: 'reiterated',
    latestSalesGrowthLow: 10,
    latestSalesGrowthHigh: 12,
    aiFetchedAt: '2026-12-12T00:00:00Z',
    entryCount: 3,
  },
  {
    ticker: 'GAMMA',
    companyName: 'Gamma Motors',
    cmp: 800,
    marketCapCr: 40000,
    evaluatedCount: 4,
    beatCount: 1,
    inRangeCount: 2,
    missedCount: 1,
    hitRatePct: 75,
    managementStyle: 'Accurate',
    netRevisionTrend: 'steady',
    latestSalesDirection: 'reiterated',
    latestSalesGrowthLow: 8,
    latestSalesGrowthHigh: 10,
    aiFetchedAt: '2026-12-09T00:00:00Z',
    entryCount: 5,
  },
  {
    ticker: 'DELTA',
    companyName: 'Delta Infra',
    cmp: 300,
    marketCapCr: 5000,
    evaluatedCount: 4,
    beatCount: 0,
    inRangeCount: 1,
    missedCount: 3,
    hitRatePct: 25,
    managementStyle: 'Aggressive',
    netRevisionTrend: 'lowered',
    latestSalesDirection: 'lowered',
    latestSalesGrowthLow: 4,
    latestSalesGrowthHigh: 6,
    aiFetchedAt: '2026-12-01T00:00:00Z',
    entryCount: 4,
  },
];

test('isGuidanceRaised and isHighHitRate enforce revision and min-evaluated thresholds', () => {
  assert.equal(isGuidanceRaised(SAMPLE_ROWS[0]), true);
  assert.equal(isGuidanceRaised(SAMPLE_ROWS[1]), true);
  assert.equal(isGuidanceRaised(SAMPLE_ROWS[2]), false);

  assert.equal(isHighHitRate(SAMPLE_ROWS[0]), true);
  assert.equal(isHighHitRate(SAMPLE_ROWS[1]), false); // only 1 evaluated period
  assert.equal(isHighHitRate(SAMPLE_ROWS[2]), true); // 75% with 4 evaluated
  assert.equal(isHighHitRate(SAMPLE_ROWS[3]), false);
});

test('computeGuidanceScreenerSummary aggregates raised and high-hit counts accurately', () => {
  const summary = computeGuidanceScreenerSummary(SAMPLE_ROWS);
  assert.deepEqual(summary, {
    totalGuided: 4,
    raisedCount: 2,
    highHitCount: 2,
    raisedAndHighCount: 1,
  });
});

test('filterAndSortGuidanceScreenerRows applies filters, search, and sorting cleanly', () => {
  const raisedAndHigh = filterAndSortGuidanceScreenerRows(SAMPLE_ROWS, {
    filter: 'raised_and_high',
    sort: 'hit_rate',
    search: '',
  });
  assert.deepEqual(raisedAndHigh.map((r) => r.ticker), ['ALPHA']);

  const lowered = filterAndSortGuidanceScreenerRows(SAMPLE_ROWS, {
    filter: 'lowered',
    sort: 'ticker',
    search: '',
  });
  assert.deepEqual(lowered.map((r) => r.ticker), ['DELTA']);

  const byMcap = filterAndSortGuidanceScreenerRows(SAMPLE_ROWS, {
    filter: 'all',
    sort: 'mcap',
    search: '',
  });
  assert.deepEqual(byMcap.map((r) => r.ticker), ['GAMMA', 'ALPHA', 'BETA', 'DELTA']);

  const searched = filterAndSortGuidanceScreenerRows(SAMPLE_ROWS, {
    filter: 'all',
    sort: 'ticker',
    search: 'retail',
  });
  assert.deepEqual(searched.map((r) => r.ticker), ['BETA']);
});
