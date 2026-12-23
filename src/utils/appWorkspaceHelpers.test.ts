import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CompanyPeerData } from '../types/financial.ts';
import {
  extractRecentQuartersForApi,
  getLatestFyLabel,
  isHistoricalPeriodForPeer,
  orderPeersByTickers,
  parseRawTickerInput,
} from './appWorkspaceHelpers.ts';

function makeMockPeer(ticker: string): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Ltd`,
    currency: 'INR',
    latestPrice: 100,
    dayChangePct: 0,
    weeklyPrices: [
      { date: '2025-12-26', timestamp: Date.parse('2025-12-26T00:00:00Z'), close: 100 },
    ],
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/`,
      topRatios: {
        marketCapCr: 1000,
        currentPrice: 100,
        high52W: 120,
        low52W: 80,
        stockPE: 20,
        bookValue: 50,
        dividendYieldPct: 1,
        rocePct: 18,
        roePct: 15,
        faceValue: 10,
      },
      quarters: {
        columns: ['Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025', 'Dec 2025', 'TTM'],
        rows: [
          { label: 'Sales', values: [100, 110, 120, 130, 140, 500], rawValues: [], isStrong: true, isPercent: false },
          { label: 'OPM %', values: [15, 16, 15, 17, 18, 16.5], rawValues: [], isStrong: false, isPercent: true },
          { label: 'Net Profit', values: [10, 11, 12, 13, 14, 50], rawValues: [], isStrong: true, isPercent: false },
          { label: 'EPS in Rs', values: [2, 2.2, 2.4, 2.6, 2.8, 10], rawValues: [], isStrong: false, isPercent: false },
        ],
      },
      profitLoss: {
        columns: ['Mar 2023', 'Mar 2024', 'Mar 2025', 'TTM'],
        rows: [],
      },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
    fetchedAt: '2026-01-01T00:00:00Z',
  };
}

describe('appWorkspaceHelpers', () => {
  it('parses raw ticker input across spaces, commas, semicolons, and exchange suffixes', () => {
    assert.deepEqual(parseRawTickerInput('trent.ns, dmart;  vbl.bo\n  tcs '), [
      'TRENT',
      'DMART',
      'VBL',
      'TCS',
    ]);
    assert.deepEqual(parseRawTickerInput('   , ; '), []);
  });

  it('orders peers strictly by the requested ticker order and drops missing entries', () => {
    const ordered = orderPeersByTickers(
      [makeMockPeer('TCS'), makeMockPeer('INFY'), makeMockPeer('WIPRO')],
      ['WIPRO', 'MISSING', 'TCS'],
    );
    assert.deepEqual(
      ordered.map((p) => p.ticker),
      ['WIPRO', 'TCS'],
    );
  });

  it('extracts the last 4 dated quarters ignoring TTM columns', () => {
    const recent = extractRecentQuartersForApi(makeMockPeer('DMART'));
    assert.equal(recent.length, 4);
    assert.deepEqual(
      recent.map((q) => q.period),
      ['Mar 2025', 'Jun 2025', 'Sep 2025', 'Dec 2025'],
    );
    assert.deepEqual(recent[3], {
      period: 'Dec 2025',
      sales: 140,
      opmPct: 18,
      netProfit: 14,
      eps: 2.8,
    });
  });

  it('returns the latest dated FY column label ignoring TTM', () => {
    assert.equal(getLatestFyLabel(makeMockPeer('TCS')), 'Mar 2025');
    const emptyPeer = makeMockPeer('NEWCO');
    emptyPeer.screener.profitLoss.columns = ['TTM'];
    assert.equal(getLatestFyLabel(emptyPeer), null);
  });

  it('classifies historical vs forward guidance periods relative to latest reported period', () => {
    const peer = makeMockPeer('TRENT');
    assert.equal(isHistoricalPeriodForPeer(peer, 'sales', '2025-12-31', 'quarterly'), true);
    assert.equal(isHistoricalPeriodForPeer(peer, 'sales', '2026-03-31', 'quarterly'), false);
    assert.equal(isHistoricalPeriodForPeer(peer, 'sales', '2025-03-31', 'yearly'), true);
    assert.equal(isHistoricalPeriodForPeer(peer, 'sales', '2027-03-31', 'yearly'), false);
    assert.equal(isHistoricalPeriodForPeer(peer, 'sales', 'invalid-date', 'yearly'), false);
  });
});
