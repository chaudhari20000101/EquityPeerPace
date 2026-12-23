import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  CompanyPeerData,
  FinancialTable,
  GuidancePeriodEntry,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  buildCrossPeerGuidanceScorecard,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
} from './guidance/guidanceAnalytics.ts';

function makeRow(label: string, values: (number | null)[], isPercent = false) {
  return {
    label,
    values,
    rawValues: values.map((v) => (v == null ? '' : isPercent ? `${v}%` : String(v))),
    isStrong: false,
    isPercent,
  };
}

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makePeer(ticker: string, companyName: string): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName,
    latestPrice: 1200,
    dayChangePct: 0.5,
    currency: 'INR',
    priceHistoryStatus: 'live',
    weeklyPrices: [
      { date: '2025-03-28', timestamp: Date.parse('2025-03-28T00:00:00Z'), close: 1000 },
      { date: '2025-12-26', timestamp: Date.parse('2025-12-26T00:00:00Z'), close: 1200 },
    ],
    fetchedAt: '2026-01-15T00:00:00.000Z',
    screener: {
      ticker,
      companyName,
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      sourceType: 'consolidated',
      topRatios: {
        marketCapCr: 12000,
        currentPrice: 1200,
        high52W: 1350,
        low52W: 900,
        stockPE: 40,
        bookValue: 200,
        dividendYieldPct: 0.5,
        rocePct: 22,
        roePct: 18,
        faceValue: 1,
      },
      quarters: {
        columns: ['Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025', 'Dec 2025'],
        rows: [
          makeRow('Sales', [100, 105, 110, 115, 120, 130, 135]),
          makeRow('Operating Profit', [20, 21, 22, 23, 24, 26, 28]),
          makeRow('OPM %', [20, 20, 20, 20, 20, 20, 20.7], true),
          makeRow('Net Profit', [10, 11, 12, 13, 14, 15, 17]),
          makeRow('EPS in Rs', [1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.7]),
          makeRow('Gross NPA %', [2.5, 2.4, 2.3, 2.2, 2.1, 2.0, 1.8], true),
        ],
      },
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: [
          makeRow('Sales', [400, 430]),
          makeRow('Operating Profit', [80, 86]),
          makeRow('OPM %', [20, 20], true),
          makeRow('Net Profit', [40, 46]),
          makeRow('EPS in Rs', [4.0, 4.6]),
        ],
      },
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

function makeEntry(overrides: Partial<GuidancePeriodEntry>): GuidancePeriodEntry {
  return {
    id: overrides.id ?? 'e1',
    metric: overrides.metric ?? 'sales',
    frequency: overrides.frequency ?? 'quarterly',
    periodLabel: overrides.periodLabel ?? 'Sep 2025',
    periodEndDate: overrides.periodEndDate ?? '2025-09-30',
    valueType: overrides.valueType ?? 'absolute_cr',
    currentRange: overrides.currentRange ?? { low: 120, mid: 125, high: 128 },
    isHistorical: overrides.isHistorical ?? true,
    derivedFromDriverIds: overrides.derivedFromDriverIds ?? [],
    revisions: overrides.revisions ?? [
      {
        id: 'r1',
        asOfQuarter: 'Jun 2025',
        reportedDate: '2025-07-20',
        sourceType: 'concall',
        sourceTitle: 'Q1 FY26 Call',
        quote: 'Expect steady execution',
        low: 120,
        mid: 125,
        high: 128,
        direction: 'initial',
      },
    ],
  };
}

function makeGuidance(ticker: string, entries: GuidancePeriodEntry[]): ManagementGuidance {
  return {
    ticker,
    companyName: `${ticker} Ltd`,
    horizonLabel: 'FY26E',
    targets: {
      salesGrowthPct: 18,
      opmPct: 21,
      netProfitGrowthPct: 20,
      epsTarget: null,
    },
    entries,
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Test fixture',
    extractedAt: '2026-01-15T00:00:00.000Z',
  };
}

describe('guidanceAnalytics', () => {
  it('computes reliability heatmap, quarter statuses, and tier classification', () => {
    const peer = makePeer('ALPHA', 'Alpha Retail');
    const guidance = makeGuidance('ALPHA', [
      makeEntry({
        id: 'sales-sep',
        metric: 'sales',
        periodLabel: 'Sep 2025',
        periodEndDate: '2025-09-30',
        currentRange: { low: 118, mid: 122, high: 126 }, // actual 130 -> beat
      }),
      makeEntry({
        id: 'opm-sep',
        metric: 'opm',
        valueType: 'margin_pct',
        periodLabel: 'Sep 2025',
        periodEndDate: '2025-09-30',
        currentRange: { low: 19, mid: 20, high: 21 }, // actual 20 -> in_range
      }),
      makeEntry({
        id: 'pat-dec',
        metric: 'net_profit',
        periodLabel: 'Dec 2025',
        periodEndDate: '2025-12-31',
        currentRange: { low: 20, mid: 22, high: 24 }, // actual 17 -> missed
      }),
      makeEntry({
        id: 'gnpa-dec',
        metric: 'gross_npa',
        valueType: 'margin_pct',
        periodLabel: 'Dec 2025',
        periodEndDate: '2025-12-31',
        currentRange: { low: 2.0, mid: 2.1, high: 2.2 }, // actual 1.8 -> beat (lower is better)
      }),
    ]);

    const hm = computeGuidanceReliabilityHeatmap(peer, guidance);
    assert.equal(hm.quarters.length, 4);
    assert.equal(hm.evaluatedCount, 4);
    assert.equal(hm.beatCount, 2);
    assert.equal(hm.inRangeCount, 1);
    assert.equal(hm.missedCount, 1);
    assert.equal(hm.withinOrBeatPct, 75);
    assert.equal(hm.strictInRangePct, 25);
    assert.equal(hm.reliabilityTier, 'High');
    assert.ok(hm.rows.some((r) => r.metric === 'gross_npa'));
    assert.equal(hm.quarters[3].status, 'mixed');
  });

  it('computes guidance drift series and respects lower-is-better bias direction', () => {
    const peer = makePeer('BETA', 'Beta Bank');
    const guidance = makeGuidance('BETA', [
      makeEntry({
        id: 'sales-dec',
        metric: 'sales',
        periodLabel: 'Dec 2025',
        periodEndDate: '2025-12-31',
        currentRange: { low: 120, mid: 125, high: 130 }, // actual 135 -> +8.0% drift -> Conservative
      }),
      makeEntry({
        id: 'gnpa-dec',
        metric: 'gross_npa',
        valueType: 'margin_pct',
        periodLabel: 'Dec 2025',
        periodEndDate: '2025-12-31',
        currentRange: { low: 1.9, mid: 2.0, high: 2.1 }, // actual 1.8 -> -10.0% drift -> Conservative (lower is better)
      }),
    ]);

    const drift = computeGuidanceDriftSeries(peer, guidance);
    assert.equal(drift.totalEvaluatedPoints, 2);
    assert.equal(drift.summaries.sales.avgDriftPct, 8);
    assert.equal(drift.summaries.sales.bias, 'Conservative');
    assert.equal(drift.summaries.gross_npa.avgDriftPct, -10);
    assert.equal(drift.summaries.gross_npa.bias, 'Conservative');
    assert.equal(drift.overallAvgDriftPct, -1);
  });

  it('builds cross-peer scorecard rows with metric verdicts and primary quarter entry IDs', () => {
    const alpha = makePeer('ALPHA', 'Alpha Corp');
    const beta = makePeer('BETA', 'Beta Corp');
    const rows = buildCrossPeerGuidanceScorecard(
      [alpha, beta],
      {
        ALPHA: makeGuidance('ALPHA', [
          makeEntry({
            id: 'a-sales-sep',
            metric: 'sales',
            periodLabel: 'Sep 2025',
            periodEndDate: '2025-09-30',
            currentRange: { low: 125, mid: 128, high: 132 }, // actual 130 -> in_range
          }),
        ]),
      },
    );

    assert.equal(rows.length, 2);
    assert.equal(rows[0].ticker, 'ALPHA');
    assert.equal(rows[0].evaluatedCount, 1);
    assert.equal(rows[0].hitRatePct, 100);
    assert.equal(rows[0].metricVerdicts.sales?.latestVerdict, 'in_range');
    assert.equal(rows[0].quarterVerdicts[2].primaryEntryId, 'a-sales-sep');
    assert.equal(rows[1].ticker, 'BETA');
    assert.equal(rows[1].evaluatedCount, 0);
    assert.equal(rows[1].reliabilityTier, 'Unrated');
  });
});
