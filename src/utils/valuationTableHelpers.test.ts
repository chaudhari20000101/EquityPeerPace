import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import {
  buildStepSeriesFromTable,
  findRowByKeywords,
  getLatestBorrowingsCr,
  interpolateSeriesAtTimestamp,
  isBankOrFinancePeer,
  isValuationStepMetric,
  lookupLatestAtOrBefore,
} from './valuation/tableHelpers.ts';

function makeTable(
  columns: string[],
  rows: Array<{ label: string; values: Array<number | null> }>,
): FinancialTable {
  return {
    columns,
    rows: rows.map((r) => ({
      label: r.label,
      values: r.values,
      rawValues: r.values.map((v) => (v == null ? '' : String(v))),
      isStrong: false,
      isPercent: r.label.includes('%'),
    })),
  };
}

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makeMinimalPeer(overrides: Partial<CompanyPeerData['screener']>): CompanyPeerData {
  return {
    ticker: 'TEST',
    companyName: 'Test Ltd',
    yahooSymbol: 'TEST.NS',
    latestPrice: 500,
    dayChangePct: 0,
    currency: 'INR',
    weeklyPrices: [],
    fetchedAt: '2026-04-01T00:00:00.000Z',
    priceHistoryStatus: 'live',
    screener: {
      ticker: 'TEST',
      companyName: 'Test Ltd',
      sourceType: 'consolidated',
      screenerUrl: 'https://www.screener.in/company/TEST/',
      topRatios: {
        marketCapCr: 10000,
        currentPrice: 500,
        high52W: 600,
        low52W: 400,
        stockPE: 20,
        bookValue: 100,
        dividendYieldPct: 1,
        rocePct: 18,
        roePct: 15,
        faceValue: 1,
      },
      quarters: emptyTable(),
      profitLoss: emptyTable(),
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
      ...overrides,
    },
  };
}

describe('valuation tableHelpers', () => {
  it('matches exact row labels before safe prefix fallbacks without false positives', () => {
    const table = makeTable(['Mar 2024'], [
      { label: 'Profit before tax', values: [100] },
      { label: 'Tax %', values: [25] },
      { label: 'Sales +', values: [1000] },
    ]);
    assert.equal(findRowByKeywords(table, ['tax %'])?.values[0], 25);
    assert.equal(findRowByKeywords(table, ['sales'])?.values[0], 1000);
    assert.equal(findRowByKeywords(table, ['tax'])?.label, 'Tax %');
  });

  it('builds rolling TTM step series and supports lookup + linear interpolation', () => {
    const table = makeTable(
      ['Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025'],
      [{ label: 'Sales', values: [100, 120, 140, 160] }],
    );
    const ttm = buildStepSeriesFromTable(table, ['sales'], 0, 4);
    assert.equal(ttm.length, 1);
    assert.equal(ttm[0].value, 520);
    assert.match(ttm[0].periodLabel, /^TTM/);

    const points = [
      { effectiveMs: 1_000_000_000, value: 100, periodLabel: 'Q1' },
      { effectiveMs: 2_000_000_000, value: 200, periodLabel: 'Q2' },
    ];
    assert.equal(lookupLatestAtOrBefore(points, 999_999_999), null);
    assert.equal(lookupLatestAtOrBefore(points, 1_500_000_000), 100);
    assert.equal(interpolateSeriesAtTimestamp(points, 1_500_000_000), 150);
  });

  it('identifies valuation step metrics, bank peers, and latest borrowings', () => {
    assert.equal(isValuationStepMetric('val_q_pe'), true);
    assert.equal(isValuationStepMetric('val_q_ev_ebitda'), true);
    assert.equal(isValuationStepMetric('stock_price'), false);

    const bank = makeMinimalPeer({
      quarters: makeTable(['Mar 2025'], [{ label: 'Financing Profit', values: [500] }]),
      balanceSheet: makeTable(['Mar 2025'], [{ label: 'Deposits', values: [50000] }]),
    });
    assert.equal(isBankOrFinancePeer(bank), true);

    const corporate = makeMinimalPeer({
      profitLoss: makeTable(['Mar 2025'], [{ label: 'Operating Profit', values: [400] }]),
      balanceSheet: makeTable(['Mar 2024', 'Mar 2025'], [{ label: 'Borrowings', values: [120, 95] }]),
    });
    assert.equal(isBankOrFinancePeer(corporate), false);
    assert.equal(getLatestBorrowingsCr(corporate), 95);
  });
});
