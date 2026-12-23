import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CompanyPeerData, ManagementGuidance, SavedPeerList } from '../types/financial.ts';
import {
  buildCachedStockRows,
  getLatestQuarterLabel,
  parseQuarterLabelTimestamp,
} from './cachedStocksModel.ts';

function makePeer(
  ticker: string,
  companyName: string,
  overrides: Partial<CompanyPeerData> = {},
): CompanyPeerData {
  return {
    ticker,
    companyName,
    exchange: 'NSE',
    sector: 'IT',
    color: '#2563eb',
    latestPrice: 1200,
    fetchedAt: '2026-04-01T10:00:00.000Z',
    priceHistory: [],
    screener: {
      basicIndustry: 'Software Services',
      topRatios: { marketCapCr: 50000 },
      quarters: {
        columns: ['Sep 2025', 'Dec 2025', 'Mar 2026'],
        rows: {},
      },
      annualPl: { columns: [], rows: {} },
      balanceSheet: { columns: [], rows: {} },
      cashFlow: { columns: [], rows: {} },
      ratios: { columns: [], rows: {} },
      shareholding: { columns: [], rows: {} },
    },
    ...overrides,
  } as CompanyPeerData;
}

function makeGuidance(ticker: string, entryCount: number): ManagementGuidance {
  return {
    ticker,
    companyName: ticker,
    horizonLabel: 'FY27E',
    targets: {
      salesGrowthPct: 12,
      opmPct: 22,
      netProfitGrowthPct: 15,
      epsTarget: null,
    },
    entries: Array.from({ length: entryCount }, (_, i) => ({
      id: `e-${i}`,
      metric: 'sales',
      frequency: 'yearly',
      periodLabel: `FY2${7 + i}E`,
      periodEndDate: `202${7 + i}-03-31`,
      valueType: 'growth_pct',
      isHistorical: false,
      guidanceBasis: 'direct',
      currentRange: { low: 10, high: 14, mid: 12 },
      derivedFromDriverIds: [],
      revisions: [],
    })),
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Test',
    extractedAt: '2026-04-01T00:00:00.000Z',
  };
}

function makeList(
  id: string,
  name: string,
  tickers: string[],
  overrides: Partial<SavedPeerList> = {},
): SavedPeerList {
  return {
    id,
    name,
    tickers,
    updatedAt: '2026-04-01T00:00:00.000Z',
    ...overrides,
  } as SavedPeerList;
}

describe('parseQuarterLabelTimestamp', () => {
  it('parses Screener quarter labels into chronological UTC month-end timestamps', () => {
    const dec25 = parseQuarterLabelTimestamp('Dec 2025');
    const mar26 = parseQuarterLabelTimestamp('Mar 2026 (TTM)');
    assert.equal(dec25, Date.UTC(2025, 11 + 1, 0));
    assert.equal(mar26, Date.UTC(2026, 2 + 1, 0));
    assert.ok(dec25 !== null && mar26 !== null && mar26 > dec25);
  });

  it('returns null for empty, dash, TTM, or unrecognized labels', () => {
    assert.equal(parseQuarterLabelTimestamp(''), null);
    assert.equal(parseQuarterLabelTimestamp('—'), null);
    assert.equal(parseQuarterLabelTimestamp('TTM'), null);
    assert.equal(parseQuarterLabelTimestamp('Q4 FY26'), null);
    assert.equal(parseQuarterLabelTimestamp('Foo 2026'), null);
  });
});

describe('getLatestQuarterLabel', () => {
  it('returns the final quarter column or an em-dash fallback', () => {
    assert.equal(getLatestQuarterLabel(makePeer('TCS', 'TCS Ltd')), 'Mar 2026');
    assert.equal(
      getLatestQuarterLabel(makePeer('INFY', 'Infosys', { screener: undefined })),
      '—',
    );
  });
});

describe('buildCachedStockRows', () => {
  it('dedupes lists by id, merges industries case-insensitively, and falls back to screener basicIndustry', () => {
    const cachedPeersByTicker: Record<string, CompanyPeerData> = {
      TCS: makePeer('TCS', 'TCS Ltd', { latestPrice: 3800 }),
      ORPHAN: makePeer('ORPHAN', 'Orphan Corp', {
        latestPrice: Number.NaN,
        fetchedAt: 'not-a-date',
        screener: {
          basicIndustry: 'Specialty Chemicals',
          topRatios: { marketCapCr: Number.POSITIVE_INFINITY },
          quarters: { columns: ['Dec 2025'], rows: {} },
        } as CompanyPeerData['screener'],
      }),
    };

    const savedLists = [
      makeList('list-1', 'IT Leaders', ['tcs', '  '], {
        sectorTag: 'IT - Software',
      }),
    ];
    const publicLists = [
      // Duplicate id should be ignored so group/industry isn't processed twice
      makeList('list-1', 'Duplicate Name', ['TCS'], { sectorTag: 'Duplicate Industry' }),
      // Different casing on same industry should deduplicate
      makeList('list-2', 'Large Cap Tech', ['TCS'], {
        sourceIndustryName: 'it - software',
      }),
      makeList('list-3', 'Export Plays', ['TCS'], {
        sectorTag: 'Digital Services',
      }),
    ];

    const rows = buildCachedStockRows(
      cachedPeersByTicker,
      { TCS: makeGuidance('TCS', 2) },
      savedLists,
      publicLists,
    );

    const tcs = rows.find((r) => r.ticker === 'TCS');
    assert.ok(tcs);
    assert.deepEqual(tcs.peerGroups, ['IT Leaders', 'Large Cap Tech', 'Export Plays']);
    assert.equal(tcs.peerGroup, 'IT Leaders, Large Cap Tech, Export Plays');
    assert.deepEqual(tcs.basicIndustries, ['IT - Software', 'Digital Services']);
    assert.equal(tcs.basicIndustry, 'IT - Software, Digital Services');
    assert.equal(tcs.cmp, 3800);
    assert.equal(tcs.marketCapCr, 50000);
    assert.equal(tcs.latestQuarterLabel, 'Mar 2026');
    assert.equal(tcs.latestQuarterTimestamp, Date.UTC(2026, 3, 0));
    assert.equal(tcs.guidanceCount, 2);
    assert.equal(tcs.fetchedAtTimestamp, Date.parse('2026-04-01T10:00:00.000Z'));

    const orphan = rows.find((r) => r.ticker === 'ORPHAN');
    assert.ok(orphan);
    assert.deepEqual(orphan.peerGroups, []);
    assert.deepEqual(orphan.basicIndustries, ['Specialty Chemicals']);
    assert.equal(orphan.cmp, null);
    assert.equal(orphan.marketCapCr, null);
    assert.equal(orphan.guidanceCount, 0);
    assert.equal(orphan.fetchedAtTimestamp, null);
  });
});
