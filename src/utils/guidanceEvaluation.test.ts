import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  CompanyPeerData,
  FinancialTable,
  GuidancePeriodEntry,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  computeGuidanceCredibility,
  evaluateEntryPromiseVsDelivery,
  getLatestHistoricalPriceDateMs,
  getScreenerTableForGuidanceMetric,
  lookupActualValueForPeriod,
  resolveEntryToAbsoluteRange,
  resolveGuidancePeriodDate,
  toScreenerMonthYear,
} from './guidance/guidanceEvaluation.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makeRow(label: string, values: Array<number | null>, isPercent = false) {
  return {
    label,
    values,
    rawValues: values.map((v) => (v == null ? '' : isPercent ? `${v}%` : String(v))),
    isStrong: false,
    isPercent,
  };
}

function makePeer(): CompanyPeerData {
  return {
    ticker: 'ACME',
    companyName: 'Acme Corp Ltd',
    yahooSymbol: 'ACME.NS',
    latestPrice: 1200,
    dayChangePct: 0.5,
    currency: 'INR',
    weeklyPrices: [
      { date: '2025-03-28', timestamp: Date.parse('2025-03-28T00:00:00Z'), close: 1000 },
      { date: '2026-03-27', timestamp: Date.parse('2026-03-27T00:00:00Z'), close: 1200 },
    ],
    fetchedAt: '2026-04-01T00:00:00.000Z',
    priceHistoryStatus: 'live',
    screener: {
      ticker: 'ACME',
      companyName: 'Acme Corp Ltd',
      sourceType: 'consolidated',
      screenerUrl: 'https://www.screener.in/company/ACME/',
      topRatios: {
        marketCapCr: 12000,
        currentPrice: 1200,
        high52W: 1350,
        low52W: 900,
        stockPE: 24,
        bookValue: 250,
        dividendYieldPct: 1,
        rocePct: 22,
        roePct: 18,
        faceValue: 1,
      },
      quarters: {
        columns: ['Sep 2024', 'Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025'],
        rows: [
          makeRow('Sales', [200, 210, 220, 230, 250]),
          makeRow('OPM %', [20, 20, 21, 21, 22], true),
          makeRow('Gross NPA %', [2.5, 2.3, 2.1, 1.9, 1.6], true),
          makeRow('EPS in Rs', [5, 5.5, 6, 6.2, 6.8]),
        ],
      },
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025', 'TTM'],
        rows: [
          makeRow('Sales', [1000, 1200, 1250]),
          makeRow('Operating Profit', [200, 252, 265]),
          makeRow('OPM %', [20, 21, 21.2], true),
          makeRow('Net Profit', [120, 150, 160]),
          makeRow('EPS in Rs', [12, 15, 16]),
        ],
      },
      balanceSheet: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: [
          makeRow('Borrowings', [500, 420]),
          makeRow('CWIP', [80, 110]),
        ],
      },
      cashFlow: emptyTable(),
      ratios: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: [makeRow('Inventory Days', [60, 52])],
      },
      shareholdingQuarterly: emptyTable(),
    },
  };
}

function makeEntry(overrides: Partial<GuidancePeriodEntry> = {}): GuidancePeriodEntry {
  return {
    id: overrides.id ?? 'e1',
    metric: overrides.metric ?? 'sales',
    frequency: overrides.frequency ?? 'yearly',
    periodLabel: overrides.periodLabel ?? 'FY25',
    periodEndDate: overrides.periodEndDate ?? '2025-03-31',
    isHistorical: overrides.isHistorical ?? true,
    derivedFromDriverIds: overrides.derivedFromDriverIds ?? [],
    valueType: overrides.valueType ?? 'growth_pct',
    currentRange: overrides.currentRange ?? { low: 10, mid: 12, high: 14 },
    revisions: overrides.revisions ?? [
      {
        id: 'r1',
        asOfQuarter: 'Jun 2024',
        reportedDate: '2024-07-20',
        sourceType: 'concall',
        sourceTitle: 'Q1 FY25 Concall',
        quote: 'Expect 10-14% revenue growth',
        low: 10,
        mid: 12,
        high: 14,
        direction: 'initial',
      },
    ],
  };
}

function makeGuidance(entries: GuidancePeriodEntry[]): ManagementGuidance {
  return {
    ticker: 'ACME',
    companyName: 'Acme Corp',
    horizonLabel: 'FY26E',
    targets: {
      salesGrowthPct: 15,
      opmPct: null,
      netProfitGrowthPct: null,
      epsTarget: null,
    },
    entries,
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Test guidance fixture',
    extractedAt: '2026-04-01T00:00:00.000Z',
    isUserCustomized: false,
  };
}

describe('guidanceEvaluation', () => {
  it('resolves Indian fiscal labels, ISO dates, and Screener month-year labels', () => {
    assert.equal(resolveGuidancePeriodDate('2026-09-30', 'quarterly'), '2026-09-30');
    assert.equal(resolveGuidancePeriodDate('Q1 FY26', 'quarterly'), '2025-06-30');
    assert.equal(resolveGuidancePeriodDate('Q2 FY26', 'quarterly'), '2025-09-30');
    assert.equal(resolveGuidancePeriodDate('Q3 FY26', 'quarterly'), '2025-12-31');
    assert.equal(resolveGuidancePeriodDate('Q4 FY26', 'quarterly'), '2026-03-31');
    assert.equal(resolveGuidancePeriodDate('H1 FY26', 'quarterly'), '2025-09-30');
    assert.equal(resolveGuidancePeriodDate('FY27E', 'yearly'), '2027-03-31');
    assert.equal(resolveGuidancePeriodDate('Sep 2025', 'quarterly'), '2025-09-30');
    assert.equal(toScreenerMonthYear('2025-09-30'), 'Sep 2025');
    assert.equal(toScreenerMonthYear('invalid'), 'invalid');
  });

  it('routes metrics to the right Screener table and looks up actuals within tolerance', () => {
    const peer = makePeer();
    assert.equal(
      getScreenerTableForGuidanceMetric(peer, 'gross_npa', 'yearly'),
      peer.screener.quarters,
    );
    assert.equal(
      getScreenerTableForGuidanceMetric(peer, 'borrowings', 'quarterly'),
      peer.screener.balanceSheet,
    );
    assert.equal(
      getScreenerTableForGuidanceMetric(peer, 'inventory_days', 'yearly'),
      peer.screener.ratios,
    );
    assert.equal(lookupActualValueForPeriod(peer, 'sales', 'yearly', '2025-03-31'), 1200);
    assert.equal(lookupActualValueForPeriod(peer, 'gross_npa', 'quarterly', '2025-09-30'), 1.6);
    assert.equal(lookupActualValueForPeriod(peer, 'sales', 'yearly', '2029-03-31'), null);
    assert.equal(getLatestHistoricalPriceDateMs(peer), Date.parse('2026-03-27T00:00:00Z'));
  });

  it('resolves absolute, growth_pct via prior actual, and TTM fallback', () => {
    const peer = makePeer();
    const absEntry = makeEntry({
      metric: 'opm',
      valueType: 'margin_pct',
      currentRange: { low: 20, mid: 21, high: 22 },
    });
    assert.deepEqual(resolveEntryToAbsoluteRange(peer, absEntry), {
      low: 20,
      mid: 21,
      high: 22,
    });

    const growthEntry = makeEntry({
      periodEndDate: '2025-03-31',
      currentRange: { low: 10, mid: 12, high: 14 },
    });
    const resolvedGrowth = resolveEntryToAbsoluteRange(peer, growthEntry);
    assert.ok(resolvedGrowth);
    assert.equal(Math.round(resolvedGrowth.low), 1100);
    assert.equal(Math.round(resolvedGrowth.mid), 1120);
    assert.equal(Math.round(resolvedGrowth.high), 1140);

    const fy27Fallback = makeEntry({
      id: 'e27',
      periodLabel: 'FY27E',
      periodEndDate: '2027-03-31',
      isHistorical: false,
      currentRange: { low: 10, mid: 10, high: 10 },
    });
    const resolvedFallback = resolveEntryToAbsoluteRange(peer, fy27Fallback);
    assert.ok(resolvedFallback);
    assert.ok(resolvedFallback.mid > 1250);
  });

  it('evaluates beat, in_range, missed, pending, and lower-is-better metrics', () => {
    const peer = makePeer();

    const beatRes = evaluateEntryPromiseVsDelivery(peer, makeEntry());
    assert.equal(beatRes.verdict, 'beat');
    assert.equal(beatRes.actual, 1200);
    assert.ok(beatRes.variancePct !== null && beatRes.variancePct > 0);

    const inRangeRes = evaluateEntryPromiseVsDelivery(
      peer,
      makeEntry({
        id: 'e2',
        metric: 'opm',
        valueType: 'margin_pct',
        currentRange: { low: 20, mid: 21, high: 22 },
      }),
    );
    assert.equal(inRangeRes.verdict, 'in_range');

    const missedRes = evaluateEntryPromiseVsDelivery(
      peer,
      makeEntry({
        id: 'e3',
        valueType: 'absolute_cr',
        currentRange: { low: 1300, mid: 1350, high: 1400 },
      }),
    );
    assert.equal(missedRes.verdict, 'missed');

    const pendingRes = evaluateEntryPromiseVsDelivery(
      peer,
      makeEntry({
        id: 'e4',
        periodLabel: 'FY28E',
        periodEndDate: '2028-03-31',
        isHistorical: false,
      }),
    );
    assert.equal(pendingRes.verdict, 'pending');

    const npaBeat = evaluateEntryPromiseVsDelivery(
      peer,
      makeEntry({
        id: 'e5',
        metric: 'gross_npa',
        frequency: 'quarterly',
        periodLabel: 'Sep 2025',
        periodEndDate: '2025-09-30',
        valueType: 'margin_pct',
        currentRange: { low: 2.0, mid: 2.2, high: 2.4 },
      }),
    );
    assert.equal(npaBeat.verdict, 'beat');

    const debtMiss = evaluateEntryPromiseVsDelivery(
      peer,
      makeEntry({
        id: 'e6',
        metric: 'borrowings',
        frequency: 'yearly',
        periodLabel: 'Mar 2025',
        periodEndDate: '2025-03-31',
        valueType: 'absolute_cr',
        currentRange: { low: 300, mid: 325, high: 350 },
      }),
    );
    assert.equal(debtMiss.verdict, 'missed');
  });

  it('computes credibility scores, management styles, and net revision trends', () => {
    const peer = makePeer();

    const unrated = computeGuidanceCredibility(peer, null);
    assert.equal(unrated.managementStyle, 'Unrated');
    assert.equal(unrated.hitRatePct, null);
    assert.equal(unrated.netRevisionTrend, 'none');

    const conservative = computeGuidanceCredibility(
      peer,
      makeGuidance([
        makeEntry({ id: 'b1' }),
        makeEntry({
          id: 'b2',
          metric: 'opm',
          valueType: 'margin_pct',
          currentRange: { low: 20, mid: 21, high: 22 },
        }),
        makeEntry({
          id: 'fwd1',
          periodLabel: 'FY27E',
          periodEndDate: '2027-03-31',
          isHistorical: false,
          currentRange: { low: 15, mid: 17, high: 19 },
          revisions: [
            {
              id: 'r1',
              asOfQuarter: 'Jun 2025',
              reportedDate: '2025-07-20',
              sourceType: 'concall',
              sourceTitle: 'Q1 FY26',
              quote: '12-14%',
              low: 12,
              mid: 13,
              high: 14,
              direction: 'initial',
            },
            {
              id: 'r2',
              asOfQuarter: 'Sep 2025',
              reportedDate: '2025-10-20',
              sourceType: 'concall',
              sourceTitle: 'Q2 FY26',
              quote: '15-19%',
              low: 15,
              mid: 17,
              high: 19,
              direction: 'initial',
            },
          ],
        }),
      ]),
    );
    assert.equal(conservative.beatCount, 1);
    assert.equal(conservative.inRangeCount, 1);
    assert.equal(conservative.missedCount, 0);
    assert.equal(conservative.hitRatePct, 100);
    assert.equal(conservative.managementStyle, 'Conservative');
    assert.equal(conservative.netRevisionTrend, 'raised');
    assert.equal(conservative.latestSalesDirection, 'raised');

    const aggressive = computeGuidanceCredibility(
      peer,
      makeGuidance([
        makeEntry({
          id: 'm1',
          valueType: 'absolute_cr',
          currentRange: { low: 1500, mid: 1600, high: 1700 },
        }),
      ]),
    );
    assert.equal(aggressive.managementStyle, 'Aggressive');
    assert.equal(aggressive.hitRatePct, 0);
  });
});
