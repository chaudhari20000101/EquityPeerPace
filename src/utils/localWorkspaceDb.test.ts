import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, ManagementGuidance, SavedPeerList } from '../types/financial.ts';
import {
  createWorkspaceExportJson,
  formatFetchDateShort,
  formatLocalSaveTimestamp,
  isValidPeerData,
  normalizeSavedPeerList,
  parseWorkspaceImportJson,
  sortSavedPeerLists,
} from './localWorkspaceDb.ts';

function makeSamplePeer(ticker: string): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Limited`,
    latestPrice: 1250,
    dayChangePct: 1.4,
    currency: 'INR',
    weeklyPrices: [
      { date: '2025-09-05', timestamp: Date.UTC(2025, 8, 5), close: 1200 },
      { date: '2025-09-12', timestamp: Date.UTC(2025, 8, 12), close: 1250 },
    ],
    fetchedAt: '2026-11-26T00:00:00.000Z',
    screener: {
      ticker,
      companyName: `${ticker} Limited`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 45000,
        currentPrice: 1250,
        high52W: 1400,
        low52W: 900,
        stockPE: 40,
        bookValue: 180,
        dividendYieldPct: 0.4,
        rocePct: 22,
        roePct: 19,
        faceValue: 2,
      },
      quarters: {
        columns: ['Jun 2025', 'Sep 2025'],
        rows: [
          {
            label: 'Sales',
            values: [1000, 1100],
            rawValues: ['1,000', '1,100'],
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025', 'TTM'],
        rows: [
          {
            label: 'Sales',
            values: [3500, 4200, 4400],
            rawValues: ['3,500', '4,200', '4,400'],
            isStrong: false,
            isPercent: false,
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

test('createWorkspaceExportJson and parseWorkspaceImportJson round-trip peers, basket, and guidance', () => {
  const trent = makeSamplePeer('TRENT');
  const vmart = makeSamplePeer('VMART');
  const guidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'TRENT Limited',
    horizonLabel: 'FY27E',
    targets: {
      salesGrowthPct: 25,
      opmPct: 16,
      netProfitGrowthPct: 30,
      epsTarget: null,
    },
    entries: [],
    drivers: [],
    statements: ['Guided 25% top-line expansion'],
    sources: [],
    sourceSummary: 'Q2 Concall',
    extractedAt: '2026-11-26T00:00:00.000Z',
    isUserCustomized: true,
  };

  const rawJson = createWorkspaceExportJson({
    activeTickers: ['TRENT', 'VMART'],
    peersByTicker: { TRENT: trent, VMART: vmart },
    guidanceByTicker: { TRENT: guidance },
  });

  const parsed = parseWorkspaceImportJson(rawJson);
  assert.equal(parsed.peerCount, 2);
  assert.equal(parsed.guidanceCount, 1);
  assert.deepEqual(parsed.activeTickers, ['TRENT', 'VMART']);
  assert.equal(parsed.peersByTicker['TRENT'].latestPrice, 1250);
  assert.equal(parsed.guidanceByTicker['TRENT'].targets.salesGrowthPct, 25);
});

test('parseWorkspaceImportJson rejects invalid JSON and malformed snapshots cleanly', () => {
  assert.throws(() => parseWorkspaceImportJson('{not-valid-json'), /Invalid JSON file/);
  assert.throws(() => parseWorkspaceImportJson('[]'), /expected an EquityPeerPace JSON object/);
  assert.throws(
    () =>
      parseWorkspaceImportJson(
        JSON.stringify({ app: 'EquityPeerPace', peers: { BAD: { nope: 1 } } }),
      ),
    /No valid EquityPeerPace stock datasets/,
  );
  // Verify legacy PeerPace workspace exports still import seamlessly
  const legacyParsed = parseWorkspaceImportJson(
    JSON.stringify({
      app: 'PeerPace',
      schemaVersion: 1,
      exportedAt: '2026-05-01T00:00:00.000Z',
      activeTickers: ['TCS'],
      peers: { TCS: makeSamplePeer('TCS') },
      guidanceByTicker: {},
    }),
  );
  assert.equal(legacyParsed.peerCount, 1);
  assert.deepEqual(legacyParsed.activeTickers, ['TCS']);
  assert.equal(isValidPeerData({ ticker: 'TRENT' }), false);
  assert.equal(isValidPeerData(makeSamplePeer('TCS')), true);
});

test('formatLocalSaveTimestamp formats relative times accurately', () => {
  const now = Date.UTC(2026, 10, 26, 12, 0, 0);
  assert.equal(formatLocalSaveTimestamp(null, now), 'Not saved yet');
  assert.equal(formatLocalSaveTimestamp(new Date(now - 20_000).toISOString(), now), 'Just now');
  assert.equal(formatLocalSaveTimestamp(new Date(now - 14 * 60_000).toISOString(), now), '14m ago');
  assert.equal(formatLocalSaveTimestamp(new Date(now - 3 * 3600_000).toISOString(), now), '3h ago');
  assert.equal(formatLocalSaveTimestamp(new Date(now - 2 * 86400_000).toISOString(), now), '2d ago');
});

test('savedPeerLists round-trip through workspace JSON export/import and sort pinned first', () => {
  const listA: SavedPeerList = {
    id: 'list-auto',
    name: '2/3 Wheelers Core',
    tickers: ['BAJAJ-AUTO', 'TVSMOTOR', 'EICHERMOT'],
    sectorTag: 'Automobiles',
    notes: 'Export recovery + EV scooter margin watch',
    pinned: false,
    sourceIndustryPath: '/market/IN02/IN0201/IN020101/IN020101002/',
    sourceIndustryName: '2/3 Wheelers',
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-28T10:00:00.000Z',
  };
  const listB: SavedPeerList = {
    id: 'list-retail',
    name: 'Value Retail Core',
    tickers: ['TRENT', 'V2RETAIL'],
    pinned: true,
    createdAt: '2026-11-25T00:00:00.000Z',
    updatedAt: '2026-11-26T10:00:00.000Z',
  };

  const rawJson = createWorkspaceExportJson({
    activeTickers: ['TRENT'],
    peersByTicker: { TRENT: makeSamplePeer('TRENT') },
    guidanceByTicker: {},
    savedPeerLists: [listA, listB],
  });

  const parsed = parseWorkspaceImportJson(rawJson);
  assert.equal(parsed.savedListCount, 2);
  // Pinned list should sort before unpinned even if older
  assert.equal(parsed.savedPeerLists[0].id, 'list-retail');
  assert.equal(parsed.savedPeerLists[1].id, 'list-auto');
  assert.equal(
    parsed.savedPeerLists[1].sourceIndustryPath,
    '/market/IN02/IN0201/IN020101/IN020101002/',
  );

  // Supports importing a JSON containing ONLY savedPeerLists (no fetched peers yet)
  const listsOnly = parseWorkspaceImportJson(
    JSON.stringify({
      app: 'EquityPeerPace',
      schemaVersion: 2,
      savedPeerLists: [listA],
    }),
  );
  assert.equal(listsOnly.savedListCount, 1);
  assert.equal(listsOnly.peerCount, 0);

  // Normalization strips duplicates, suffixes, invalid paths
  const normalized = normalizeSavedPeerList({
    name: '  Custom Watch  ',
    tickers: ['trent.ns', 'TRENT', 'vmart.bo', 'BAD TICKER!'],
    sourceIndustryPath: 'https://evil.com/x',
  });
  assert.ok(normalized);
  assert.equal(normalized.name, 'Custom Watch');
  assert.deepEqual(normalized.tickers, ['TRENT', 'VMART']);
  assert.equal(normalized.sourceIndustryPath, undefined);

  const sorted = sortSavedPeerLists([listA, listB]);
  assert.equal(sorted[0].id, 'list-retail');
  assert.equal(formatFetchDateShort(null), 'Not fetched');
});

test('saved peer lists and workspace snapshots support more than 15 tickers without truncation', () => {
  const manyTickers = Array.from({ length: 25 }, (_, i) => `STOCK${i + 1}`);
  const normalized = normalizeSavedPeerList({
    name: 'Nifty Retail & Consumer Broad',
    tickers: manyTickers,
  });
  assert.ok(normalized);
  assert.equal(normalized.tickers.length, 25);
  assert.equal(normalized.tickers[24], 'STOCK25');

  const rawJson = createWorkspaceExportJson({
    activeTickers: manyTickers,
    peersByTicker: { STOCK1: makeSamplePeer('STOCK1') },
    guidanceByTicker: {},
    savedPeerLists: [normalized],
  });
  const parsed = parseWorkspaceImportJson(rawJson);
  assert.equal(parsed.activeTickers.length, 25);
  assert.equal(parsed.savedPeerLists[0].tickers.length, 25);
});


