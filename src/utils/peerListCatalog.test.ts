import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import {
  UNCATEGORIZED_SECTOR_KEY,
  computePeerListEffectiveUpdatedAt,
  getNextTableColumnSort,
  getTableColumnSortDirection,
  queryPeerLists,
  searchQuickSwitcherLists,
} from './peerListCatalog.ts';

function makeMinimalCachedPeer(ticker: string, companyName: string): CompanyPeerData {
  return {
    ticker,
    companyName,
    latestPrice: 1000,
    fetchedAt: '2026-12-01T00:00:00.000Z',
    weeklyPrices: [],
    screener: {
      topRatios: {},
      quarters: { columns: [], rows: [] },
      profitLoss: { columns: [], rows: [] },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
  } as unknown as CompanyPeerData;
}

function buildSyntheticCatalog(count = 250): {
  lists: SavedPeerList[];
  cached: Record<string, CompanyPeerData>;
} {
  const sectors = [
    'Value Retail',
    'IT Services',
    'Private Banks',
    'Pharmaceuticals',
    'Auto Ancillaries',
    'Specialty Chemicals',
    'Capital Goods',
    'Diagnostics',
    'QSR Chains',
    'Exchange Platforms',
    'NBFCs',
    'Cement',
    'Power Utilities',
    'Real Estate',
    'Consumer Durables',
    'Hotels & Resorts',
    'Logistics',
    'Media & Telecom',
    'Metals & Mining',
    'Textiles',
    'Defence & Aerospace',
    'Agrochemicals',
    'Paints & Coatings',
    'Footwear',
    '', // Uncategorized bucket
  ];

  const cached: Record<string, CompanyPeerData> = {
    TRENT: makeMinimalCachedPeer('TRENT', 'Trent Ltd'),
    V2RETAIL: makeMinimalCachedPeer('V2RETAIL', 'V2 Retail Ltd'),
    BSE: makeMinimalCachedPeer('BSE', 'BSE Ltd'),
    MCX: makeMinimalCachedPeer('MCX', 'Multi Commodity Exchange of India Ltd'),
    TCS: makeMinimalCachedPeer('TCS', 'Tata Consultancy Services Ltd'),
    INFY: makeMinimalCachedPeer('INFY', 'Infosys Ltd'),
  };

  const lists: SavedPeerList[] = [];
  for (let i = 0; i < count; i += 1) {
    const sector = sectors[i % sectors.length];
    const idx = i + 1;
    let tickers: string[];
    if (i === 0) {
      tickers = ['TRENT', 'V2RETAIL']; // ready (2/2)
    } else if (i === 1) {
      tickers = ['BSE', 'MCX', 'CDSL']; // partial (2/3)
    } else if (i % 5 === 0) {
      tickers = ['TCS', 'INFY']; // ready
    } else if (i % 3 === 0) {
      tickers = ['TRENT', `PEER${idx}A`, `PEER${idx}B`]; // partial
    } else {
      tickers = [`SYM${idx}A`, `SYM${idx}B`, `SYM${idx}C`, `SYM${idx}D`]; // uncached
    }

    const prefix = sector ? sector : '99 Misc Basket';
    const day = String((i % 28) + 1).padStart(2, '0');
    lists.push({
      id: `list-${idx}`,
      name: `${prefix} Group ${String(idx).padStart(3, '0')}`,
      sectorTag: sector || undefined,
      tickers,
      notes: i === 0 ? 'Flagship Zudio store rollouts' : undefined,
      pinned: i < 4,
      visibility: i % 4 === 0 ? 'private' : 'public',
      createdAt: `2026-11-${day}T10:00:00.000Z`,
      updatedAt: `2026-11-${day}T12:00:00.000Z`,
    });
  }

  return { lists, cached };
}

test('queryPeerLists paginates 250 peer groups accurately and clamps out-of-range pages', () => {
  const { lists, cached } = buildSyntheticCatalog(250);

  const page1 = queryPeerLists(lists, cached, { page: 1, pageSize: 25 });
  assert.equal(page1.totalCount, 250);
  assert.equal(page1.filteredCount, 250);
  assert.equal(page1.totalPages, 10);
  assert.equal(page1.currentPage, 1);
  assert.equal(page1.startIndex, 1);
  assert.equal(page1.endIndex, 25);
  assert.equal(page1.items.length, 25);
  assert.equal(page1.pinnedCount, 4);
  // First 4 items in pinned_recent mode must be the pinned ones
  assert.ok(page1.items.slice(0, 4).every((e) => e.list.pinned));

  const page10 = queryPeerLists(lists, cached, { page: 99, pageSize: 25 });
  assert.equal(page10.currentPage, 10);
  assert.equal(page10.startIndex, 226);
  assert.equal(page10.endIndex, 250);
  assert.equal(page10.items.length, 25);
});

test('queryPeerLists builds accurate sector facets with Uncategorized sorted last', () => {
  const { lists, cached } = buildSyntheticCatalog(250);
  const res = queryPeerLists(lists, cached, { pageSize: 25 });

  assert.equal(res.sectorFacets.length, 25);
  const lastFacet = res.sectorFacets[res.sectorFacets.length - 1];
  assert.equal(lastFacet.key, UNCATEGORIZED_SECTOR_KEY);
  assert.equal(lastFacet.label, 'Uncategorized');
  assert.equal(lastFacet.count, 10);

  const retailOnly = queryPeerLists(lists, cached, {
    sector: 'value retail',
    pageSize: 25,
  });
  assert.equal(retailOnly.filteredCount, 10);
  assert.ok(retailOnly.allFilteredItems.every((e) => e.normalizedSectorKey === 'value retail'));
});

test('queryPeerLists supports multi-token search across name, sector, ticker, cached company name, and notes', () => {
  const { lists, cached } = buildSyntheticCatalog(250);

  // Match by cached company full name + notes
  const byCompanyAndNote = queryPeerLists(lists, cached, { search: 'trent zudio' });
  assert.equal(byCompanyAndNote.filteredCount, 1);
  assert.equal(byCompanyAndNote.items[0].list.id, 'list-1');

  // Match by cached company name ("Multi Commodity Exchange")
  const byMcxCompany = queryPeerLists(lists, cached, { search: 'multi commodity' });
  assert.equal(byMcxCompany.filteredCount, 1);
  assert.equal(byMcxCompany.items[0].list.id, 'list-2');

  // Match by visibility + cacheStatus
  const readyPublic = queryPeerLists(lists, cached, {
    visibility: 'public',
    cacheStatus: 'ready',
  });
  assert.ok(readyPublic.filteredCount > 0);
  assert.ok(
    readyPublic.allFilteredItems.every(
      (e) => e.list.visibility !== 'private' && e.stats.status === 'ready',
    ),
  );
});

test('queryPeerLists computes alphabet jump counts and filters by letter including #', () => {
  const { lists, cached } = buildSyntheticCatalog(250);

  const all = queryPeerLists(lists, cached);
  assert.equal(all.alphabetCounts['#'], 10); // "99 Misc Basket ..."
  assert.equal(all.alphabetCounts.V, 10); // "Value Retail ..."

  const hashOnly = queryPeerLists(lists, cached, { startsWithLetter: '#' });
  assert.equal(hashOnly.filteredCount, 10);
  assert.ok(hashOnly.allFilteredItems.every((e) => e.alphabetBucket === '#'));
});

test('queryPeerLists supports all sort orders cleanly', () => {
  const { lists, cached } = buildSyntheticCatalog(60);

  const asc = queryPeerLists(lists, cached, { sortBy: 'name_asc', pageSize: 60 });
  for (let i = 1; i < asc.items.length; i += 1) {
    assert.ok(
      asc.items[i - 1].list.name.localeCompare(asc.items[i].list.name, undefined, {
        sensitivity: 'base',
      }) <= 0,
    );
  }

  const byCached = queryPeerLists(lists, cached, { sortBy: 'cached_desc', pageSize: 60 });
  assert.equal(byCached.items[0].stats.status, 'ready');
  assert.equal(byCached.items[byCached.items.length - 1].stats.status, 'uncached');

  const byCachedAsc = queryPeerLists(lists, cached, { sortBy: 'cached_asc', pageSize: 60 });
  assert.equal(byCachedAsc.items[0].stats.status, 'uncached');
  assert.equal(byCachedAsc.items[byCachedAsc.items.length - 1].stats.status, 'ready');

  const bySize = queryPeerLists(lists, cached, { sortBy: 'size_desc', pageSize: 60 });
  assert.ok(bySize.items[0].stats.totalCount >= bySize.items[bySize.items.length - 1].stats.totalCount);

  const bySizeAsc = queryPeerLists(lists, cached, { sortBy: 'size_asc', pageSize: 60 });
  assert.ok(bySizeAsc.items[0].stats.totalCount <= bySizeAsc.items[bySizeAsc.items.length - 1].stats.totalCount);

  const byUpdatedDesc = queryPeerLists(lists, cached, { sortBy: 'updated_desc', pageSize: 60 });
  for (let i = 1; i < byUpdatedDesc.items.length; i += 1) {
    assert.ok(
      Date.parse(byUpdatedDesc.items[i - 1].effectiveUpdatedAt) >=
        Date.parse(byUpdatedDesc.items[i].effectiveUpdatedAt),
    );
  }

  const byUpdatedAsc = queryPeerLists(lists, cached, { sortBy: 'updated_asc', pageSize: 60 });
  for (let i = 1; i < byUpdatedAsc.items.length; i += 1) {
    assert.ok(
      Date.parse(byUpdatedAsc.items[i - 1].effectiveUpdatedAt) <=
        Date.parse(byUpdatedAsc.items[i].effectiveUpdatedAt),
    );
  }

  const bySectorDesc = queryPeerLists(lists, cached, { sortBy: 'sector_desc', pageSize: 60 });
  assert.equal(
    bySectorDesc.items[bySectorDesc.items.length - 1].normalizedSectorKey,
    UNCATEGORIZED_SECTOR_KEY,
  );
});

test('table column sort helpers toggle directions cleanly and report active direction', () => {
  assert.equal(getTableColumnSortDirection('pinned_recent', 'name'), null);
  assert.equal(getNextTableColumnSort('pinned_recent', 'name'), 'name_asc');
  assert.equal(getTableColumnSortDirection('name_asc', 'name'), 'asc');
  assert.equal(getNextTableColumnSort('name_asc', 'name'), 'name_desc');
  assert.equal(getTableColumnSortDirection('name_desc', 'name'), 'desc');

  assert.equal(getNextTableColumnSort('pinned_recent', 'tickers'), 'size_desc');
  assert.equal(getNextTableColumnSort('size_desc', 'tickers'), 'size_asc');
  assert.equal(getTableColumnSortDirection('size_asc', 'tickers'), 'asc');

  assert.equal(getNextTableColumnSort('pinned_recent', 'cache'), 'cached_desc');
  assert.equal(getNextTableColumnSort('cached_desc', 'cache'), 'cached_asc');
  assert.equal(getTableColumnSortDirection('cached_desc', 'cache'), 'desc');

  assert.equal(getNextTableColumnSort('pinned_recent', 'updated'), 'updated_desc');
  assert.equal(getNextTableColumnSort('updated_desc', 'updated'), 'updated_asc');
  assert.equal(getTableColumnSortDirection('updated_asc', 'updated'), 'asc');
});

test('searchQuickSwitcherLists ranks exact ticker and name matches first and caps output for 250 groups', () => {
  const { lists, cached } = buildSyntheticCatalog(250);

  const uncappedDefault = searchQuickSwitcherLists(lists, cached, '', { limit: 40 });
  assert.equal(uncappedDefault.totalCount, 250);
  assert.equal(uncappedDefault.matchedCount, 250);
  assert.equal(uncappedDefault.items.length, 40);
  assert.equal(uncappedDefault.truncated, true);

  const tickerMatch = searchQuickSwitcherLists(lists, cached, 'MCX', { limit: 40 });
  assert.equal(tickerMatch.matchedCount, 1);
  assert.equal(tickerMatch.items[0].list.id, 'list-2');
  assert.equal(tickerMatch.truncated, false);

  const readyOnly = searchQuickSwitcherLists(lists, cached, '', { readyOnly: true, limit: 100 });
  assert.ok(readyOnly.matchedCount > 0);
  assert.ok(readyOnly.items.every((e) => e.stats.status === 'ready'));
});

test('computePeerListEffectiveUpdatedAt reflects freshest stock fundamentals/prices refetch over older list.updatedAt', () => {
  const list: SavedPeerList = {
    id: 'value-retail',
    name: 'Value Retail',
    tickers: ['TRENT', 'V2RETAIL'],
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
  };

  const cached: Record<string, CompanyPeerData> = {
    TRENT: {
      ...makeMinimalCachedPeer('TRENT', 'Trent Ltd'),
      fetchedAt: '2026-12-05T07:45:00.000Z',
      fundamentalsFetchedAt: '2026-12-05T07:40:00.000Z',
      pricesFetchedAt: '2026-12-05T07:45:00.000Z',
    },
    V2RETAIL: {
      ...makeMinimalCachedPeer('V2RETAIL', 'V2 Retail Ltd'),
      fetchedAt: '2026-12-02T10:00:00.000Z',
      fundamentalsFetchedAt: '2026-12-02T10:00:00.000Z',
      pricesFetchedAt: '2026-12-05T07:55:00.000Z',
    },
  };

  const res = computePeerListEffectiveUpdatedAt(list, cached);
  assert.equal(res.effectiveUpdatedAt, '2026-12-05T07:55:00.000Z');
  assert.equal(res.latestStockFetchedAt, '2026-12-05T07:55:00.000Z');
  assert.equal(res.oldestStockFetchedAt, '2026-12-05T07:45:00.000Z');

  // If list metadata itself was edited even more recently than stock fetches, keep list.updatedAt
  const editedMoreRecently: SavedPeerList = {
    ...list,
    updatedAt: '2026-12-05T08:10:00.000Z',
  };
  const editedRes = computePeerListEffectiveUpdatedAt(editedMoreRecently, cached);
  assert.equal(editedRes.effectiveUpdatedAt, '2026-12-05T08:10:00.000Z');
  assert.equal(editedRes.latestStockFetchedAt, '2026-12-05T07:55:00.000Z');

  // Uncached list falls back cleanly to list.updatedAt
  const uncachedRes = computePeerListEffectiveUpdatedAt(list, {});
  assert.equal(uncachedRes.effectiveUpdatedAt, '2026-11-30T08:00:00.000Z');
  assert.equal(uncachedRes.latestStockFetchedAt, null);
  assert.equal(uncachedRes.oldestStockFetchedAt, null);
});
