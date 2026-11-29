import test from 'node:test';
import assert from 'node:assert/strict';
import type { ScreenerMarketCompany, ScreenerMarketIndustry } from '../types/financial.ts';
import {
  filterAndSortMarketCompanies,
  filterAndSortMarketIndustries,
  getActiveRangeFilterChips,
  getNextCompanySort,
  type MarketCompanyFilters,
} from './screenerMarketFilter.ts';

const SAMPLE_COMPANIES: ScreenerMarketCompany[] = [
  {
    name: 'Bajaj Auto',
    ticker: 'BAJAJ-AUTO',
    screenerPath: '/company/BAJAJ-AUTO/consolidated/',
    screenerUrl: 'https://www.screener.in/company/BAJAJ-AUTO/consolidated/',
    isConsolidated: true,
    isBseNumericCode: false,
    cmp: 10485,
    pe: 22.0,
    marketCapCr: 288132,
    divYieldPct: 1.9,
    npQtrCr: 3384,
    qtrProfitVarPct: 18.5,
    salesQtrCr: 25126,
    qtrSalesVarPct: 60.0,
    rocePct: 28.0,
  },
  {
    name: 'Eicher Motors',
    ticker: 'EICHERMOT',
    screenerPath: '/company/EICHERMOT/consolidated/',
    screenerUrl: 'https://www.screener.in/company/EICHERMOT/consolidated/',
    isConsolidated: true,
    isBseNumericCode: false,
    cmp: 8004,
    pe: 36.5,
    marketCapCr: 219734,
    divYieldPct: 0.7,
    npQtrCr: 1573,
    qtrProfitVarPct: 24.0,
    salesQtrCr: 7422,
    qtrSalesVarPct: 20.0,
    rocePct: 31.0,
  },
  {
    name: 'Ola Electric',
    ticker: 'OLAELEC',
    screenerPath: '/company/OLAELEC/consolidated/',
    screenerUrl: 'https://www.screener.in/company/OLAELEC/consolidated/',
    isConsolidated: true,
    isBseNumericCode: false,
    cmp: 32,
    pe: null,
    marketCapCr: 16016,
    divYieldPct: 0,
    npQtrCr: -362,
    qtrProfitVarPct: null,
    salesQtrCr: 421,
    qtrSalesVarPct: -39.0,
    rocePct: -20.0,
  },
  {
    name: 'Micro BSE Auto',
    ticker: '544563',
    screenerPath: '/company/544563/',
    screenerUrl: 'https://www.screener.in/company/544563/',
    isConsolidated: false,
    isBseNumericCode: true,
    cmp: 110,
    pe: 15.0,
    marketCapCr: 250,
    divYieldPct: 0,
    npQtrCr: 5,
    qtrProfitVarPct: 10.0,
    salesQtrCr: 45,
    qtrSalesVarPct: 12.0,
    rocePct: 14.0,
  },
];

const BASE_FILTERS: MarketCompanyFilters = {
  query: '',
  nseOnly: false,
  minMcapPreset: 0,
  ranges: {},
};

test('filterAndSortMarketCompanies sorts numeric columns with nulls always last', () => {
  const byPeAsc = filterAndSortMarketCompanies(SAMPLE_COMPANIES, BASE_FILTERS, {
    column: 'pe',
    direction: 'asc',
  });
  assert.deepEqual(
    byPeAsc.map((c) => c.ticker),
    ['544563', 'BAJAJ-AUTO', 'EICHERMOT', 'OLAELEC'],
  );

  const byPeDesc = filterAndSortMarketCompanies(SAMPLE_COMPANIES, BASE_FILTERS, {
    column: 'pe',
    direction: 'desc',
  });
  assert.deepEqual(
    byPeDesc.map((c) => c.ticker),
    ['EICHERMOT', 'BAJAJ-AUTO', '544563', 'OLAELEC'],
  );

  const byNameAsc = filterAndSortMarketCompanies(SAMPLE_COMPANIES, BASE_FILTERS, {
    column: 'name',
    direction: 'asc',
  });
  assert.deepEqual(
    byNameAsc.map((c) => c.ticker),
    ['BAJAJ-AUTO', 'EICHERMOT', '544563', 'OLAELEC'],
  );
});

test('filterAndSortMarketCompanies applies multi-column min/max numeric range filters accurately', () => {
  const filtered = filterAndSortMarketCompanies(
    SAMPLE_COMPANIES,
    {
      query: '',
      nseOnly: true,
      minMcapPreset: 0,
      ranges: {
        pe: { max: '30' },
        rocePct: { min: '25' },
        qtrSalesVarPct: { min: '15' },
      },
    },
    { column: 'rocePct', direction: 'desc' },
  );

  assert.deepEqual(
    filtered.map((c) => c.ticker),
    ['BAJAJ-AUTO'],
  );

  // Supports negative bounds (e.g. loss-making / shrinking companies)
  const negativeGrowth = filterAndSortMarketCompanies(
    SAMPLE_COMPANIES,
    {
      ...BASE_FILTERS,
      ranges: { qtrSalesVarPct: { max: '0' } },
    },
    null,
  );
  assert.deepEqual(
    negativeGrowth.map((c) => c.ticker),
    ['OLAELEC'],
  );

  const chips = getActiveRangeFilterChips({
    pe: { min: '10', max: '35' },
    rocePct: { min: '18' },
    cmp: { max: '5000' },
  });
  assert.deepEqual(
    chips.map((c) => c.label),
    ['CMP ≤ 5000', 'P/E: 10–35', 'ROCE % ≥ 18%'],
  );
});

test('getNextCompanySort cycles desc -> asc -> null for numbers and asc -> desc -> null for text', () => {
  const s1 = getNextCompanySort(null, 'rocePct');
  assert.deepEqual(s1, { column: 'rocePct', direction: 'desc' });
  const s2 = getNextCompanySort(s1, 'rocePct');
  assert.deepEqual(s2, { column: 'rocePct', direction: 'asc' });
  const s3 = getNextCompanySort(s2, 'rocePct');
  assert.equal(s3, null);

  const n1 = getNextCompanySort(null, 'name');
  assert.deepEqual(n1, { column: 'name', direction: 'asc' });
  const n2 = getNextCompanySort(n1, 'name');
  assert.deepEqual(n2, { column: 'name', direction: 'desc' });
  const n3 = getNextCompanySort(n2, 'name');
  assert.equal(n3, null);
});

test('filterAndSortMarketIndustries filters and sorts industries cleanly with nulls last', () => {
  const industries: ScreenerMarketIndustry[] = [
    {
      path: '/market/a/',
      url: 'https://www.screener.in/market/a/',
      name: 'Auto Components',
      companyCount: 130,
      totalMarketCapCr: 1288299,
      medianMarketCapCr: 1200,
      medianPe: 27,
      salesGrowthPct: 14,
      opmPct: 12,
      rocePct: 19,
      return1yPct: 10,
    },
    {
      path: '/market/b/',
      url: 'https://www.screener.in/market/b/',
      name: '2/3 Wheelers',
      companyCount: 9,
      totalMarketCapCr: 931221,
      medianMarketCapCr: 74991,
      medianPe: 29,
      salesGrowthPct: 34,
      opmPct: 16,
      rocePct: 22,
      return1yPct: 13,
    },
    {
      path: '/market/c/',
      url: 'https://www.screener.in/market/c/',
      name: 'Animal Feed',
      companyCount: 6,
      totalMarketCapCr: 22546,
      medianMarketCapCr: 1200,
      medianPe: null,
      salesGrowthPct: 8,
      opmPct: 9,
      rocePct: 21,
      return1yPct: 5,
    },
  ];

  const byRoceDesc = filterAndSortMarketIndustries(industries, '', 'rocePct', 'desc');
  assert.deepEqual(
    byRoceDesc.map((i) => i.name),
    ['2/3 Wheelers', 'Animal Feed', 'Auto Components'],
  );

  const byPeAsc = filterAndSortMarketIndustries(industries, '', 'medianPe', 'asc');
  assert.deepEqual(
    byPeAsc.map((i) => i.name),
    ['Auto Components', '2/3 Wheelers', 'Animal Feed'],
  );
});
