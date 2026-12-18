import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import {
  computePeerCashConversionSeries,
  computePeerCashConversionSummary,
  generateCashWcCsv,
} from './cashWorkingCapital.ts';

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

function makeIndustrialPeer(): CompanyPeerData {
  const cols = ['Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025'];
  return {
    ticker: 'INDCO',
    yahooSymbol: 'INDCO.NS',
    companyName: 'Industrial Co Ltd',
    latestPrice: 500,
    dayChangePct: 0,
    currency: 'INR',
    weeklyPrices: [],
    priceSource: 'yahoo',
    fetchedAt: new Date().toISOString(),
    screener: {
      ticker: 'INDCO',
      companyName: 'Industrial Co Ltd',
      sourceType: 'consolidated',
      screenerUrl: 'https://www.screener.in/company/INDCO/',
      topRatios: {
        marketCapCr: 5000,
        currentPrice: 500,
        high52W: 550,
        low52W: 380,
        stockPE: 25,
        roePct: 20,
        rocePct: 24,
        bookValue: 100,
        dividendYieldPct: 1,
        faceValue: 1,
      },
      quarters: emptyTable(),
      profitLoss: {
        columns: [...cols, 'TTM'],
        rows: [
          row('Sales +', [1000, 1200, 1500, 1800, 1850]),
          row('Operating Profit', [200, 240, 300, 400, 410]),
          row('Net Profit +', [120, 150, 200, 250, 260]),
        ],
      },
      balanceSheet: {
        columns: cols,
        rows: [
          row('Fixed Assets +', [400, 450, 520, 600]),
          row('CWIP', [20, 30, 40, 60]),
        ],
      },
      cashFlow: {
        columns: cols,
        rows: [
          row('Cash from Operating Activity +', [110, 140, 210, 300]),
        ],
      },
      ratios: {
        columns: cols,
        rows: [
          row('Debtor Days', [40, 38, 35, 32]),
          row('Inventory Days', [60, 55, 50, 48]),
          row('Days Payable', [30, 30, 32, 35]),
          row('Cash Conversion Cycle', [70, 63, 53, 45]),
          row('Working Capital Days', [45, 40, 36, 30]),
        ],
      },
      shareholdingQuarterly: emptyTable(),
    },
  };
}

test('computePeerCashConversionSeries derives Capex, FCF, conversion % and WC cycles', () => {
  const peer = makeIndustrialPeer();
  const series = computePeerCashConversionSeries(peer);
  assert.equal(series.length, 4);

  const fy25 = series[3];
  assert.equal(fy25.periodLabel, 'Mar 2025');
  assert.equal(fy25.cfoCr, 300);
  // Delta Fixed Assets (600-520=80) + Delta CWIP (60-40=20) = 100
  assert.equal(fy25.capexCr, 100);
  assert.equal(fy25.fcfCr, 200);
  assert.equal(fy25.cfoToEbitdaPct, 75);
  assert.equal(fy25.cfoToPatPct, 120);
  assert.equal(fy25.fcfToPatPct, 80);
  assert.equal(fy25.cashConversionCycle, 45);
  assert.equal(fy25.workingCapitalDays, 30);
});

test('computePeerCashConversionSummary computes 3Y avg CFO/PAT, YoY CCC delta, and CSV', () => {
  const peer = makeIndustrialPeer();
  const summary = computePeerCashConversionSummary(peer, 0);
  assert.equal(summary.isBank, false);
  assert.equal(summary.cfoCr, 300);
  assert.equal(summary.fcfCr, 200);
  assert.equal(summary.cccDeltaYoy, -8); // 45 - 53
  assert.equal(summary.wcDeltaYoy, -6); // 30 - 36
  // FY23: 140/150=93.3%, FY24: 210/200=105%, FY25: 300/250=120% -> avg ~106.1%
  assert.ok(summary.avg3yCfoToPatPct !== null && Math.abs(summary.avg3yCfoToPatPct - 106.1) < 0.2);

  const csv = generateCashWcCsv([summary]);
  assert.match(csv, /INDCO/);
  assert.match(csv, /300\.0/);
  assert.match(csv, /-8\.0/);
});
