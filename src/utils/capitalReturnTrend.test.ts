import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import {
  buildCapitalReturnTrendSeries,
  computeCapitalReturnComparison,
  extractPeerCapitalReturnSummary,
  generateCapitalReturnCsv,
} from './capitalReturnTrend.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makePeer(params: {
  ticker: string;
  companyName?: string;
  ratioColumns?: string[];
  roceValues?: Array<number | null>;
  roeValues?: Array<number | null>;
  topRoce?: number | null;
  topRoe?: number | null;
}): CompanyPeerData {
  const columns = params.ratioColumns ?? [];
  const rows = [];
  if (params.roceValues) {
    rows.push({
      label: 'ROCE %',
      values: params.roceValues,
      rawValues: params.roceValues.map((v) => (v == null ? '' : `${v}%`)),
      isStrong: false,
      isPercent: true,
    });
  }
  if (params.roeValues) {
    rows.push({
      label: 'ROE %',
      values: params.roeValues,
      rawValues: params.roeValues.map((v) => (v == null ? '' : `${v}%`)),
      isStrong: false,
      isPercent: true,
    });
  }

  return {
    ticker: params.ticker,
    companyName: params.companyName ?? `${params.ticker} Ltd`,
    yahooSymbol: `${params.ticker}.NS`,
    latestPrice: 1000,
    dayChangePct: 1.2,
    currency: 'INR',
    weeklyPrices: [],
    fetchedAt: '2026-04-01T00:00:00.000Z',
    priceHistoryStatus: 'live',
    screener: {
      ticker: params.ticker,
      companyName: params.companyName ?? `${params.ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${params.ticker}/`,
      topRatios: {
        marketCapCr: 50000,
        currentPrice: 1000,
        high52W: 1200,
        low52W: 800,
        stockPE: 25,
        bookValue: 200,
        dividendYieldPct: 1,
        rocePct: params.topRoce ?? null,
        roePct: params.topRoe ?? null,
        faceValue: 1,
      },
      quarters: emptyTable(),
      profitLoss: emptyTable(),
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: { columns, rows },
      shareholdingQuarterly: emptyTable(),
    },
  };
}

describe('capitalReturnTrend', () => {
  it('extracts annual ROCE/ROE, skips TTM, and computes deltas, averages, and spread', () => {
    const peer = makePeer({
      ticker: 'TCS',
      ratioColumns: ['Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'TTM'],
      roceValues: [48.1, 52.0, 56.5, 60.0, 64.5, 99.0],
      roeValues: [39.0, 42.0, 46.0, 50.0, 52.5, 99.0],
    });

    const summary = extractPeerCapitalReturnSummary(peer);
    assert.equal(summary.hasData, true);
    assert.equal(summary.years.length, 5);
    assert.equal(summary.latestPeriodLabel, 'Mar 2025');
    assert.equal(summary.latestRoce, 64.5);
    assert.equal(summary.latestRoe, 52.5);
    assert.equal(summary.roceDelta1yPp, 4.5);
    assert.equal(summary.roeDelta1yPp, 2.5);
    assert.equal(summary.roceAvg3y, 60.3);
    assert.equal(summary.roeAvg3y, 49.5);
    assert.equal(summary.roceAvg5y, 56.2);
    assert.equal(summary.roeAvg5y, 45.9);
    assert.equal(summary.spreadPp, 12.0);
  });

  it('falls back to topRatios when annual ratios table is empty', () => {
    const peer = makePeer({
      ticker: 'INFY',
      topRoce: 38.44,
      topRoe: 31.22,
    });

    const summary = extractPeerCapitalReturnSummary(peer);
    assert.equal(summary.hasData, true);
    assert.equal(summary.years.length, 0);
    assert.equal(summary.latestPeriodLabel, 'Latest');
    assert.equal(summary.latestRoce, 38.4);
    assert.equal(summary.latestRoe, 31.2);
    assert.equal(summary.roceDelta1yPp, null);
    assert.equal(summary.spreadPp, 7.2);
  });

  it('computes basket medians and builds aligned trend series across peers', () => {
    const p1 = makePeer({
      ticker: 'AAA',
      ratioColumns: ['Mar 2023', 'Mar 2024'],
      roceValues: [10, 20],
      roeValues: [8, 12],
    });
    const p2 = makePeer({
      ticker: 'BBB',
      ratioColumns: ['Mar 2024', 'Mar 2025'],
      roceValues: [30, 40],
      roeValues: [16, 20],
    });

    const comparison = computeCapitalReturnComparison([p1, p2]);
    assert.equal(comparison.hasAnyData, true);
    assert.equal(comparison.medianRoce, 30.0);
    assert.equal(comparison.medianRoe, 16.0);
    assert.equal(comparison.validRoceCount, 2);
    assert.deepEqual(comparison.timelineLabels, ['Mar 2023', 'Mar 2024', 'Mar 2025']);

    const roceSeries = buildCapitalReturnTrendSeries(comparison.summaries, 'roce');
    assert.equal(roceSeries.length, 3);
    assert.equal(roceSeries[0].AAA, 10);
    assert.equal(roceSeries[0].BBB, null);
    assert.equal(roceSeries[1].AAA, 20);
    assert.equal(roceSeries[1].BBB, 30);
    assert.equal(roceSeries[2].AAA, null);
    assert.equal(roceSeries[2].BBB, 40);
  });

  it('generates formula-safe CSV output', () => {
    const peer = makePeer({
      ticker: 'SAFE',
      companyName: '=HYPERLINK("bad")',
      ratioColumns: ['Mar 2024', 'Mar 2025'],
      roceValues: [20, 24],
      roeValues: [15, 18],
    });

    const comparison = computeCapitalReturnComparison([peer]);
    const csv = generateCapitalReturnCsv(comparison.summaries, 'roce');
    const lines = csv.split('\n');
    assert.equal(lines.length, 2);
    assert.match(lines[0], /ROCE - ROE Spread pp/);
    assert.ok(lines[1].includes("'=HYPERLINK(\"\"bad\"\")"));
    assert.ok(lines[1].includes(',ROCE %,24,4,'));
  });

  it('returns empty comparison safely when no return data exists', () => {
    const emptyPeer = makePeer({ ticker: 'EMPTY' });
    const comparison = computeCapitalReturnComparison([emptyPeer]);
    assert.equal(comparison.hasAnyData, false);
    assert.equal(comparison.medianRoce, null);
    assert.equal(comparison.medianRoe, null);
    assert.deepEqual(comparison.timelineLabels, []);
  });
});
