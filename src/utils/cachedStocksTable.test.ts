import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CompanyPeerData,
  ManagementGuidance,
  SavedPeerList,
} from '../types/financial.ts';
import {
  DEFAULT_CACHED_STOCK_FILTERS,
  buildCachedStockRows,
  getNextCachedStockSort,
  parseQuarterLabelTimestamp,
  queryCachedStocks,
} from './cachedStocksTable.ts';

function makePeer(
  ticker: string,
  companyName: string,
  overrides?: {
    latestPrice?: number | null;
    marketCapCr?: number | null;
    quarters?: string[];
    fetchedAt?: string;
    basicIndustry?: string;
  },
): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName,
    latestPrice: overrides?.latestPrice !== undefined ? overrides.latestPrice : 1000,
    dayChangePct: 1.2,
    currency: 'INR',
    weeklyPrices: [],
    fetchedAt: overrides?.fetchedAt ?? '2026-12-03T10:00:00.000Z',
    screener: {
      ticker,
      companyName,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      ...(overrides?.basicIndustry ? { basicIndustry: overrides.basicIndustry } : {}),
      topRatios: {
        marketCapCr: overrides?.marketCapCr !== undefined ? overrides.marketCapCr : 25000,
        currentPrice: overrides?.latestPrice !== undefined ? overrides.latestPrice : 1000,
        high52W: null,
        low52W: null,
        stockPE: null,
        bookValue: null,
        dividendYieldPct: null,
        rocePct: null,
        roePct: null,
        faceValue: null,
      },
      quarters: { columns: overrides?.quarters ?? ['Jun 2026', 'Sep 2026'], rows: [] },
      profitLoss: { columns: [], rows: [] },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
  };
}

function makeGuidance(ticker: string, entryCount: number): ManagementGuidance {
  return {
    ticker,
    companyName: ticker,
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: Array.from({ length: entryCount }, (_, idx) => ({
      id: `${ticker}-${idx}`,
      metric: 'sales',
      frequency: 'yearly',
      periodLabel: 'FY27E',
      periodEndDate: '2027-03-31',
      valueType: 'growth_pct',
      currentRange: { low: 15, mid: 18, high: 20 },
      isHistorical: false,
      derivedFromDriverIds: [],
      revisions: [],
    })),
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: '',
    extractedAt: '2026-12-01T00:00:00.000Z',
  };
}

function makeList(
  id: string,
  name: string,
  tickers: string[],
  sectorTag?: string,
  sourceIndustryName?: string,
): SavedPeerList {
  return {
    id,
    name,
    tickers,
    sectorTag,
    sourceIndustryName,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

test('buildCachedStockRows enriches stocks with basicIndustry and peerGroup from lists and Screener fallback', () => {
  const peers: Record<string, CompanyPeerData> = {
    TRENT: makePeer('TRENT', 'Trent Ltd', { latestPrice: 5200, marketCapCr: 185000 }),
    SUNDARMFIN: makePeer('SUNDARMFIN', 'Sundaram Finance', { latestPrice: 4400, marketCapCr: 49000 }),
    SOLO: makePeer('SOLO', 'Solo Co', {
      latestPrice: 320,
      marketCapCr: 1200,
      basicIndustry: 'Speciality Chemicals',
    }),
  };
  const lists: SavedPeerList[] = [
    makeList('l1', 'Value Retail', ['TRENT', 'VMART'], 'Speciality Retail'),
    makeList('l2', 'Tata Group Retail', ['TRENT'], 'Speciality Retail'),
    makeList('l3', 'Vehicle, CV & Rural Wheels Finance', ['SUNDARMFIN'], 'Non Banking Financial Company (NBFC)'),
  ];

  const rows = buildCachedStockRows(peers, { TRENT: makeGuidance('TRENT', 4) }, lists, []);
  const byTicker = new Map(rows.map((r) => [r.ticker, r]));

  assert.deepEqual(byTicker.get('TRENT')?.peerGroups, ['Value Retail', 'Tata Group Retail']);
  assert.deepEqual(byTicker.get('TRENT')?.basicIndustries, ['Speciality Retail']);
  assert.equal(byTicker.get('TRENT')?.guidanceCount, 4);

  assert.equal(byTicker.get('SUNDARMFIN')?.basicIndustry, 'Non Banking Financial Company (NBFC)');
  assert.equal(byTicker.get('SUNDARMFIN')?.peerGroup, 'Vehicle, CV & Rural Wheels Finance');

  // Fallback to screener.basicIndustry when ticker is not in any saved peer list
  assert.equal(byTicker.get('SOLO')?.basicIndustry, 'Speciality Chemicals');
  assert.equal(byTicker.get('SOLO')?.peerGroup, '');
});

test('parseQuarterLabelTimestamp orders Screener quarter labels chronologically', () => {
  const mar2025 = parseQuarterLabelTimestamp('Mar 2025');
  const dec2025 = parseQuarterLabelTimestamp('Dec 2025');
  const sep2026 = parseQuarterLabelTimestamp('Sep 2026');
  assert.ok(mar2025 !== null && dec2025 !== null && sep2026 !== null);
  assert.ok(mar2025 < dec2025);
  assert.ok(dec2025 < sep2026);
  assert.equal(parseQuarterLabelTimestamp('—'), null);
  assert.equal(parseQuarterLabelTimestamp('TTM'), null);
});

test('queryCachedStocks supports sorting across all 8 columns with nulls and unassigned always last', () => {
  const peers: Record<string, CompanyPeerData> = {
    ALPHA: makePeer('ALPHA', 'Alpha Ltd', {
      latestPrice: 500,
      marketCapCr: 10000,
      quarters: ['Mar 2025'],
      fetchedAt: '2026-12-01T10:00:00.000Z',
    }),
    BETA: makePeer('BETA', 'Beta Ltd', {
      latestPrice: null,
      marketCapCr: null,
      quarters: [],
      fetchedAt: '2026-12-04T10:00:00.000Z',
    }),
    GAMMA: makePeer('GAMMA', 'Gamma Ltd', {
      latestPrice: 2500,
      marketCapCr: 95000,
      quarters: ['Sep 2026'],
      fetchedAt: '2026-11-10T10:00:00.000Z',
    }),
  };
  const lists = [
    makeList('l1', 'Zeta Group', ['ALPHA'], 'Auto Components'),
    makeList('l2', 'Aero Group', ['GAMMA'], 'Aerospace & Defense'),
  ];
  const guidance = { ALPHA: makeGuidance('ALPHA', 2), GAMMA: makeGuidance('GAMMA', 6) };
  const rows = buildCachedStockRows(peers, guidance, lists);

  // Basic Industry asc -> Aerospace, Auto Components, then empty BETA last
  const byIndAsc = queryCachedStocks(rows, {
    filters: DEFAULT_CACHED_STOCK_FILTERS,
    sort: { column: 'basicIndustry', direction: 'asc' },
    page: 1,
    pageSize: 25,
  });
  assert.deepEqual(
    byIndAsc.pageRows.map((r) => r.ticker),
    ['GAMMA', 'ALPHA', 'BETA'],
  );

  // Basic Industry desc -> Auto Components, Aerospace, still empty BETA last
  const byIndDesc = queryCachedStocks(rows, {
    filters: DEFAULT_CACHED_STOCK_FILTERS,
    sort: { column: 'basicIndustry', direction: 'desc' },
    page: 1,
    pageSize: 25,
  });
  assert.deepEqual(
    byIndDesc.pageRows.map((r) => r.ticker),
    ['ALPHA', 'GAMMA', 'BETA'],
  );

  // Peer Group asc -> Aero Group, Zeta Group, empty BETA last
  const byGroupAsc = queryCachedStocks(rows, {
    filters: DEFAULT_CACHED_STOCK_FILTERS,
    sort: { column: 'peerGroup', direction: 'asc' },
    page: 1,
    pageSize: 25,
  });
  assert.deepEqual(
    byGroupAsc.pageRows.map((r) => r.ticker),
    ['GAMMA', 'ALPHA', 'BETA'],
  );

  // CMP asc -> 500, 2500, null BETA last
  const byCmpAsc = queryCachedStocks(rows, {
    filters: DEFAULT_CACHED_STOCK_FILTERS,
    sort: { column: 'cmp', direction: 'asc' },
    page: 1,
    pageSize: 25,
  });
  assert.deepEqual(
    byCmpAsc.pageRows.map((r) => r.ticker),
    ['ALPHA', 'GAMMA', 'BETA'],
  );

  // Latest Quarter desc -> Sep 2026 (GAMMA), Mar 2025 (ALPHA), missing BETA last
  const byQuarterDesc = queryCachedStocks(rows, {
    filters: DEFAULT_CACHED_STOCK_FILTERS,
    sort: { column: 'latestQuarter', direction: 'desc' },
    page: 1,
    pageSize: 25,
  });
  assert.deepEqual(
    byQuarterDesc.pageRows.map((r) => r.ticker),
    ['GAMMA', 'ALPHA', 'BETA'],
  );

  // Guidance desc -> GAMMA (6), ALPHA (2), BETA (0)
  const byGuidanceDesc = queryCachedStocks(rows, {
    filters: DEFAULT_CACHED_STOCK_FILTERS,
    sort: { column: 'guidance', direction: 'desc' },
    page: 1,
    pageSize: 25,
  });
  assert.deepEqual(
    byGuidanceDesc.pageRows.map((r) => r.ticker),
    ['GAMMA', 'ALPHA', 'BETA'],
  );

  // Toggle sort direction helper
  assert.deepEqual(getNextCachedStockSort({ column: 'fetchedAt', direction: 'desc' }, 'stock'), {
    column: 'stock',
    direction: 'asc',
  });
  assert.deepEqual(getNextCachedStockSort({ column: 'stock', direction: 'asc' }, 'stock'), {
    column: 'stock',
    direction: 'desc',
  });
});

test('queryCachedStocks filters accurately across every column and paginates 1,050+ stocks cleanly', () => {
  const nowMs = Date.parse('2026-12-04T12:00:00.000Z');
  const peers: Record<string, CompanyPeerData> = {};
  const lists: SavedPeerList[] = [];
  const guidance: Record<string, ManagementGuidance> = {};

  for (let i = 1; i <= 1050; i++) {
    const ticker = `STK${String(i).padStart(4, '0')}`;
    const isNbfc = i % 3 === 0;
    const isRecent = i <= 100;
    peers[ticker] = makePeer(ticker, `Company ${i}`, {
      latestPrice: i * 10,
      marketCapCr: i * 100,
      quarters: [i % 2 === 0 ? 'Sep 2026' : 'Jun 2026'],
      fetchedAt: isRecent ? '2026-12-04T06:00:00.000Z' : '2026-10-01T06:00:00.000Z',
    });
    if (i % 5 === 0) {
      guidance[ticker] = makeGuidance(ticker, 5);
    }
    const bucketIdx = isNbfc ? 0 : 1;
    if (!lists[bucketIdx]) {
      lists[bucketIdx] = makeList(
        `list-${bucketIdx}`,
        isNbfc ? 'Vehicle NBFC Leaders' : 'Industrial Components',
        [],
        isNbfc ? 'Non Banking Financial Company (NBFC)' : 'Auto Components & Equipments',
      );
    }
    lists[bucketIdx].tickers.push(ticker);
  }

  const rows = buildCachedStockRows(peers, guidance, lists);
  assert.equal(rows.length, 1050);

  // Pagination page 42 of 42 at 25/page
  const lastPage = queryCachedStocks(rows, {
    filters: DEFAULT_CACHED_STOCK_FILTERS,
    sort: { column: 'stock', direction: 'asc' },
    page: 999, // clamps safely to last page
    pageSize: 25,
    nowMs,
  });
  assert.equal(lastPage.totalPages, 42);
  assert.equal(lastPage.page, 42);
  assert.equal(lastPage.pageRows.length, 25);
  assert.equal(lastPage.pageRows[0].ticker, 'STK1026');

  // Combined multi-column filter: NBFC + Vehicle + CMP 300..900 + MCap >= 3000 + Sep 2026 + 5+ guidance + 24h + picked
  const picked = new Set(['STK0030', 'STK0060', 'STK0090']);
  const filtered = queryCachedStocks(rows, {
    filters: {
      ...DEFAULT_CACHED_STOCK_FILTERS,
      picked: 'picked',
      basicIndustry: 'NBFC',
      peerGroup: 'Vehicle',
      cmpMin: '300',
      cmpMax: '900',
      marketCapMin: '3000',
      latestQuarter: 'Sep 2026',
      guidance: '5plus',
      fetchedRange: '24h',
    },
    sort: { column: 'marketCapCr', direction: 'desc' },
    selectedTickers: picked,
    page: 1,
    pageSize: 25,
    nowMs,
  });

  // STK0030 (300, 3000), STK0060 (600, 6000), STK0090 (900, 9000) all match every single filter!
  assert.deepEqual(
    filtered.pageRows.map((r) => r.ticker),
    ['STK0090', 'STK0060', 'STK0030'],
  );
  assert.equal(filtered.activeFilterCount, 8);
});
