import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import type { ThesisNotesMap } from './researchThesis.ts';
import {
  buildNotesHubRows,
  collectAllNotesTags,
  computeNotesHubSummary,
  filterAndSortNotesHubRows,
  generateGlobalNotesCsv,
} from './globalNotesHub.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makePeer(ticker: string, cmp: number): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Industries`,
    latestPrice: cmp,
    dayChangePct: 0,
    currency: 'INR',
    fetchedAt: '2026-12-18T00:00:00.000Z',
    weeklyPrices: [],
    screener: {
      ticker,
      companyName: `${ticker} Industries`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 15000,
        currentPrice: cmp,
        high52W: cmp * 1.2,
        low52W: cmp * 0.8,
        stockPE: 25,
        bookValue: 100,
        dividendYieldPct: 1,
        rocePct: 20,
        roePct: 18,
        faceValue: 10,
      },
      quarters: emptyTable(),
      profitLoss: emptyTable(),
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

test('buildNotesHubRows and computeNotesHubSummary classify buy zone, near buy zone, and average exit upside', () => {
  const peers = {
    TCS: makePeer('TCS', 3800),
    INFY: makePeer('INFY', 1550),
    HCLTECH: makePeer('HCLTECH', 2000),
  };

  const notes: ThesisNotesMap = {
    TCS: {
      ticker: 'TCS',
      conviction: 'High',
      stance: 'Bullish',
      targetBuyPrice: 3900, // CMP 3800 <= 3900 => in buy zone
      targetExitPrice: 4560, // +20%
      thesis: 'Strong deal pipeline',
      catalysts: 'GenAI deals',
      risks: 'US macro',
      tags: ['Compounder', 'Dividend'],
      updatedAt: '2026-12-18T10:00:00.000Z',
    },
    INFY: {
      ticker: 'INFY',
      conviction: 'Medium',
      stance: 'Neutral',
      targetBuyPrice: 1450, // (1450-1550)/1550 = -6.5% => near buy zone
      targetExitPrice: 1860, // +20%
      thesis: 'Margin recovery',
      catalysts: '',
      risks: '',
      tags: ['compounder', 'Turnaround'],
      updatedAt: '2026-12-17T10:00:00.000Z',
    },
    HCLTECH: {
      ticker: 'HCLTECH',
      conviction: 'Low',
      stance: 'Bearish',
      targetBuyPrice: 1400, // -30% away
      targetExitPrice: 1800, // -10%
      thesis: 'Rich multiple',
      catalysts: '',
      risks: 'Valuation risk',
      updatedAt: '2026-12-16T10:00:00.000Z',
    },
    EMPTY: {
      ticker: 'EMPTY',
      conviction: 'None',
      stance: 'Neutral',
      targetBuyPrice: null,
      targetExitPrice: null,
      thesis: '   ',
      catalysts: '',
      risks: '',
      updatedAt: '',
    },
  };

  const rows = buildNotesHubRows(notes, peers);
  assert.equal(rows.length, 3);

  const summary = computeNotesHubSummary(rows);
  assert.equal(summary.totalNoted, 3);
  assert.equal(summary.inBuyZoneCount, 1);
  assert.equal(summary.nearBuyCount, 1);
  assert.equal(summary.highConvictionCount, 1);
  assert.equal(summary.avgExitUpsidePct, 10);

  const buyZoneRows = filterAndSortNotesHubRows(rows, {
    filter: 'buy_zone',
    sort: 'updated',
    search: '',
  });
  assert.deepEqual(
    buyZoneRows.map((r) => r.ticker),
    ['TCS'],
  );

  const nearBuyRows = filterAndSortNotesHubRows(rows, {
    filter: 'near_buy',
    sort: 'buy_distance',
    search: '',
  });
  assert.deepEqual(
    nearBuyRows.map((r) => r.ticker),
    ['TCS', 'INFY'],
  );

  const searched = filterAndSortNotesHubRows(rows, {
    filter: 'all',
    sort: 'ticker',
    search: 'genai',
  });
  assert.deepEqual(
    searched.map((r) => r.ticker),
    ['TCS'],
  );

  const byExit = filterAndSortNotesHubRows(rows, {
    filter: 'all',
    sort: 'exit_upside',
    search: '',
  });
  assert.equal(byExit[2].ticker, 'HCLTECH');

  const tagCounts = collectAllNotesTags(rows);
  assert.deepEqual(tagCounts, [
    { tag: 'Compounder', count: 2 },
    { tag: 'Dividend', count: 1 },
    { tag: 'Turnaround', count: 1 },
  ]);

  const byTag = filterAndSortNotesHubRows(rows, {
    filter: 'all',
    sort: 'ticker',
    search: '',
    selectedTag: 'turnaround',
  });
  assert.deepEqual(byTag.map((r) => r.ticker), ['INFY']);

  const searchTag = filterAndSortNotesHubRows(rows, {
    filter: 'all',
    sort: 'ticker',
    search: 'dividend',
  });
  assert.deepEqual(searchTag.map((r) => r.ticker), ['TCS']);

  const csv = generateGlobalNotesCsv(rows);
  assert.match(csv, /^Ticker,Company,Conviction,Stance,/);
  assert.match(csv, /,Tags,Updated At/);
  assert.match(csv, /TCS,TCS Industries,High,Bullish,3800,3900/);
  assert.match(csv, /Compounder; Dividend/);
});
