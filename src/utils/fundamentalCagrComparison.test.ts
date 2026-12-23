import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CompanyPeerData } from '../types/financial.ts';
import {
  computeFundamentalCagrComparison,
  generateFundamentalCagrCsv,
  getFundamentalCagrMetricLabel,
  sortFundamentalCagrEntries,
} from './fundamentalCagrComparison.ts';

function makePeer(
  ticker: string,
  companyName: string,
  columns: string[],
  rows: { label: string; values: (number | null)[] }[],
): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName,
    latestPrice: 1000,
    dayChangePct: 0,
    currency: 'INR',
    weeklyPrices: [],
    screener: {
      ticker,
      companyName,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 10000,
        currentPrice: 1000,
        high52W: 1200,
        low52W: 800,
        stockPE: 20,
        bookValue: 200,
        dividendYieldPct: 1,
        rocePct: 18,
        roePct: 16,
        faceValue: 1,
      },
      quarters: { columns: [], rows: [] },
      profitLoss: {
        columns,
        rows: rows.map((r) => ({
          label: r.label,
          values: r.values,
          rawValues: r.values.map((v) => (v === null ? '' : String(v))),
          isStrong: false,
          isPercent: false,
        })),
      },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
    fetchedAt: '2026-04-01T00:00:00.000Z',
  };
}

describe('fundamentalCagrComparison', () => {
  const cols = ['Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'TTM'];
  const alpha = makePeer('ALPHA', 'Alpha Ltd', cols, [
    { label: 'Sales +', values: [100, 120, 140, 160, 190, 220, 240] },
    { label: 'Net Profit +', values: [10, 12, 15, 20, 26, 33, 36] },
  ]);
  const bank = makePeer('HDFCB', 'HDFC Bank', cols, [
    { label: 'Interest Earned +', values: [1000, 1100, 1250, 1500, 1800, 2100, 2200] },
    { label: 'Net Profit +', values: [200, 250, 300, 350, 400, 450, 470] },
  ]);
  const turnaround = makePeer('TURN', 'Turnaround Co', cols, [
    { label: 'Sales +', values: [50, 55, 60, 65, 70, 80, 82] },
    { label: 'Net Profit +', values: [-20, -10, 5, 10, 15, 25, 28] },
  ]);
  const shortHistory = makePeer('IPO', 'Recent IPO', ['Mar 2023', 'Mar 2024', 'Mar 2025'], [
    { label: 'Sales +', values: [100, 120, 144] },
    { label: 'Net Profit +', values: [10, 12, 14.4] },
  ]);

  it('returns metric labels for revenue and pat', () => {
    assert.deepEqual(getFundamentalCagrMetricLabel('revenue'), {
      short: 'Revenue',
      full: 'Revenue (Sales)',
    });
    assert.deepEqual(getFundamentalCagrMetricLabel('pat'), {
      short: 'PAT',
      full: 'Net Profit (PAT)',
    });
  });

  it('computes 3Y/5Y revenue CAGR, supports bank Interest Earned keyword, and skips TTM', () => {
    const result = computeFundamentalCagrComparison([alpha, bank, shortHistory], 'revenue');
    assert.equal(result.hasAnyData, true);
    assert.equal(result.valid3yCount, 2);
    assert.equal(result.valid5yCount, 2);

    const a = result.entries.find((e) => e.ticker === 'ALPHA')!;
    assert.equal(a.endYear, 2025);
    assert.equal(a.cagr3yPct, Math.round((Math.pow(220 / 140, 1 / 3) - 1) * 1000) / 10);
    assert.equal(a.cagr5yPct, Math.round((Math.pow(220 / 100, 1 / 5) - 1) * 1000) / 10);
    assert.equal(
      a.accelDeltaPct,
      Math.round((a.cagr3yPct! - a.cagr5yPct!) * 10) / 10,
    );

    const b = result.entries.find((e) => e.ticker === 'HDFCB')!;
    assert.equal(b.cagr3yPct, Math.round((Math.pow(2100 / 1250, 1 / 3) - 1) * 1000) / 10);
    assert.equal(b.cagr5yPct, Math.round((Math.pow(2100 / 1000, 1 / 5) - 1) * 1000) / 10);

    const ipo = result.entries.find((e) => e.ticker === 'IPO')!;
    assert.equal(ipo.cagr3yPct, null);
    assert.match(ipo.unavailableReason3y || '', /Needs FY22 base/);
    assert.equal(result.median3yPct, Math.round(((a.cagr3yPct! + b.cagr3yPct!) / 2) * 10) / 10);
  });

  it('flags non-positive base PAT and computes PAT CAGR when bases are positive', () => {
    const result = computeFundamentalCagrComparison([alpha, turnaround], 'pat');
    const t = result.entries.find((e) => e.ticker === 'TURN')!;
    assert.ok(t.cagr3yPct !== null && t.cagr3yPct > 0);
    assert.equal(t.cagr5yPct, null);
    assert.match(t.unavailableReason5y || '', /Non-positive Mar 2020 PAT/);
    assert.equal(t.accelDeltaPct, null);
  });

  it('sorts entries descending with nulls last and escapes CSV formula prefixes', () => {
    const result = computeFundamentalCagrComparison([turnaround, alpha, bank], 'pat');
    const by5y = sortFundamentalCagrEntries(result.entries, 'cagr5y_desc');
    assert.equal(by5y[by5y.length - 1].ticker, 'TURN');
    assert.ok(by5y[0].cagr5yPct! >= by5y[1].cagr5yPct!);

    const byAccel = sortFundamentalCagrEntries(result.entries, 'accel_desc');
    assert.equal(byAccel[byAccel.length - 1].ticker, 'TURN');

    const malicious = makePeer('EVIL', '=CMD|"/C calc"!A0', cols, [
      { label: 'Sales +', values: [10, 12, 14, 16, 18, 20, 22] },
    ]);
    const csv = generateFundamentalCagrCsv(
      computeFundamentalCagrComparison([malicious], 'revenue').entries,
      'revenue',
    );
    assert.ok(csv.startsWith('\uFEFFTicker,Company,Metric,'));
    assert.ok(csv.includes('"\'=CMD|""/C calc""!A0"'));
  });
});
