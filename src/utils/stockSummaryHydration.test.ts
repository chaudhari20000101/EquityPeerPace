import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData } from '../types/financial.ts';
import {
  getSummaryOnlyTickers,
  isFullCachedPeer,
  mergeBootstrapPeersWithLocalCache,
} from './stockSummaryHydration.ts';

function makePeer(
  ticker: string,
  overrides: Partial<CompanyPeerData> = {},
): CompanyPeerData {
  const emptyTable = { columns: ['Dec 2025'], rows: [] };
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Ltd`,
    latestPrice: 1200,
    dayChangePct: 1.2,
    currency: 'INR',
    weeklyPrices: [
      { date: '2025-12-26', timestamp: Date.parse('2025-12-26T00:00:00Z'), close: 1200 },
    ],
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      basicIndustry: 'Retail',
      topRatios: {
        marketCapCr: 25000,
        currentPrice: 1200,
        high52W: 1400,
        low52W: 900,
        stockPE: 35,
        bookValue: 180,
        dividendYieldPct: 0.4,
        rocePct: 24,
        roePct: 21,
        faceValue: 1,
      },
      quarters: emptyTable,
      profitLoss: emptyTable,
      balanceSheet: emptyTable,
      cashFlow: emptyTable,
      ratios: emptyTable,
      shareholdingQuarterly: emptyTable,
    },
    fetchedAt: '2026-12-01T10:00:00.000Z',
    fundamentalsFetchedAt: '2026-12-01T10:00:00.000Z',
    pricesFetchedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('isFullCachedPeer and getSummaryOnlyTickers distinguish summary stubs from full stocks', () => {
  const fullPeer = makePeer('TRENT');
  const summaryPeer = makePeer('DMART', { weeklyPrices: [], isSummaryOnly: true });

  assert.equal(isFullCachedPeer(fullPeer), true);
  assert.equal(isFullCachedPeer(summaryPeer), false);
  assert.equal(isFullCachedPeer(undefined), false);

  const cache = { TRENT: fullPeer, DMART: summaryPeer };
  assert.deepEqual(
    getSummaryOnlyTickers(['TRENT', 'dmart', 'DMART', 'TCS'], cache),
    ['DMART'],
  );
});

test('mergeBootstrapPeersWithLocalCache retains fresh full IndexedDB peers and upgrades stale ones to server summaries', () => {
  const freshLocalTrent = makePeer('TRENT', {
    fetchedAt: '2026-12-05T10:00:00.000Z',
    fundamentalsFetchedAt: '2026-12-05T10:00:00.000Z',
    pricesFetchedAt: '2026-12-05T10:00:00.000Z',
  });
  const staleLocalVmart = makePeer('VMART', {
    fetchedAt: '2026-11-01T10:00:00.000Z',
    fundamentalsFetchedAt: '2026-11-01T10:00:00.000Z',
    pricesFetchedAt: '2026-11-01T10:00:00.000Z',
  });

  const serverTrentSummary = makePeer('TRENT', {
    weeklyPrices: [],
    isSummaryOnly: true,
    fetchedAt: '2026-12-05T10:00:00.000Z',
    fundamentalsFetchedAt: '2026-12-05T10:00:00.000Z',
    pricesFetchedAt: '2026-12-05T10:00:00.000Z',
  });
  const serverVmartSummary = makePeer('VMART', {
    weeklyPrices: [],
    isSummaryOnly: true,
    fetchedAt: '2026-12-05T10:00:00.000Z',
    fundamentalsFetchedAt: '2026-12-05T10:00:00.000Z',
    pricesFetchedAt: '2026-12-05T10:00:00.000Z',
  });
  const serverNewDmart = makePeer('DMART', {
    weeklyPrices: [],
    isSummaryOnly: true,
    fetchedAt: '2026-12-05T10:00:00.000Z',
  });

  const merged = mergeBootstrapPeersWithLocalCache(
    { TRENT: freshLocalTrent, VMART: staleLocalVmart },
    { TRENT: serverTrentSummary, VMART: serverVmartSummary, DMART: serverNewDmart },
  );

  // TRENT stays full (no extra batch call needed)
  assert.equal(isFullCachedPeer(merged.TRENT), true);
  assert.equal(merged.TRENT.weeklyPrices.length, 1);

  // VMART was stale locally -> replaced with newer server summary so opening fetches fresh full data
  assert.equal(merged.VMART.isSummaryOnly, true);

  // DMART from server is immediately available in catalog
  assert.equal(merged.DMART.isSummaryOnly, true);
});
