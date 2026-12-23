import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import {
  comparePeerListEntries,
  getNextTableColumnSort,
  getTableColumnSortDirection,
  searchQuickSwitcherLists,
} from './peerListCatalogSearch.ts';
import type { PeerListWithStats } from './peerListCatalog.ts';

function makeList(overrides: Partial<SavedPeerList> & { id: string; name: string; tickers: string[] }): SavedPeerList {
  return {
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

function makeCached(ticker: string, companyName: string): CompanyPeerData {
  return {
    ticker,
    companyName,
    fetchedAt: '2026-05-01T00:00:00.000Z',
  } as CompanyPeerData;
}

test('table column sort direction and cycling work for all columns', () => {
  assert.equal(getTableColumnSortDirection('name_asc', 'name'), 'asc');
  assert.equal(getTableColumnSortDirection('name_desc', 'name'), 'desc');
  assert.equal(getTableColumnSortDirection('size_asc', 'name'), null);
  assert.equal(getTableColumnSortDirection('cached_desc', 'cache'), 'desc');
  assert.equal(getTableColumnSortDirection('updated_asc', 'updated'), 'asc');

  assert.equal(getNextTableColumnSort('pinned_recent', 'name'), 'name_asc');
  assert.equal(getNextTableColumnSort('name_asc', 'name'), 'name_desc');
  assert.equal(getNextTableColumnSort('pinned_recent', 'tickers'), 'size_desc');
  assert.equal(getNextTableColumnSort('size_desc', 'tickers'), 'size_asc');
  assert.equal(getNextTableColumnSort('pinned_recent', 'cache'), 'cached_desc');
  assert.equal(getNextTableColumnSort('cached_desc', 'cache'), 'cached_asc');
  assert.equal(getNextTableColumnSort('pinned_recent', 'updated'), 'updated_desc');
  assert.equal(getNextTableColumnSort('updated_desc', 'updated'), 'updated_asc');
});

test('searchQuickSwitcherLists ranks exact ticker and name matches first and respects readyOnly', () => {
  const lists: SavedPeerList[] = [
    makeList({ id: '1', name: 'Large Cap IT', tickers: ['TCS', 'INFY'], sectorTag: 'IT Services' }),
    makeList({ id: '2', name: 'Private Banks', tickers: ['HDFCBANK', 'ICICIBANK'], sectorTag: 'Banking', pinned: true }),
    makeList({ id: '3', name: 'TCS Peers', tickers: ['TCS', 'WIPRO'], sectorTag: 'IT' }),
    makeList({ id: '4', name: 'Uncached Metals', tickers: ['TATASTEEL'], sectorTag: 'Metals' }),
  ];
  const cached: Record<string, CompanyPeerData> = {
    TCS: makeCached('TCS', 'Tata Consultancy Services'),
    INFY: makeCached('INFY', 'Infosys Ltd'),
    WIPRO: makeCached('WIPRO', 'Wipro Ltd'),
    HDFCBANK: makeCached('HDFCBANK', 'HDFC Bank'),
  };

  const allRes = searchQuickSwitcherLists(lists, cached, 'tcs');
  assert.equal(allRes.matchedCount, 2);
  assert.equal(allRes.items[0].list.id, '3');

  const readyRes = searchQuickSwitcherLists(lists, cached, '', { readyOnly: true });
  assert.equal(readyRes.matchedCount, 2);
  assert.deepEqual(
    readyRes.items.map((x) => x.list.id).sort(),
    ['1', '3'],
  );

  const limited = searchQuickSwitcherLists(lists, cached, '', { limit: 2 });
  assert.equal(limited.items.length, 2);
  assert.equal(limited.truncated, true);
});

test('comparePeerListEntries sorts pinned_recent and keeps Uncategorized last for sector sort', () => {
  const a: PeerListWithStats = {
    list: makeList({ id: 'a', name: 'Alpha', tickers: ['TCS'], pinned: false }),
    stats: { totalCount: 1, cachedCount: 1, missingCount: 0, cacheRatio: 1, status: 'ready' },
    effectiveUpdatedAt: '2026-06-01T00:00:00.000Z',
    latestStockFetchedAt: null,
    oldestStockFetchedAt: null,
    normalizedSectorKey: '__uncategorized__',
    normalizedSectorLabel: 'Uncategorized',
    alphabetBucket: 'A',
  };
  const b: PeerListWithStats = {
    list: makeList({ id: 'b', name: 'Beta', tickers: ['INFY', 'WIPRO'], pinned: true }),
    stats: { totalCount: 2, cachedCount: 1, missingCount: 1, cacheRatio: 0.5, status: 'partial' },
    effectiveUpdatedAt: '2026-05-01T00:00:00.000Z',
    latestStockFetchedAt: null,
    oldestStockFetchedAt: null,
    normalizedSectorKey: 'banking',
    normalizedSectorLabel: 'Banking',
    alphabetBucket: 'B',
  };

  assert.ok(comparePeerListEntries(b, a, 'pinned_recent') < 0);
  assert.ok(comparePeerListEntries(b, a, 'sector_asc') < 0);
  assert.ok(comparePeerListEntries(a, b, 'cached_desc') < 0);
  assert.ok(comparePeerListEntries(b, a, 'size_desc') < 0);
});
