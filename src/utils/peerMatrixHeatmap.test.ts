import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CompanyPeerData,
  FinancialTable,
  GuidanceCredibilitySummary,
} from '../types/financial.ts';
import {
  computeMetricPercentiles,
  computePeerMatrixHeatmap,
  formatHeatmapTooltip,
  formatOrdinalPercentile,
  getHeatmapCellStyle,
} from './peerMatrixHeatmap.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makePeer(
  ticker: string,
  opts: {
    marketCapCr: number | null;
    stockPE: number | null;
    rocePct: number | null;
    roePct: number | null;
    sales: number;
    opmPct: number;
    netProfit: number;
  }
): CompanyPeerData {
  const op = Math.round((opts.sales * opts.opmPct) / 100);
  const profitLoss: FinancialTable = {
    columns: ['Mar 2025', 'TTM'],
    rows: [
      {
        label: 'Sales',
        values: [opts.sales * 0.9, opts.sales],
        rawValues: [String(opts.sales * 0.9), String(opts.sales)],
        isStrong: false,
        isPercent: false,
      },
      {
        label: 'Operating Profit',
        values: [op * 0.9, op],
        rawValues: [String(op * 0.9), String(op)],
        isStrong: false,
        isPercent: false,
      },
      {
        label: 'OPM %',
        values: [opts.opmPct, opts.opmPct],
        rawValues: [`${opts.opmPct}%`, `${opts.opmPct}%`],
        isStrong: false,
        isPercent: true,
      },
      {
        label: 'Net Profit',
        values: [opts.netProfit * 0.9, opts.netProfit],
        rawValues: [String(opts.netProfit * 0.9), String(opts.netProfit)],
        isStrong: true,
        isPercent: false,
      },
      {
        label: 'EPS in Rs',
        values: [10, 12],
        rawValues: ['10', '12'],
        isStrong: false,
        isPercent: false,
      },
    ],
  };

  return {
    ticker,
    companyName: `${ticker} Ltd`,
    yahooSymbol: `${ticker}.NS`,
    latestPrice: 1000,
    dayChangePct: 0.5,
    currency: 'INR',
    fetchedAt: '2026-11-29T00:00:00.000Z',
    weeklyPrices: [],
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: opts.marketCapCr,
        currentPrice: 1000,
        high52W: 1200,
        low52W: 800,
        stockPE: opts.stockPE,
        bookValue: 200,
        dividendYieldPct: 0.5,
        rocePct: opts.rocePct,
        roePct: opts.roePct,
        faceValue: 10,
      },
      quarters: emptyTable(),
      profitLoss,
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

test('computeMetricPercentiles handles higher/lower direction, ties, nulls, positiveOnly, and single peer', () => {
  // Higher is better with 4 distinct values
  const higher = computeMetricPercentiles(
    [
      { ticker: 'A', value: 10 },
      { ticker: 'B', value: 20 },
      { ticker: 'C', value: 30 },
      { ticker: 'D', value: 40 },
    ],
    'higher'
  );
  assert.deepEqual(higher, { A: 0, B: 33.3, C: 66.7, D: 100 });

  // Lower is better (P/E) with negative/null values excluded via positiveOnly
  const pe = computeMetricPercentiles(
    [
      { ticker: 'CHEAP', value: 22 },
      { ticker: 'MID', value: 45 },
      { ticker: 'EXPENSIVE', value: 110 },
      { ticker: 'LOSS', value: -15 },
      { ticker: 'MISSING', value: null },
    ],
    'lower',
    true
  );
  assert.deepEqual(pe, {
    CHEAP: 100,
    MID: 50,
    EXPENSIVE: 0,
    LOSS: null,
    MISSING: null,
  });

  // Ties receive identical mid-rank percentile
  const tied = computeMetricPercentiles(
    [
      { ticker: 'A', value: 10 },
      { ticker: 'B', value: 20 },
      { ticker: 'C', value: 20 },
      { ticker: 'D', value: 40 },
    ],
    'higher'
  );
  assert.deepEqual(tied, { A: 0, B: 50, C: 50, D: 100 });

  // All identical values map to neutral 50
  const allEqual = computeMetricPercentiles(
    [
      { ticker: 'A', value: 15 },
      { ticker: 'B', value: 15 },
    ],
    'higher'
  );
  assert.deepEqual(allEqual, { A: 50, B: 50 });

  // Single valid value returns null
  const single = computeMetricPercentiles(
    [
      { ticker: 'A', value: 15 },
      { ticker: 'B', value: null },
    ],
    'higher'
  );
  assert.deepEqual(single, { A: null, B: null });
});

test('computePeerMatrixHeatmap scores all financial and guidance columns accurately across a basket', () => {
  const peers = [
    makePeer('TRENT', {
      marketCapCr: 185000,
      stockPE: 112.4,
      rocePct: 31,
      roePct: 28,
      sales: 16800,
      opmPct: 16,
      netProfit: 1512,
    }),
    makePeer('DMART', {
      marketCapCr: 250000,
      stockPE: 85,
      rocePct: 20,
      roePct: 16,
      sales: 55000,
      opmPct: 8,
      netProfit: 2700,
    }),
    makePeer('VMART', {
      marketCapCr: 7400,
      stockPE: 42,
      rocePct: 9,
      roePct: 6,
      sales: 3220,
      opmPct: 11,
      netProfit: 97,
    }),
  ];

  const credibility: Record<string, GuidanceCredibilitySummary> = {
    TRENT: {
      evaluatedCount: 4,
      beatCount: 3,
      inRangeCount: 1,
      missedCount: 0,
      hitRatePct: 100,
      managementStyle: 'Conservative',
      netRevisionTrend: 'raised',
      latestSalesGrowthRange: { low: 25, mid: 27.5, high: 30 },
      latestSalesDirection: 'raised',
    },
    DMART: {
      evaluatedCount: 4,
      beatCount: 1,
      inRangeCount: 2,
      missedCount: 1,
      hitRatePct: 75,
      managementStyle: 'Accurate',
      netRevisionTrend: 'steady',
      latestSalesGrowthRange: { low: 15, mid: 17.5, high: 20 },
      latestSalesDirection: 'reiterated',
    },
    VMART: {
      evaluatedCount: 4,
      beatCount: 0,
      inRangeCount: 1,
      missedCount: 3,
      hitRatePct: 25,
      managementStyle: 'Aggressive',
      netRevisionTrend: 'lowered',
      latestSalesGrowthRange: { low: 10, mid: 12, high: 14 },
      latestSalesDirection: 'lowered',
    },
  };

  const scores = computePeerMatrixHeatmap(peers, credibility);

  // Market Cap: DMART (250k) > TRENT (185k) > VMART (7.4k)
  assert.equal(scores.DMART.marketCapCr, 100);
  assert.equal(scores.TRENT.marketCapCr, 50);
  assert.equal(scores.VMART.marketCapCr, 0);

  // P/E (inverted — lower is greener): VMART (42) > DMART (85) > TRENT (112.4)
  assert.equal(scores.VMART.stockPE, 100);
  assert.equal(scores.DMART.stockPE, 50);
  assert.equal(scores.TRENT.stockPE, 0);

  // TTM OPM: TRENT (16) > VMART (11) > DMART (8)
  assert.equal(scores.TRENT.ttmOpmPct, 100);
  assert.equal(scores.VMART.ttmOpmPct, 50);
  assert.equal(scores.DMART.ttmOpmPct, 0);

  // ROCE/ROE combined: TRENT (100/100=100), DMART (50/50=50), VMART (0/0=0)
  assert.equal(scores.TRENT.roceRoeCombined, 100);
  assert.equal(scores.DMART.roceRoeCombined, 50);
  assert.equal(scores.VMART.roceRoeCombined, 0);

  // Guided Sales & Credibility: TRENT > DMART > VMART
  assert.equal(scores.TRENT.guidedSalesMid, 100);
  assert.equal(scores.VMART.guidedSalesMid, 0);
  assert.equal(scores.TRENT.credibilityHitRate, 100);
  assert.equal(scores.DMART.credibilityHitRate, 50);
  assert.equal(scores.VMART.credibilityHitRate, 0);
});

test('getHeatmapCellStyle and formatters map percentiles to exact 5 tiers and ordinals', () => {
  assert.equal(getHeatmapCellStyle(null), null);
  assert.equal(getHeatmapCellStyle(0)?.tier, 1);
  assert.equal(getHeatmapCellStyle(19.9)?.tier, 1);
  assert.equal(getHeatmapCellStyle(20)?.tier, 2);
  assert.equal(getHeatmapCellStyle(40)?.tier, 3);
  assert.equal(getHeatmapCellStyle(60)?.tier, 4);
  assert.equal(getHeatmapCellStyle(80)?.tier, 5);
  assert.equal(getHeatmapCellStyle(100)?.tier, 5);

  assert.equal(formatOrdinalPercentile(0), '0th');
  assert.equal(formatOrdinalPercentile(1), '1st');
  assert.equal(formatOrdinalPercentile(2), '2nd');
  assert.equal(formatOrdinalPercentile(3), '3rd');
  assert.equal(formatOrdinalPercentile(11), '11th');
  assert.equal(formatOrdinalPercentile(12), '12th');
  assert.equal(formatOrdinalPercentile(13), '13th');
  assert.equal(formatOrdinalPercentile(21), '21st');
  assert.equal(formatOrdinalPercentile(100), '100th');

  assert.equal(
    formatHeatmapTooltip('P/E', 66.7, 'lower'),
    'P/E: 67th percentile in basket (lower is cheaper)'
  );
  assert.equal(formatHeatmapTooltip('TTM OPM', null), undefined);
});
