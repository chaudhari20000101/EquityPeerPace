import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import {
  computeRelativeValuationSeries,
  generateRelativeRatioCsv,
} from './relativeValuation.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function row(label: string, values: number[]) {
  return {
    label,
    values,
    rawValues: values.map((v) => String(v)),
    isStrong: false,
    isPercent: false,
  };
}

function makePeer(
  ticker: string,
  opts: {
    prices: Array<{ date: string; close: number }>;
    quarters: string[];
    eps: number[];
    ebitda: number[];
    sales: number[];
    borrowings: number[];
    equityCapital?: number[];
    reserves?: number[];
    marketCapCr?: number;
  },
): CompanyPeerData {
  const latestPrice = opts.prices[opts.prices.length - 1]?.close ?? 100;
  const marketCapCr = opts.marketCapCr ?? latestPrice * 100;
  const annualCols = ['Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025'];
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Ltd`,
    latestPrice,
    dayChangePct: 0,
    currency: 'INR',
    weeklyPrices: opts.prices.map((p) => ({
      date: p.date,
      timestamp: Date.parse(`${p.date}T00:00:00Z`),
      close: p.close,
    })),
    priceSource: 'yahoo',
    fetchedAt: new Date().toISOString(),
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/`,
      topRatios: {
        marketCapCr,
        currentPrice: latestPrice,
        high52W: latestPrice * 1.15,
        low52W: latestPrice * 0.75,
        stockPE: 25,
        roePct: 18,
        rocePct: 22,
        bookValue: 100,
        dividendYieldPct: 1,
        faceValue: 1,
      },
      quarters: {
        columns: opts.quarters,
        rows: [
          row('Sales', opts.sales),
          row('Operating Profit', opts.ebitda),
          row('EPS in Rs', opts.eps),
        ],
      },
      profitLoss: emptyTable(),
      balanceSheet: {
        columns: annualCols,
        rows: [
          row('Equity Capital', opts.equityCapital ?? [100, 100, 100, 100]),
          row('Reserves', opts.reserves ?? [900, 1000, 1100, 1200]),
          row('Borrowings', opts.borrowings),
        ],
      },
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

const QUARTERS = ['Jun 2023', 'Sep 2023', 'Dec 2023', 'Mar 2024', 'Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025'];
const PRICES_A = [
  { date: '2024-05-15', close: 300 },
  { date: '2024-08-15', close: 320 },
  { date: '2024-11-15', close: 350 },
  { date: '2025-02-15', close: 400 },
  { date: '2025-05-15', close: 450 },
];
const PRICES_B = [
  { date: '2024-05-15', close: 200 },
  { date: '2024-08-15', close: 200 },
  { date: '2024-11-15', close: 220 },
  { date: '2025-02-15', close: 240 },
  { date: '2025-05-15', close: 250 },
];

test('computeRelativeValuationSeries computes aligned P/E ratio and stats', () => {
  const peerA = makePeer('ALPHA', {
    prices: PRICES_A,
    quarters: QUARTERS,
    eps: [2, 2, 3, 3, 3, 3, 3, 3], // TTM EPS: 10, 11, 12, 12, 12
    ebitda: [50, 50, 60, 60, 60, 60, 60, 60],
    sales: [200, 200, 220, 220, 240, 240, 260, 260],
    borrowings: [100, 100, 100, 100],
  });
  const peerB = makePeer('BETA', {
    prices: PRICES_B,
    quarters: QUARTERS,
    eps: [2.5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], // TTM EPS: 10
    ebitda: [40, 40, 40, 40, 40, 40, 40, 40],
    sales: [150, 150, 150, 150, 150, 150, 150, 150],
    borrowings: [50, 50, 50, 50],
  });

  const res = computeRelativeValuationSeries(peerA, peerB, 'val_q_pe', 45, 'all');
  assert.equal(res.unavailableReason, null);
  assert.ok(res.points.length >= 4);
  assert.ok(res.stats !== null);
  assert.equal(res.stats.sampleCount, res.points.length);
  assert.ok(res.stats.median > 0);
  assert.ok(res.stats.upper1Sd >= res.stats.lower1Sd);

  // Latest ratio: ALPHA (450 / 12 = 37.5) / BETA (250 / 10 = 25.0) = 1.5
  const latest = res.points[res.points.length - 1];
  assert.equal(latest.multipleA, 37.5);
  assert.equal(latest.multipleB, 25);
  assert.equal(latest.ratio, 1.5);

  const csv = generateRelativeRatioCsv(res);
  assert.match(csv, /ALPHA P\/E/);
  assert.match(csv, /BETA P\/E/);
  assert.match(csv, /1\.500/);
});

test('computeRelativeValuationSeries handles identical tickers and missing EV/EBITDA cleanly', () => {
  const peerA = makePeer('ALPHA', {
    prices: PRICES_A,
    quarters: QUARTERS,
    eps: [2, 2, 2, 2, 2, 2, 2, 2],
    ebitda: [0, 0, 0, 0, 0, 0, 0, 0],
    sales: [100, 100, 100, 100, 100, 100, 100, 100],
    borrowings: [10, 10, 10, 10],
  });
  const same = computeRelativeValuationSeries(peerA, peerA, 'val_q_pe');
  assert.equal(same.points.length, 0);
  assert.ok(same.unavailableReason?.includes('two different stocks'));

  const peerB = makePeer('BETA', {
    prices: PRICES_B,
    quarters: QUARTERS,
    eps: [2, 2, 2, 2, 2, 2, 2, 2],
    ebitda: [40, 40, 40, 40, 40, 40, 40, 40],
    sales: [100, 100, 100, 100, 100, 100, 100, 100],
    borrowings: [20, 20, 20, 20],
  });
  const ev = computeRelativeValuationSeries(peerA, peerB, 'val_q_ev_ebitda', 45, 'all');
  assert.equal(ev.points.length, 0);
  assert.ok(ev.unavailableReason?.includes('ALPHA'));
});
