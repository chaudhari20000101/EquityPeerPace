import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompanyPeerData, FinancialRow, FinancialTable } from '../types/financial.ts';
import {
  buildPeerShareholdingTrendSeries,
  computeShareholdingComparison,
  extractPeerShareholdingSummary,
  generateShareholdingTrendCsv,
  getShareholdingCategoryLabel,
} from './shareholdingTrend.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makeRow(label: string, values: (number | null)[], isPercent = true): FinancialRow {
  return {
    label,
    values,
    rawValues: values.map((v) => (v === null ? '' : String(v))),
    isStrong: false,
    isPercent,
  };
}

function makePeer(
  ticker: string,
  companyName: string,
  shareholdingQuarterly: FinancialTable,
): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName,
    latestPrice: 100,
    dayChangePct: 0,
    currency: 'INR',
    weeklyPrices: [],
    fetchedAt: '2026-01-01T00:00:00.000Z',
    screener: {
      ticker,
      companyName,
      sourceType: 'consolidated',
      screenerUrl: `https://example.com/${ticker}`,
      topRatios: {
        marketCapCr: 1000,
        currentPrice: 100,
        high52W: 120,
        low52W: 80,
        stockPE: 20,
        bookValue: 50,
        dividendYieldPct: 1,
        rocePct: 15,
        roePct: 12,
        faceValue: 1,
      },
      quarters: emptyTable(),
      profitLoss: emptyTable(),
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly,
    },
  };
}

const sampleShareholdingTable: FinancialTable = {
  columns: ['Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025', 'Dec 2025'],
  rows: [
    makeRow('Promoters +', [50.0, 50.0, 50.5, 51.0, 51.25]),
    makeRow('FIIs +', [20.0, 19.5, 20.5, 21.0, 22.0]),
    makeRow('DIIs +', [15.0, 15.5, 14.5, 14.0, 13.75]),
    makeRow('Public +', [15.0, 15.0, 14.5, 14.0, 13.0]),
    makeRow('No. of Shareholders', [100000, 102000, 105000, 108000, 110450], false),
  ],
};

test('getShareholdingCategoryLabel returns readable labels', () => {
  assert.equal(getShareholdingCategoryLabel('promoters'), 'Promoters %');
  assert.equal(getShareholdingCategoryLabel('fii'), 'FIIs %');
  assert.equal(getShareholdingCategoryLabel('dii'), 'DIIs %');
  assert.equal(getShareholdingCategoryLabel('institutional'), 'FII + DII %');
});

test('extractPeerShareholdingSummary computes latest values, FII+DII total, and 1Q/4Q deltas', () => {
  const peer = makePeer('TCS', 'Tata Consultancy', sampleShareholdingTable);
  const summary = extractPeerShareholdingSummary(peer, 12);

  assert.equal(summary.hasData, true);
  assert.equal(summary.latestPeriodLabel, 'Dec 2025');
  assert.equal(summary.latestPromoters, 51.25);
  assert.equal(summary.latestFii, 22);
  assert.equal(summary.latestDii, 13.75);
  assert.equal(summary.latestInstitutional, 35.75);
  assert.equal(summary.latestPublic, 13);
  assert.equal(summary.latestShareholders, 110450);

  // 1Q deltas (Dec 2025 vs Sep 2025)
  assert.equal(summary.promotersDelta1qPp, 0.25);
  assert.equal(summary.fiiDelta1qPp, 1);
  assert.equal(summary.diiDelta1qPp, -0.25);
  assert.equal(summary.instDelta1qPp, 0.75);

  // 4Q / YoY deltas (Dec 2025 vs Dec 2024)
  assert.equal(summary.promotersDelta4qPp, 1.25);
  assert.equal(summary.fiiDelta4qPp, 2);
  assert.equal(summary.diiDelta4qPp, -1.25);
  assert.equal(summary.instDelta4qPp, 0.75);
});

test('extractPeerShareholdingSummary handles empty or missing shareholding data gracefully', () => {
  const peer = makePeer('EMPTY', 'Empty Corp', emptyTable());
  const summary = extractPeerShareholdingSummary(peer);

  assert.equal(summary.hasData, false);
  assert.equal(summary.quarters.length, 0);
  assert.equal(summary.latestPeriodLabel, null);
  assert.equal(summary.latestPromoters, null);
  assert.equal(summary.latestInstitutional, null);
  assert.equal(summary.promotersDelta1qPp, null);
  assert.equal(summary.promotersDelta4qPp, null);
});

test('computeShareholdingComparison and buildPeerShareholdingTrendSeries align peers chronologically', () => {
  const tcs = makePeer('TCS', 'TCS Ltd', sampleShareholdingTable);
  const infy = makePeer('INFY', 'Infosys Ltd', {
    columns: ['Sep 2025', 'Dec 2025'],
    rows: [
      makeRow('Promoters', [14.8, 14.9]),
      makeRow('FIIs', [33.0, 34.0]),
      makeRow('DIIs', [36.0, 35.5]),
    ],
  });

  const comparison = computeShareholdingComparison([tcs, infy], 12);
  assert.equal(comparison.hasAnyData, true);
  assert.deepEqual(comparison.timelineLabels, [
    'Dec 2024',
    'Mar 2025',
    'Jun 2025',
    'Sep 2025',
    'Dec 2025',
  ]);

  const series = buildPeerShareholdingTrendSeries(comparison.summaries, 'institutional', 12);
  assert.equal(series.length, 5);
  assert.equal(series[0].TCS, 35);
  assert.equal(series[0].INFY, null);
  assert.equal(series[4].TCS, 35.75);
  assert.equal(series[4].INFY, 69.5);
});

test('generateShareholdingTrendCsv guards formula injection while keeping numeric deltas clean', () => {
  const evilPeer = makePeer('EVIL', '=CMD|calc', sampleShareholdingTable);
  const summary = extractPeerShareholdingSummary(evilPeer);
  const csv = generateShareholdingTrendCsv([summary], 'fii');
  const lines = csv.split('\n');

  assert.equal(lines.length, 2);
  assert.ok(lines[0].includes('FII+DII YoY pp'));
  assert.ok(lines[1].includes("'=CMD|calc"));
  assert.ok(lines[1].includes(',-0.25,'));
  assert.ok(lines[1].includes('FIIs %'));
});
