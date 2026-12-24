import assert from 'node:assert/strict';
import test from 'node:test';
import type { FundamentalScreenerRow } from './fundamentalScreener.ts';
import type { GuidanceScreenerRow } from './guidanceScreener.ts';
import type { PeerListWithStats } from './peerListCatalog.ts';
import {
  generateFundamentalScreenerCsv,
  generateGuidanceScreenerCsv,
  generatePeerDirectoryCsv,
} from './screenerCsvExport.ts';

test('generateGuidanceScreenerCsv emits UTF-8 BOM, headers, and formula-escaped strings', () => {
  const rows: GuidanceScreenerRow[] = [
    {
      ticker: 'ALPHA',
      companyName: '=CMD|calc',
      cmp: 1200,
      marketCapCr: 15000,
      latestSalesDirection: 'raised',
      latestSalesGrowthLow: 20,
      latestSalesGrowthHigh: 24,
      netRevisionTrend: 'raised',
      evaluatedCount: 4,
      beatCount: 3,
      inRangeCount: 1,
      missedCount: 0,
      hitRatePct: 100,
      managementStyle: 'Conservative',
      aiFetchedAt: '2026-05-10T12:00:00Z',
      entryCount: 6,
    },
  ];
  const csv = generateGuidanceScreenerCsv(rows);
  assert.ok(csv.startsWith('\uFEFFTicker,Company,CMP (INR)'));
  assert.ok(csv.includes("ALPHA,'=CMD|calc,1200,15000"));
  assert.ok(csv.includes('2026-05-10'));
});

test('generateFundamentalScreenerCsv neutralizes formula cells and formats flags', () => {
  const rows: FundamentalScreenerRow[] = [
    {
      ticker: 'BETA',
      companyName: '@SUM(A1:A2)',
      industry: '+Retail',
      cmp: 540,
      dayChangePct: -1.4,
      marketCapCr: 8400,
      stockPE: 31.2,
      evToEbitda: 18.4,
      dividendYieldPct: 1.25,
      rocePct: 24.1,
      roePct: 19.5,
      opmPct: 17.8,
      salesCagr3Y: 22.4,
      patCagr3Y: 28.1,
      hasGuidance: true,
      hasNote: false,
    },
  ];
  const csv = generateFundamentalScreenerCsv(rows);
  assert.ok(csv.startsWith('\uFEFFTicker,Company,Industry'));
  assert.ok(csv.includes('EV/EBITDA,Dividend Yield (%),ROCE (%),ROE (%),OPM (%),3Y Sales CAGR (%),3Y PAT CAGR (%)'));
  assert.ok(csv.includes("BETA,'@SUM(A1:A2),'+Retail,540,-1.4,8400,31.2,18.4,1.25,24.1,19.5,17.8,22.4,28.1,Yes,No"));
});

test('generatePeerDirectoryCsv exports filtered watchlists safely', () => {
  const items: PeerListWithStats[] = [
    {
      list: {
        id: 'wl-1',
        name: '-Watchlist Danger',
        sectorTag: 'Retail',
        visibility: 'public',
        pinned: true,
        tickers: ['TRENT', 'VMART'],
        notes: '=2+2',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-05-11T00:00:00Z',
      },
      stats: {
        totalCount: 2,
        cachedCount: 2,
        missingCount: 0,
        cacheRatio: 1,
        status: 'ready',
      },
      latestStockFetchedAt: '2026-05-11T00:00:00Z',
      oldestStockFetchedAt: '2026-05-10T00:00:00Z',
      normalizedSectorKey: 'retail',
      normalizedSectorLabel: 'Retail',
      alphabetBucket: 'W',
      effectiveUpdatedAt: '2026-05-11T00:00:00Z',
    },
  ];
  const csv = generatePeerDirectoryCsv(items);
  assert.ok(csv.startsWith('\uFEFFWatchlist Name,Sector,Visibility'));
  assert.ok(csv.includes("'-Watchlist Danger,Retail,Public,Yes,2,2,ready,\"TRENT, VMART\",'=2+2,2026-05-11"));
});
