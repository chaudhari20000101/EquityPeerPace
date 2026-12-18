import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, FinancialRow, FinancialTable } from '../types/financial.ts';
import {
  computePriceDistancePct,
  computeScreenerGrowthCell,
  createEmptyThesisNote,
  findComparisonColumnIndex,
  generateScreenerTableCsv,
  generateThesisBasketCsv,
  hasThesisContent,
} from './researchThesis.ts';

test('computePriceDistancePct and hasThesisContent validate thesis tracker helpers', () => {
  assert.equal(computePriceDistancePct(800, 1000), -20);
  assert.equal(computePriceDistancePct(1250, 1000), 25);
  assert.equal(computePriceDistancePct(null, 1000), null);
  assert.equal(computePriceDistancePct(1250, 0), null);

  const empty = createEmptyThesisNote('TCS');
  assert.equal(hasThesisContent(empty), false);

  assert.equal(hasThesisContent({ ...empty, conviction: 'High' }), true);
  assert.equal(hasThesisContent({ ...empty, thesis: 'Strong cash flow compounding' }), true);
});

test('computeScreenerGrowthCell computes quarterly YoY, QoQ, annual TTM YoY, pp deltas, and NM guards', () => {
  const qCols = ['Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025', 'Dec 2025'];
  const salesRow: FinancialRow = {
    label: 'Sales +',
    values: [1000, 1100, 1200, 1250, 1300],
    rawValues: ['1,000', '1,100', '1,200', '1,250', '1,300'],
    isStrong: true,
    isPercent: false,
  };
  const opmRow: FinancialRow = {
    label: 'OPM %',
    values: [20, 21, 22, 21.5, 22.5],
    rawValues: ['20%', '21%', '22%', '21.5%', '22.5%'],
    isStrong: false,
    isPercent: true,
  };
  const zeroBaseRow: FinancialRow = {
    label: 'Other Income',
    values: [0, 50, 60, 70, 80],
    rawValues: ['0', '50', '60', '70', '80'],
    isStrong: false,
    isPercent: false,
  };

  // Quarterly YoY matches Dec 2025 -> Dec 2024
  assert.equal(findComparisonColumnIndex(qCols, 4, 'yoy', true), 0);
  const yoySales = computeScreenerGrowthCell(salesRow, qCols, 4, 'yoy', true);
  assert.equal(yoySales.text, '+30.0%');
  assert.equal(yoySales.numeric, 30);

  // Quarterly QoQ matches Dec 2025 -> Sep 2025
  const qoqSales = computeScreenerGrowthCell(salesRow, qCols, 4, 'qoq', true);
  assert.equal(qoqSales.text, '+4.0%');

  // Percentage row shows pp delta instead of % of %
  const yoyOpm = computeScreenerGrowthCell(opmRow, qCols, 4, 'yoy', true);
  assert.equal(yoyOpm.text, '+2.5 pp');
  assert.equal(yoyOpm.isPointDelta, true);

  // Division by zero gracefully yields NM
  const nmCell = computeScreenerGrowthCell(zeroBaseRow, qCols, 4, 'yoy', true);
  assert.equal(nmCell.text, 'NM');

  // Annual TTM QoQ returns dash while YoY compares against prior FY
  const aCols = ['Mar 2024', 'Mar 2025', 'TTM'];
  assert.equal(findComparisonColumnIndex(aCols, 2, 'qoq', false), null);
  assert.equal(findComparisonColumnIndex(aCols, 2, 'yoy', false), 1);

  const table: FinancialTable = { columns: qCols, rows: [salesRow, opmRow] };
  const csv = generateScreenerTableCsv(table, 'yoy', true);
  assert.match(csv, /Particulars,Dec 2024,Mar 2025,Jun 2025,Sep 2025,Dec 2025/);
  assert.match(csv, /\+30\.0%/);
  assert.match(csv, /\+2\.5 pp/);
});

test('generateThesisBasketCsv exports conviction, price zones, and thesis notes cleanly', () => {
  const peer: CompanyPeerData = {
    ticker: 'ALPHA',
    yahooSymbol: 'ALPHA.NS',
    companyName: 'ALPHA Limited',
    latestPrice: 1000,
    dayChangePct: 0.5,
    currency: 'INR',
    weeklyPrices: [],
    screener: {
      ticker: 'ALPHA',
      companyName: 'ALPHA Limited',
      sourceType: 'consolidated',
      screenerUrl: 'https://www.screener.in/company/ALPHA/',
      topRatios: {
        marketCapCr: 5000,
        currentPrice: 1000,
        high52W: 1100,
        low52W: 800,
        stockPE: 25,
        bookValue: 200,
        dividendYieldPct: 1,
        rocePct: 22,
        roePct: 18,
        faceValue: 1,
      },
      quarters: { columns: [], rows: [] },
      profitLoss: { columns: [], rows: [] },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
    fetchedAt: '2026-06-01T00:00:00Z',
  };

  const csv = generateThesisBasketCsv(
    [peer],
    {
      ALPHA: {
        ticker: 'ALPHA',
        conviction: 'High',
        stance: 'Bullish',
        targetBuyPrice: 900,
        targetExitPrice: 1300,
        thesis: 'Operating leverage kicking in, margins expanding',
        catalysts: 'New plant in Q3',
        risks: 'Raw material spike',
        updatedAt: '2026-12-18T00:00:00Z',
      },
    },
    {},
  );

  assert.match(csv, /Conviction,Stance/);
  assert.match(csv, /ALPHA,ALPHA Limited,High,Bullish,1000,900,-10,1300,30/);
  assert.match(csv, /"Operating leverage kicking in, margins expanding"/);
});
