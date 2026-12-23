import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CompanyPeerData } from '../types/financial.ts';
import {
  computeEpsCagrComparison,
  generateEpsCagrCsv,
  sortEpsCagrEntries,
} from './epsCagrComparison.ts';

function makePeer(
  ticker: string,
  companyName: string,
  columns: string[],
  epsValues: (number | null)[],
): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName,
    latestPrice: 100,
    dayChangePct: 0.5,
    currency: 'INR',
    weeklyPrices: [],
    fetchedAt: '2026-12-01T00:00:00Z',
    screener: {
      ticker,
      companyName,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 10000,
        currentPrice: 100,
        high52W: 120,
        low52W: 80,
        stockPE: 20,
        bookValue: 50,
        dividendYieldPct: 1,
        rocePct: 20,
        roePct: 18,
        faceValue: 1,
      },
      quarters: { columns: [], rows: [] },
      profitLoss: {
        columns,
        rows: [
          {
            label: 'EPS in Rs',
            values: epsValues,
            rawValues: epsValues.map((v) => (v === null ? '' : String(v))),
            isPercent: false,
            isStrong: false,
          },
        ],
      },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
  };
}

describe('epsCagrComparison', () => {
  it('computes exact 3Y and 5Y EPS CAGR ignoring TTM columns', () => {
    const alpha = makePeer(
      'ALPHA',
      'Alpha Retail Ltd',
      ['Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'TTM'],
      [10, 10, 12, 16, 20, 32, 35],
    );
    const result = computeEpsCagrComparison([alpha]);
    assert.equal(result.hasAnyData, true);
    const entry = result.entries[0];
    assert.equal(entry.endYearLabel, 'Mar 2025');
    assert.equal(entry.endEps, 32);
    assert.equal(entry.startYearLabel3y, 'Mar 2022');
    assert.equal(entry.cagr3yPct, Math.round((Math.pow(32 / 12, 1 / 3) - 1) * 1000) / 10);
    assert.equal(entry.startYearLabel5y, 'Mar 2020');
    assert.equal(entry.cagr5yPct, Math.round((Math.pow(32 / 10, 1 / 5) - 1) * 1000) / 10);
    assert.equal(entry.accelDeltaPct, Math.round((entry.cagr3yPct! - entry.cagr5yPct!) * 10) / 10);
  });

  it('guards against missing history and non-positive base EPS', () => {
    const shortHistory = makePeer(
      'SHORT',
      'Short History Ltd',
      ['Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025'],
      [10, 12, 15, 20],
    );
    const negBase = makePeer(
      'LOSSCO',
      'Loss Co Ltd',
      ['Mar 2020', 'Mar 2021', 'Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025'],
      [-5, 2, -3, 4, 8, 10],
    );
    const result = computeEpsCagrComparison([shortHistory, negBase]);
    assert.equal(result.entries[0].cagr3yPct, 26);
    assert.equal(result.entries[0].cagr5yPct, null);
    assert.match(result.entries[0].unavailableReason5y ?? '', /Needs FY20/);
    assert.equal(result.entries[1].cagr3yPct, null);
    assert.match(result.entries[1].unavailableReason3y ?? '', /Non-positive/);
    assert.equal(result.entries[1].cagr5yPct, null);
    assert.match(result.entries[1].unavailableReason5y ?? '', /Non-positive/);
  });

  it('computes basket medians and sorts nulls last', () => {
    const a = makePeer(
      'SLOW',
      'Slow Ltd',
      ['Mar 2020', 'Mar 2022', 'Mar 2025'],
      [10, 10, 13.31],
    );
    const b = makePeer(
      'FAST',
      'Fast Ltd',
      ['Mar 2020', 'Mar 2022', 'Mar 2025'],
      [10, 10, 27],
    );
    const c = makePeer('NONE', 'No Data Ltd', ['Mar 2024', 'Mar 2025'], [5, 6]);
    const res = computeEpsCagrComparison([a, b, c]);
    assert.equal(res.valid3yCount, 2);
    assert.equal(res.median3yPct, Math.round(((10 + 39.2) / 2) * 10) / 10);

    const sorted3y = sortEpsCagrEntries(res.entries, 'cagr3y_desc');
    assert.deepEqual(
      sorted3y.map((e) => e.ticker),
      ['FAST', 'SLOW', 'NONE'],
    );
  });

  it('generates UTF-8 BOM formula-safe CSV output', () => {
    const a = makePeer(
      'TRENT',
      '=HYPERLINK("http://bad")',
      ['Mar 2020', 'Mar 2022', 'Mar 2025'],
      [10, 15, 30],
    );
    const res = computeEpsCagrComparison([a]);
    const csv = generateEpsCagrCsv(res.entries);
    assert.equal(csv.startsWith('\uFEFFTicker,Company,'), true);
    assert.match(csv, /"'=HYPERLINK\(""http:\/\/bad""\)"/);
    assert.match(csv, /TRENT/);
  });
});
