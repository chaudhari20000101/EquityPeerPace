import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  CompanyPeerData,
  FinancialTable,
  GuidancePeriodEntry,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  computePeerForwardValuation,
  computeProjectedColumnsFromGuidance,
} from './guidance/guidanceProjection.ts';
import { resolveProjectedNetProfitAndEps } from './guidance/guidanceProjectionMath.ts';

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
      quarters: emptyTable(),
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025', 'TTM'],
        rows: [
          makeRow('Sales', [1000, 1200, 1250]),
          makeRow('Operating Profit', [200, 250, 260]),
          makeRow('OPM %', [20, 20.8, 20.8], true),
          makeRow('Net Profit', [120, 150, 160]),
          makeRow('EPS in Rs', [12, 15, 16]),
        ],
      },
      balanceSheet: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: [makeRow('Borrowings', [500, 400])],
      },
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

function makeEntry(overrides: Partial<GuidancePeriodEntry>): GuidancePeriodEntry {
  const currentRange = overrides.currentRange ?? { low: 10, mid: 12, high: 14 };
  return {
    id: overrides.id ?? 'e1',
    metric: overrides.metric ?? 'sales',
    frequency: overrides.frequency ?? 'yearly',
    periodLabel: overrides.periodLabel ?? 'FY27',
    periodEndDate: overrides.periodEndDate ?? '2027-03-31',
    isHistorical: overrides.isHistorical ?? false,
    derivedFromDriverIds: overrides.derivedFromDriverIds ?? [],
    valueType: overrides.valueType ?? 'growth_pct',
    currentRange,
    revisions: overrides.revisions ?? [
      {
        id: 'r1',
        asOfQuarter: 'Mar 2026',
        reportedDate: '2026-05-10',
        sourceType: 'concall',
        sourceTitle: 'Q4 FY26 Concall',
        quote: 'Forward outlook',
        low: currentRange.low,
        mid: currentRange.mid,
        high: currentRange.high,
        direction: 'initial',
      },
    ],
  };
}

function makeGuidance(entries: GuidancePeriodEntry[]): ManagementGuidance {
  return {
    ticker: 'ACME',
    companyName: 'Acme Corp Ltd',
    horizonLabel: 'FY27',
    targets: {
      salesGrowthPct: null,
      opmPct: null,
      netProfitGrowthPct: null,
      epsTarget: null,
    },
    entries,
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Test fixture',
    extractedAt: '2026-05-10T00:00:00.000Z',
    isUserCustomized: true,
  };
}

describe('guidanceProjection', () => {
  it('returns empty columns when guidance is null or has no forward yearly entries', () => {
    const peer = makePeer();
    assert.deepEqual(computeProjectedColumnsFromGuidance(peer, null), []);
    const historicalOnly = makeGuidance([
      makeEntry({ id: 'h1', isHistorical: true, periodLabel: 'FY25', periodEndDate: '2025-03-31' }),
    ]);
    assert.deepEqual(computeProjectedColumnsFromGuidance(peer, historicalOnly), []);
  });

  it('cascades growth-% sales, OPM, operating profit, net profit, and EPS projections', () => {
    const peer = makePeer();
    const guidance = makeGuidance([
      makeEntry({
        id: 's1',
        metric: 'sales',
        valueType: 'growth_pct',
        currentRange: { low: 10, mid: 20, high: 30 },
      }),
      makeEntry({
        id: 'm1',
        metric: 'opm',
        valueType: 'margin_pct',
        currentRange: { low: 20, mid: 22, high: 24 },
      }),
    ]);

    const cols = computeProjectedColumnsFromGuidance(peer, guidance);
    assert.equal(cols.length, 1);
    const col = cols[0];
    assert.equal(col.horizonLabel, 'FY27');
    assert.equal(col.basisNote, 'Custom Analyst Guidance');
    // Baseline TTM sales = 1250
    assert.deepEqual(col.sales, { low: 1375, mid: 1500, high: 1625 });
    assert.deepEqual(col.opmPct, { low: 20, mid: 22, high: 24 });
    // Operating profit = sales * opmPct / 100
    assert.deepEqual(col.operatingProfit, { low: 275, mid: 330, high: 390 });
    assert.deepEqual(col.expenses, { low: 1100, mid: 1170, high: 1235 });
    // Net profit scales proportionally by opProfit / prevOp (baseline TTM op=260, np=160)
    assert.equal(col.netProfit.mid, Math.round(160 * (330 / 260)));
    assert.ok(col.eps.mid !== null && col.eps.mid > 16);
  });

  it('prefers explicit EBITDA guidance over OPM-derived operating profit and computes implied OPM', () => {
    const peer = makePeer();
    const guidance = makeGuidance([
      makeEntry({
        id: 's1',
        metric: 'sales',
        valueType: 'absolute_cr',
        currentRange: { low: 1500, mid: 1600, high: 1700 },
      }),
      makeEntry({
        id: 'eb1',
        metric: 'ebitda',
        valueType: 'absolute_cr',
        currentRange: { low: 300, mid: 400, high: 425 },
      }),
    ]);

    const [col] = computeProjectedColumnsFromGuidance(peer, guidance);
    assert.deepEqual(col.operatingProfit, { low: 300, mid: 400, high: 425 });
    assert.deepEqual(col.opmPct, { low: 20, mid: 25, high: 25 });
    assert.deepEqual(col.expenses, { low: 1200, mid: 1200, high: 1275 });
  });

  it('caps forward projected columns at 3 fiscal years sorted chronologically', () => {
    const peer = makePeer();
    const guidance = makeGuidance([
      makeEntry({ id: 'y4', periodLabel: 'FY30', periodEndDate: '2030-03-31' }),
      makeEntry({ id: 'y2', periodLabel: 'FY28', periodEndDate: '2028-03-31' }),
      makeEntry({ id: 'y1', periodLabel: 'FY27', periodEndDate: '2027-03-31' }),
      makeEntry({ id: 'y3', periodLabel: 'FY29', periodEndDate: '2029-03-31' }),
    ]);

    const cols = computeProjectedColumnsFromGuidance(peer, guidance);
    assert.deepEqual(
      cols.map((c) => c.horizonLabel),
      ['FY27', 'FY28', 'FY29'],
    );
  });

  it('picks raised/lowered direction over initial when reporting latestDirection', () => {
    const peer = makePeer();
    const guidance = makeGuidance([
      makeEntry({
        id: 's1',
        metric: 'sales',
        currentRange: { low: 15, mid: 18, high: 20 },
        revisions: [
          {
            id: 'r1',
            asOfQuarter: 'Dec 2025',
            reportedDate: '2026-01-20',
            sourceType: 'concall',
            sourceTitle: 'Q3 Concall',
            quote: 'Initial',
            low: 10,
            mid: 12,
            high: 14,
            direction: 'initial',
          },
          {
            id: 'r2',
            asOfQuarter: 'Mar 2026',
            reportedDate: '2026-05-10',
            sourceType: 'concall',
            sourceTitle: 'Q4 Concall',
            quote: 'Raised',
            low: 15,
            mid: 18,
            high: 20,
            direction: 'raised',
          },
        ],
      }),
    ]);

    const [col] = computeProjectedColumnsFromGuidance(peer, guidance);
    assert.equal(col.latestDirection, 'raised');
  });

  it('computes forward P/E and EV/EBITDA summary via computePeerForwardValuation', () => {
    const peer = makePeer();
    const unguided = computePeerForwardValuation(peer, null);
    assert.equal(unguided.horizonLabel, null);
    assert.equal(unguided.forwardPe, null);
    assert.equal(unguided.marketCapCr, 12000);
    assert.equal(unguided.enterpriseValueCr, 12400); // 12000 + 400 borrowings

    const guided = computePeerForwardValuation(
      peer,
      makeGuidance([
        makeEntry({
          id: 'p1',
          metric: 'net_profit',
          valueType: 'absolute_cr',
          currentRange: { low: 200, mid: 240, high: 280 },
        }),
        makeEntry({
          id: 'e1',
          metric: 'ebitda',
          valueType: 'absolute_cr',
          currentRange: { low: 350, mid: 400, high: 450 },
        }),
      ]),
    );
    assert.equal(guided.horizonLabel, 'FY27');
    assert.ok(guided.forwardPe !== null && guided.forwardPe.mid > 0);
    assert.ok(guided.forwardEvEbitda !== null && guided.forwardEvEbitda.mid > 0);
    assert.equal(guided.horizons.length, 1);
  });
});

describe('resolveProjectedNetProfitAndEps', () => {
  it('applies growth-% guidance directly when both PAT and EPS entries exist', () => {
    const peer = makePeer();
    const patEntry = makeEntry({
      id: 'pat',
      metric: 'net_profit',
      valueType: 'growth_pct',
      currentRange: { low: 10, mid: 25, high: 40 },
    });
    const epsEntry = makeEntry({
      id: 'eps',
      metric: 'eps',
      valueType: 'growth_pct',
      currentRange: { low: 10, mid: 20, high: 30 },
    });

    const result = resolveProjectedNetProfitAndEps({
      peer,
      allEntries: [patEntry, epsEntry],
      patEntry,
      epsEntry,
      prevOpRange: { low: 200, mid: 200, high: 200 },
      prevNpRange: { low: 100, mid: 100, high: 100 },
      prevEpsRange: { low: 10, mid: 10, high: 10 },
      operatingProfit: { low: 220, mid: 240, high: 260 },
    });

    assert.deepEqual(result.netProfit, { low: 110, mid: 125, high: 140 });
    assert.deepEqual(result.eps, { low: 11, mid: 12, high: 13 });
  });

  it('returns null ranges when baselines are missing or zero', () => {
    const peer = makePeer();
    const result = resolveProjectedNetProfitAndEps({
      peer,
      allEntries: [],
      patEntry: null,
      epsEntry: null,
      prevOpRange: { low: 0, mid: 0, high: 0 },
      prevNpRange: { low: 0, mid: 0, high: 0 },
      prevEpsRange: { low: null, mid: null, high: null },
      operatingProfit: { low: 100, mid: 100, high: 100 },
    });

    assert.deepEqual(result.netProfit, { low: null, mid: null, high: null });
    assert.deepEqual(result.eps, { low: null, mid: null, high: null });
  });
});
