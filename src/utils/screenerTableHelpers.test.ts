import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  directionArrow,
  formatProjectedCellParts,
  getProjectedRangeForPlRow,
} from '../components/screener/screenerTableHelpers.ts';
import type { ProjectedPeriodColumn } from '../types/financial.ts';

const projectedCol: ProjectedPeriodColumn = {
  horizonLabel: 'FY27E',
  periodEndDate: '2027-03-31',
  basisNote: 'Direct FY27E guidance',
  latestDirection: 'raised',
  sales: { low: 1000, mid: 1100, high: 1200 },
  expenses: { low: 700, mid: 750, high: 800 },
  operatingProfit: { low: 300, mid: 350, high: 400 },
  opmPct: { low: 30, mid: 31.8, high: 33.3 },
  netProfit: { low: 200, mid: 200, high: 200 },
  eps: { low: 12.1, mid: 12.5, high: 12.9 },
  salesGrowthRange: { low: 10, mid: 12, high: 14 },
};

describe('screenerTableHelpers', () => {
  it('maps guidance revision directions to arrow symbols and tones', () => {
    assert.equal(directionArrow('raised')?.symbol, '↑');
    assert.equal(directionArrow('lowered')?.symbol, '↓');
    assert.equal(directionArrow('reiterated')?.symbol, '→');
    assert.equal(directionArrow('narrowed')?.symbol, '↔');
    assert.equal(directionArrow('widened')?.symbol, '↔');
    assert.equal(directionArrow('initial'), null);
    assert.equal(directionArrow(null), null);
  });

  it('matches P&L row labels across industrial and financial aliases', () => {
    assert.equal(getProjectedRangeForPlRow({ label: 'Sales' }, projectedCol)?.kind, 'cr');
    assert.equal(getProjectedRangeForPlRow({ label: 'Revenue' }, projectedCol)?.kind, 'cr');
    assert.equal(getProjectedRangeForPlRow({ label: 'Financing Profit' }, projectedCol)?.kind, 'cr');
    assert.equal(getProjectedRangeForPlRow({ label: 'Financing Margin %' }, projectedCol)?.kind, 'pct');
    assert.equal(getProjectedRangeForPlRow({ label: 'EPS in Rs' }, projectedCol)?.kind, 'eps');
    assert.equal(getProjectedRangeForPlRow({ label: 'Other Income' }, projectedCol), null);
  });

  it('formats mid value and suppresses negligible sub-ranges', () => {
    assert.deepEqual(formatProjectedCellParts({ low: null, mid: null, high: null }, 'cr'), {
      primary: '—',
      subRange: null,
    });

    const withSpread = formatProjectedCellParts(projectedCol.sales, 'cr');
    assert.equal(withSpread.primary, '1,100');
    assert.equal(withSpread.subRange, '1,000–1,200');

    const pointEstimate = formatProjectedCellParts(projectedCol.netProfit, 'cr');
    assert.equal(pointEstimate.primary, '200');
    assert.equal(pointEstimate.subRange, null);

    const epsSpread = formatProjectedCellParts(projectedCol.eps, 'eps');
    assert.equal(epsSpread.primary, '12.50');
    assert.equal(epsSpread.subRange, '12.10–12.90');
  });
});
