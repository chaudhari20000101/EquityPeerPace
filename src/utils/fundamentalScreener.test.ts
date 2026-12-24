import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompanyPeerData } from '../types/financial.ts';
import {
  areAllPageRowsSelected,
  buildDefaultBasketName,
  buildFundamentalIndustryOptions,
  buildFundamentalScreenerRows,
  computeFundamentalScreenerSummary,
  countActiveCustomFilters,
  filterAndSortFundamentalScreenerRows,
  paginateFundamentalRows,
  parseOptionalFilterNumber,
  togglePageSelection,
  toggleSelectedTicker,
} from './fundamentalScreener.ts';

function makeStubPeer(overrides: Partial<CompanyPeerData> & {
  ticker: string;
  companyName: string;
  industry?: string | null;
  marketCapCr?: number | null;
  stockPE?: number | null;
  rocePct?: number | null;
  roePct?: number | null;
  currentPrice?: number | null;
}): CompanyPeerData {
  return {
    ticker: overrides.ticker,
    companyName: overrides.companyName,
    exchange: 'NSE',
    yahooSymbol: `${overrides.ticker}.NS`,
    latestPrice: overrides.latestPrice ?? overrides.currentPrice ?? null,
    dayChangePct: overrides.dayChangePct ?? null,
    weeklyPrices: [],
    priceHistoryStatus: 'unavailable',
    screener: {
      basicIndustry: overrides.industry ?? undefined,
      topRatios: {
        marketCapCr: overrides.marketCapCr ?? null,
        currentPrice: overrides.currentPrice ?? null,
        high52W: null,
        low52W: null,
        stockPE: overrides.stockPE ?? null,
        bookValue: null,
        dividendYieldPct: null,
        rocePct: overrides.rocePct ?? null,
        roePct: overrides.roePct ?? null,
        faceValue: null,
      },
      quarterly: [],
      profitLoss: [],
      balanceSheet: [],
      cashFlow: [],
      ratios: [],
      shareholding: [],
    },
    fetchedAt: '2026-12-01T00:00:00.000Z',
  } as unknown as CompanyPeerData;
}

const SAMPLE_CACHE: Record<string, CompanyPeerData> = {
  ALPHA: makeStubPeer({
    ticker: 'ALPHA',
    companyName: 'Alpha Retail Ltd',
    industry: 'Speciality Retail',
    latestPrice: 1200,
    dayChangePct: 2.4,
    marketCapCr: 85000,
    stockPE: 48,
    rocePct: 24.5,
    roePct: 20.1,
  }),
  BETA: makeStubPeer({
    ticker: 'BETA',
    companyName: 'Beta Bank Ltd',
    industry: 'Private Sector Bank',
    latestPrice: 450,
    dayChangePct: -1.2,
    marketCapCr: 150000,
    stockPE: 16.5,
    rocePct: 7.2,
    roePct: 15.8,
  }),
  GAMMA: makeStubPeer({
    ticker: 'GAMMA',
    companyName: 'Gamma Chemicals Ltd',
    industry: 'Specialty Chemicals',
    latestPrice: null,
    currentPrice: 310,
    dayChangePct: 0.5,
    marketCapCr: 4200,
    stockPE: 21.0,
    rocePct: 19.0,
    roePct: 16.4,
  }),
  DELTA: makeStubPeer({
    ticker: 'DELTA',
    companyName: 'Delta Loss Ltd',
    industry: 'Telecom Services',
    latestPrice: 95,
    dayChangePct: null,
    marketCapCr: 2000,
    stockPE: -12,
    rocePct: null,
    roePct: null,
  }),
};

test('buildFundamentalScreenerRows extracts summary metrics and guidance/note flags', () => {
  const rows = buildFundamentalScreenerRows(SAMPLE_CACHE, {
    guidedTickers: new Set(['ALPHA', 'GAMMA']),
    notes: {
      BETA: {
        ticker: 'BETA',
        stance: 'Bullish',
        conviction: 'High',
        targetBuyPrice: null,
        targetExitPrice: null,
        thesis: 'Strong CASA franchise',
        catalysts: '',
        risks: '',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    },
  });

  assert.equal(rows.length, 4);
  const byTicker = Object.fromEntries(rows.map((r) => [r.ticker, r]));
  assert.equal(byTicker.ALPHA.hasGuidance, true);
  assert.equal(byTicker.ALPHA.hasNote, false);
  assert.equal(byTicker.BETA.hasNote, true);
  assert.equal(byTicker.GAMMA.cmp, 310);
});

test('computeFundamentalScreenerSummary counts filters accurately', () => {
  const rows = buildFundamentalScreenerRows(SAMPLE_CACHE, {
    guidedTickers: new Set(['ALPHA']),
    notes: {},
  });
  const summary = computeFundamentalScreenerSummary(rows);
  assert.equal(summary.totalStocks, 4);
  assert.equal(summary.highRoceCount, 2); // ALPHA, GAMMA
  assert.equal(summary.lowPeCount, 2); // BETA (16.5), GAMMA (21) — ignores negative DELTA
  assert.equal(summary.largeCapCount, 2); // ALPHA, BETA
  assert.equal(summary.withGuidanceCount, 1);
});

test('filterAndSortFundamentalScreenerRows supports filters, search, and null-last sorting', () => {
  const rows = buildFundamentalScreenerRows(SAMPLE_CACHE, {
    guidedTickers: new Set(['ALPHA']),
  });

  const highRoce = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'high_roce',
    sort: 'roce',
  });
  assert.deepEqual(highRoce.map((r) => r.ticker), ['ALPHA', 'GAMMA']);

  const peAsc = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'all',
    sort: 'pe_asc',
  });
  // Negative/missing PE must sink to the bottom
  assert.deepEqual(peAsc.map((r) => r.ticker), ['BETA', 'GAMMA', 'ALPHA', 'DELTA']);

  const roceDesc = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'all',
    sort: 'roce',
  });
  assert.equal(roceDesc[roceDesc.length - 1].ticker, 'DELTA');

  const retailSearch = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'all',
    sort: 'mcap',
    search: 'speciality',
  });
  assert.deepEqual(retailSearch.map((r) => r.ticker), ['ALPHA']);
});

test('paginateFundamentalRows slices and clamps out-of-range page numbers', () => {
  const rows = buildFundamentalScreenerRows(SAMPLE_CACHE);
  const p1 = paginateFundamentalRows(rows, 1, 2);
  assert.equal(p1.items.length, 2);
  assert.equal(p1.totalPages, 2);
  assert.equal(p1.startIndex, 0);
  assert.equal(p1.endIndex, 2);

  const clamped = paginateFundamentalRows(rows, 99, 2);
  assert.equal(clamped.currentPage, 2);
  assert.equal(clamped.items.length, 2);
});

test('multi-select helpers toggle single rows and current page without mutating other pages', () => {
  const page1 = [{ ticker: 'ALPHA' }, { ticker: 'BETA' }];
  const page2 = [{ ticker: 'GAMMA' }, { ticker: 'DELTA' }];

  let selected = new Set<string>();
  selected = toggleSelectedTicker(selected, 'ALPHA');
  assert.equal(selected.has('ALPHA'), true);
  assert.equal(areAllPageRowsSelected(selected, page1), false);

  // Toggling page1 selects remaining items on page1 while keeping existing selection
  selected = togglePageSelection(selected, page1);
  assert.deepEqual([...selected].sort(), ['ALPHA', 'BETA']);
  assert.equal(areAllPageRowsSelected(selected, page1), true);

  // Select a row on page2, then deselect page1 — page2 selection must remain intact
  selected = toggleSelectedTicker(selected, 'GAMMA');
  selected = togglePageSelection(selected, page1);
  assert.deepEqual([...selected], ['GAMMA']);
  assert.equal(areAllPageRowsSelected(selected, page1), false);
  assert.equal(areAllPageRowsSelected(selected, []), false);

  // Toggle single row off
  selected = toggleSelectedTicker(selected, 'GAMMA');
  assert.equal(selected.size, 0);

  // Verify empty page toggle returns a copy without crashing
  assert.equal(togglePageSelection(new Set(['ALPHA']), []).has('ALPHA'), true);
  assert.equal(areAllPageRowsSelected(new Set(['ALPHA']), page2), false);
});

test('buildDefaultBasketName prefers active search query, then industry, and formats filter names', () => {
  assert.equal(buildDefaultBasketName('high_roce', 4), 'High RoCE ≥15% (4)');
  assert.equal(buildDefaultBasketName('low_pe', 3), 'Value P/E ≤25x (3)');
  assert.equal(buildDefaultBasketName('all', 2, '  banks  ', 'Private Sector Bank'), 'banks Screen (2)');
  assert.equal(buildDefaultBasketName('high_roce', 3, '', 'Specialty Chemicals'), 'Specialty Chemicals (3)');
  assert.equal(buildDefaultBasketName('all', 5), 'Custom Screen (5)');
});

test('buildFundamentalIndustryOptions returns sorted unique industries with counts', () => {
  const extraCache: Record<string, CompanyPeerData> = {
    ...SAMPLE_CACHE,
    EPSILON: makeStubPeer({
      ticker: 'EPSILON',
      companyName: 'Epsilon Bank Ltd',
      industry: 'Private Sector Bank',
      marketCapCr: 60000,
    }),
  };
  const options = buildFundamentalIndustryOptions(buildFundamentalScreenerRows(extraCache));
  assert.deepEqual(options, [
    { industry: 'Private Sector Bank', count: 2 },
    { industry: 'Speciality Retail', count: 1 },
    { industry: 'Specialty Chemicals', count: 1 },
    { industry: 'Telecom Services', count: 1 },
  ]);
});

test('custom numeric and industry filters combine cleanly and exclude nulls or negative P/E', () => {
  const rows = buildFundamentalScreenerRows(SAMPLE_CACHE);

  assert.equal(parseOptionalFilterNumber(''), null);
  assert.equal(parseOptionalFilterNumber('   '), null);
  assert.equal(parseOptionalFilterNumber('abc'), null);
  assert.equal(parseOptionalFilterNumber('18.5'), 18.5);
  assert.equal(countActiveCustomFilters({}), 0);
  assert.equal(
    countActiveCustomFilters({ industry: 'Speciality Retail', minRoce: 15, maxPe: null }),
    2,
  );

  const byIndustry = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'all',
    sort: 'mcap',
    custom: { industry: 'Specialty Chemicals' },
  });
  assert.deepEqual(byIndustry.map((r) => r.ticker), ['GAMMA']);

  const qualityValue = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'all',
    sort: 'roce',
    custom: { minRoce: 18, minRoe: 16, maxPe: 25, minMcapCr: 4000 },
  });
  assert.deepEqual(qualityValue.map((r) => r.ticker), ['GAMMA']);

  const maxPeOnly = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'all',
    sort: 'pe_asc',
    custom: { maxPe: 30 },
  });
  // Excludes ALPHA (48) and DELTA (-12)
  assert.deepEqual(maxPeOnly.map((r) => r.ticker), ['BETA', 'GAMMA']);
});

test('extracts, filters, and sorts OPM, EV/EBITDA, Div Yield, and 3Y Sales/PAT CAGR safely', () => {
  const mkTable = (columns: string[], rows: Array<[string, number[]]>) => ({
    columns,
    rows: rows.map(([label, values]) => ({
      label,
      values,
      rawValues: values.map(String),
      isStrong: false,
      isPercent: label.includes('%'),
    })),
  });

  const richCache: Record<string, CompanyPeerData> = {
    COMPOUNDER: {
      ...makeStubPeer({
        ticker: 'COMPOUNDER',
        companyName: 'Compounder Ltd',
        marketCapCr: 10000,
        stockPE: 30,
        rocePct: 26,
        roePct: 22,
      }),
      screener: {
        ticker: 'COMPOUNDER',
        companyName: 'Compounder Ltd',
        sourceType: 'consolidated',
        screenerUrl: 'https://www.screener.in/company/COMPOUNDER/',
        topRatios: {
          marketCapCr: 10000,
          currentPrice: 1000,
          high52W: null,
          low52W: null,
          stockPE: 30,
          bookValue: 100,
          dividendYieldPct: 1.8,
          rocePct: 26,
          roePct: 22,
          faceValue: 1,
        },
        quarters: mkTable(['Dec 2024', 'Mar 2025'], [['Sales +', [250, 300]], ['Operating Profit', [60, 72]]]),
        profitLoss: mkTable(
          ['Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'TTM'],
          [
            ['Sales +', [1000, 1200, 1450, 1728, 1900]], // 3Y CAGR: (1728/1000)^(1/3)-1 = 20.0%
            ['Operating Profit', [200, 260, 350, 420, 500]],
            ['OPM %', [20, 21.7, 24.1, 24.3, 26.3]],
            ['Net Profit +', [100, 130, 165, 216, 240]], // 3Y CAGR: (216/100)^(1/3)-1 = 29.3%
          ],
        ),
        balanceSheet: mkTable(['Mar 2025'], [['Borrowings +', [500]]]), // EV = 10500, EV/EBITDA = 21.0
        cashFlow: mkTable([], []),
        ratios: mkTable([], []),
        shareholdingQuarterly: mkTable([], []),
      },
    },
    BANKCO: {
      ...makeStubPeer({
        ticker: 'BANKCO',
        companyName: 'Bank Co Ltd',
        marketCapCr: 50000,
        stockPE: 14,
        rocePct: 7,
        roePct: 16,
      }),
      screener: {
        ticker: 'BANKCO',
        companyName: 'Bank Co Ltd',
        sourceType: 'consolidated',
        screenerUrl: 'https://www.screener.in/company/BANKCO/',
        topRatios: {
          marketCapCr: 50000,
          currentPrice: 500,
          high52W: null,
          low52W: null,
          stockPE: 14,
          bookValue: 200,
          dividendYieldPct: 2.5,
          rocePct: 7,
          roePct: 16,
          faceValue: 2,
        },
        quarters: mkTable(['Dec 2024', 'Mar 2025'], [['Financing Profit', [900, 950]]]),
        profitLoss: mkTable(
          ['Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025'],
          [
            ['Revenue', [1000, 1100, 1210, 1331]], // 10.0%
            ['Financing Margin %', [18, 18.5, 19, 19.5]],
            ['Net Profit', [200, 220, 242, 266.2]], // 10.0%
          ],
        ),
        balanceSheet: mkTable(['Mar 2025'], [['Deposits', [100000]]]),
        cashFlow: mkTable([], []),
        ratios: mkTable([], []),
        shareholdingQuarterly: mkTable([], []),
      },
    },
  };

  const rows = buildFundamentalScreenerRows(richCache);
  const byTicker = Object.fromEntries(rows.map((r) => [r.ticker, r]));

  assert.equal(byTicker.COMPOUNDER.opmPct, 26.3);
  assert.equal(byTicker.COMPOUNDER.salesCagr3Y, 20.0);
  assert.equal(byTicker.COMPOUNDER.patCagr3Y, 29.3);
  assert.equal(byTicker.COMPOUNDER.evToEbitda, 21.0);
  assert.equal(byTicker.COMPOUNDER.dividendYieldPct, 1.8);

  // Bank/NBFC must keep EV/EBITDA null
  assert.equal(byTicker.BANKCO.evToEbitda, null);
  assert.equal(byTicker.BANKCO.salesCagr3Y, 10.0);
  assert.equal(byTicker.BANKCO.patCagr3Y, 10.0);

  const highGrowth = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'all',
    sort: 'sales_cagr_3y',
    custom: { minOpm: 20, maxEvEbitda: 25, minSalesCagr3Y: 15 },
  });
  assert.deepEqual(highGrowth.map((r) => r.ticker), ['COMPOUNDER']);

  const byDiv = filterAndSortFundamentalScreenerRows(rows, {
    filter: 'all',
    sort: 'div_yield',
    custom: { minDivYield: 2 },
  });
  assert.deepEqual(byDiv.map((r) => r.ticker), ['BANKCO']);
});
