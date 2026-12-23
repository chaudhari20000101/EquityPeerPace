import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  CompanyPeerData,
  FinancialTable,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  computeGuidanceProjection,
  computeTrailingEvEbitda,
  computeValuationSeriesForPeer,
  computeWeeklyPeSeries,
} from './valuation/valuationMultiples.ts';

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

function makeCorporatePeer(overrides?: {
  companyName?: string;
  marketCapCr?: number | null;
  includeBorrowings?: boolean;
  isBank?: boolean;
}): CompanyPeerData {
  const quarters = ['Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025', 'Jun 2025'];
  const weeklyPrices = [
    { date: '2025-05-16', timestamp: Date.parse('2025-05-16T00:00:00Z'), close: 200 },
    { date: '2025-08-15', timestamp: Date.parse('2025-08-15T00:00:00Z'), close: 240 },
    { date: '2025-09-05', timestamp: Date.parse('2025-09-05T00:00:00Z'), close: 250 },
  ];

  return {
    ticker: 'WIDGET',
    companyName: overrides?.companyName ?? 'Widget Industries Ltd',
    yahooSymbol: 'WIDGET.NS',
    latestPrice: 250,
    dayChangePct: 1.0,
    currency: 'INR',
    weeklyPrices,
    fetchedAt: '2026-04-01T00:00:00.000Z',
    priceHistoryStatus: 'live',
    screener: {
      ticker: 'WIDGET',
      companyName: overrides?.companyName ?? 'Widget Industries Ltd',
      sourceType: 'consolidated',
      screenerUrl: 'https://www.screener.in/company/WIDGET/',
      topRatios: {
        marketCapCr: overrides?.marketCapCr !== undefined ? overrides.marketCapCr : 2500,
        currentPrice: 250,
        high52W: 280,
        low52W: 180,
        stockPE: 25,
        bookValue: 50,
        dividendYieldPct: 1.0,
        rocePct: 20,
        roePct: 18,
        faceValue: 1,
      },
      quarters: {
        columns: quarters,
        rows: [
          makeRow('Sales', [250, 250, 250, 250, 300]),
          ...(overrides?.isBank
            ? [makeRow('Financing Profit', [50, 50, 50, 50, 60])]
            : [makeRow('Operating Profit', [50, 50, 50, 50, 60])]),
          makeRow('OPM %', [20, 20, 20, 20, 20], true),
          makeRow('Net Profit', [25, 25, 25, 25, 30]),
          makeRow('EPS in Rs', [2.5, 2.5, 2.5, 2.5, 3.0]),
        ],
      },
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: [
          makeRow('Sales', [900, 1000]),
          ...(overrides?.isBank
            ? [makeRow('Financing Profit', [180, 200])]
            : [makeRow('Operating Profit', [180, 200])]),
          makeRow('OPM %', [20, 20], true),
          makeRow('Net Profit', [90, 100]),
          makeRow('EPS in Rs', [9, 10]),
        ],
      },
      balanceSheet: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: [
          makeRow('Equity Capital', [10, 10]),
          makeRow('Reserves', [400, 490]),
          ...(overrides?.includeBorrowings === false
            ? []
            : [makeRow('Borrowings', [100, 100])]),
        ],
      },
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

function makeGuidance(
  targets: Partial<ManagementGuidance['targets']>,
  isUserCustomized = false,
): ManagementGuidance {
  return {
    ticker: 'WIDGET',
    companyName: 'Widget Industries',
    horizonLabel: 'FY26E',
    targets: {
      salesGrowthPct: targets.salesGrowthPct ?? null,
      opmPct: targets.opmPct ?? null,
      netProfitGrowthPct: targets.netProfitGrowthPct ?? null,
      epsTarget: targets.epsTarget ?? null,
    },
    entries: [],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Test guidance fixture',
    extractedAt: '2026-04-01T00:00:00.000Z',
    isUserCustomized,
  };
}

describe('valuationMultiples', () => {
  it('computes weekly TTM P/E series from split-adjusted prices and lagged EPS', () => {
    const peer = makeCorporatePeer();
    const series = computeWeeklyPeSeries(peer, 45);
    assert.equal(series.length, 3);
    assert.equal(series[0].date, '2025-05-16');
    assert.equal(series[0].pe, 20);
    assert.equal(series[1].date, '2025-08-15');
    assert.equal(series[1].pe, 22.86);
  });

  it('returns null projection when guidance is missing or has no numeric targets', () => {
    const peer = makeCorporatePeer();
    assert.equal(computeGuidanceProjection(peer, null), null);
    assert.equal(computeGuidanceProjection(peer, makeGuidance({})), null);
  });

  it('projects financials across epsTarget, netProfitGrowthPct, operatingProfit, and sales paths', () => {
    const peer = makeCorporatePeer();

    const byEps = computeGuidanceProjection(peer, makeGuidance({ epsTarget: 20 }, true));
    assert.ok(byEps);
    assert.equal(byEps.projectedEps, 20);
    assert.equal(byEps.projectedNetProfit, 200);
    assert.equal(byEps.basisNote, 'Custom Analyst Guidance');

    const byNpGrowth = computeGuidanceProjection(
      peer,
      makeGuidance({ netProfitGrowthPct: 20 }),
    );
    assert.ok(byNpGrowth);
    assert.equal(byNpGrowth.projectedNetProfit, 120);
    assert.equal(byNpGrowth.projectedEps, 12);
    assert.equal(byNpGrowth.basisNote, 'Extracted Management Guidance');

    const bySalesAndOpm = computeGuidanceProjection(
      peer,
      makeGuidance({ salesGrowthPct: 10, opmPct: 25 }),
    );
    assert.ok(bySalesAndOpm);
    assert.equal(bySalesAndOpm.projectedSales, 1100);
    assert.equal(bySalesAndOpm.projectedOperatingProfit, 275);
    assert.equal(bySalesAndOpm.projectedExpenses, 825);
    assert.ok(bySalesAndOpm.projectedNetProfit !== null && bySalesAndOpm.projectedNetProfit > 100);

    const bySalesOnly = computeGuidanceProjection(peer, makeGuidance({ salesGrowthPct: 20 }));
    assert.ok(bySalesOnly);
    assert.equal(bySalesOnly.projectedSales, 1200);
    assert.equal(bySalesOnly.projectedOpmPct, 20);
  });

  it('computes historical valuation series for P/E, EV/EBITDA, P/B, and Mcap/Sales', () => {
    const peer = makeCorporatePeer();

    const peSeries = computeValuationSeriesForPeer(peer, 'val_q_pe', 45);
    assert.ok(peSeries.length >= 2);
    assert.equal(peSeries[0].value, 20);

    const evSeries = computeValuationSeriesForPeer(peer, 'val_q_ev_ebitda', 45);
    assert.ok(evSeries.length >= 2);
    assert.equal(evSeries[0].value, 10.5);

    const pbSeries = computeValuationSeriesForPeer(peer, 'val_q_pb', 45);
    assert.ok(pbSeries.length >= 1);
    assert.equal(pbSeries[0].value, 4);

    const mcapSalesSeries = computeValuationSeriesForPeer(peer, 'val_q_mcap_sales', 45);
    assert.ok(mcapSalesSeries.length >= 2);
    assert.equal(mcapSalesSeries[0].value, 2);

    assert.deepEqual(computeValuationSeriesForPeer(peer, 'stock_price', 45), []);
  });

  it('computes trailing EV/EBITDA for corporates and excludes banks/NBFCs or missing inputs', () => {
    const corp = makeCorporatePeer();
    assert.equal(computeTrailingEvEbitda(corp), 13);

    const bank = makeCorporatePeer({ companyName: 'HDFC Bank Ltd', isBank: true });
    assert.equal(computeTrailingEvEbitda(bank), null);

    const missingMcap = makeCorporatePeer({ marketCapCr: null });
    assert.equal(computeTrailingEvEbitda(missingMcap), null);
  });
});
