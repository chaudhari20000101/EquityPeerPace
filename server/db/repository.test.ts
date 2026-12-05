import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, ManagementGuidance } from '../../src/types/financial.ts';
import { AdminAuthService } from '../adminAuth.ts';
import { SharedStockService } from '../stockService.ts';
import { createDbContext } from './index.ts';
import { WorkspaceRepository } from './repository.ts';

function makeMockPeer(ticker: string, currentPrice = 1000): CompanyPeerData {
  const emptyTable = { columns: ['Mar 2025'], rows: [] };
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} India Ltd`,
    latestPrice: currentPrice,
    dayChangePct: 1.5,
    currency: 'INR',
    weeklyPrices: [
      { date: '2025-03-28', timestamp: Date.parse('2025-03-28T00:00:00Z'), close: currentPrice },
    ],
    screener: {
      ticker,
      companyName: `${ticker} India Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 50000,
        currentPrice,
        high52W: currentPrice * 1.2,
        low52W: currentPrice * 0.8,
        stockPE: 30,
        bookValue: 200,
        dividendYieldPct: 0.5,
        rocePct: 24,
        roePct: 20,
        faceValue: 1,
      },
      quarters: emptyTable,
      profitLoss: emptyTable,
      balanceSheet: emptyTable,
      cashFlow: emptyTable,
      ratios: emptyTable,
      shareholdingQuarterly: emptyTable,
    },
    fetchedAt: '2026-11-01T10:00:00.000Z',
    fundamentalsFetchedAt: '2026-11-01T10:00:00.000Z',
    pricesFetchedAt: '2026-11-01T10:00:00.000Z',
    dataSource: 'live',
    priceHistoryStatus: 'live',
    priceSource: 'yahoo',
  };
}

function makeGuidance(
  ticker: string,
  entries: ManagementGuidance['entries'],
  extractedAt: string,
): ManagementGuidance {
  return {
    ticker,
    companyName: `${ticker} India Ltd`,
    horizonLabel: 'FY27E',
    targets: {
      salesGrowthPct: 20,
      opmPct: 15,
      netProfitGrowthPct: null,
      epsTarget: null,
    },
    entries,
    drivers: [],
    statements: [`Statement at ${extractedAt}`],
    sources: [{ title: 'Concall', url: 'https://example.com/concall' }],
    sourceSummary: `Summary ${extractedAt}`,
    extractedAt,
    aiFetchedAt: extractedAt,
  };
}

test('WorkspaceRepository preserves independent fundamentals and prices timestamps on partial updates', async () => {
  const ctx = await createDbContext({ url: ':memory:' });
  const repo = new WorkspaceRepository(ctx.db);

  const initial = makeMockPeer('TRENT', 5200);
  await repo.upsertStock(initial);

  // Update ONLY prices -> fundamentalsFetchedAt stays 2026-11-01
  const afterPrices = await repo.updateStockPrices('TRENT', {
    yahooSymbol: 'TRENT.NS',
    latestPrice: 5450,
    dayChangePct: 2.1,
    currency: 'INR',
    weeklyPrices: [
      ...initial.weeklyPrices,
      { date: '2026-11-20', timestamp: Date.parse('2026-11-20T00:00:00Z'), close: 5450 },
    ],
    priceSource: 'moneycontrol',
    fetchedAt: '2026-11-20T12:00:00.000Z',
  });

  assert.ok(afterPrices);
  assert.equal(afterPrices.latestPrice, 5450);
  assert.equal(afterPrices.weeklyPrices.length, 2);
  assert.equal(afterPrices.fundamentalsFetchedAt, '2026-11-01T10:00:00.000Z');
  assert.equal(afterPrices.pricesFetchedAt, '2026-11-20T12:00:00.000Z');
  assert.equal(afterPrices.priceSource, 'moneycontrol');

  // Update ONLY fundamentals -> weeklyPrices & pricesFetchedAt stay intact
  const updatedScreener = {
    ...initial.screener,
    topRatios: { ...initial.screener.topRatios, rocePct: 29.5 },
  };
  const afterFund = await repo.updateStockFundamentals('TRENT', updatedScreener, {
    fetchedAt: '2026-11-25T09:00:00.000Z',
  });

  assert.equal(afterFund.screener.topRatios.rocePct, 29.5);
  assert.equal(afterFund.weeklyPrices.length, 2);
  assert.equal(afterFund.fundamentalsFetchedAt, '2026-11-25T09:00:00.000Z');
  assert.equal(afterFund.pricesFetchedAt, '2026-11-20T12:00:00.000Z');

  // Recording a failed fetch attempt preserves all good data
  await repo.recordStockFetchError('TRENT', '429 Too Many Requests');
  const afterErr = await repo.getStock('TRENT');
  assert.ok(afterErr);
  assert.equal(afterErr.screener.topRatios.rocePct, 29.5);
  assert.equal(afterErr.weeklyPrices.length, 2);
  assert.equal(afterErr.lastFetchError, '429 Too Many Requests');
});

test('replaceAiGuidanceWithArchive preserves manual/document entries, archives prior AI snapshot, and restores cleanly', async () => {
  const ctx = await createDbContext({ url: ':memory:' });
  const repo = new WorkspaceRepository(ctx.db);

  const aiEntryV1 = {
    id: 'ai-1',
    metric: 'sales' as const,
    frequency: 'yearly' as const,
    periodLabel: 'FY27E',
    periodEndDate: '2027-03-31',
    valueType: 'growth_pct' as const,
    currentRange: { low: 20, mid: 22.5, high: 25 },
    isHistorical: false,
    derivedFromDriverIds: [],
    revisions: [],
    origin: 'ai_web' as const,
  };
  const manualEntry = {
    id: 'manual-1',
    metric: 'opm' as const,
    frequency: 'yearly' as const,
    periodLabel: 'FY27E',
    periodEndDate: '2027-03-31',
    valueType: 'margin_pct' as const,
    currentRange: { low: 14, mid: 14.5, high: 15 },
    guidanceBasis: 'estimated' as const,
    derivationBasis: 'Analyst derived from store ramp',
    isHistorical: false,
    derivedFromDriverIds: [],
    revisions: [],
    origin: 'manual' as const,
  };
  const docEntry = {
    id: 'doc-1',
    metric: 'capex' as const,
    frequency: 'yearly' as const,
    periodLabel: 'FY27E',
    periodEndDate: '2027-03-31',
    valueType: 'absolute_cr' as const,
    currentRange: { low: 400, mid: 450, high: 500 },
    isHistorical: false,
    derivedFromDriverIds: [],
    revisions: [],
    origin: 'document' as const,
  };

  await repo.saveGuidance(
    makeGuidance('TRENT', [aiEntryV1, manualEntry, docEntry], '2026-10-01T10:00:00.000Z'),
  );

  // Refetch AI guidance with updated V2 AI entry -> should replace ai-1, keep manual-1 & doc-1, archive ai-1
  const aiEntryV2 = {
    ...aiEntryV1,
    id: 'ai-2',
    currentRange: { low: 26, mid: 28, high: 30 },
  };
  const { guidance: merged, archivedSnapshot } = await repo.replaceAiGuidanceWithArchive(
    'TRENT',
    makeGuidance('TRENT', [aiEntryV2], '2026-11-28T10:00:00.000Z'),
  );

  assert.ok(archivedSnapshot, 'Previous AI guidance must be archived before replacing');
  assert.equal(archivedSnapshot.entries.length, 1);
  assert.equal(archivedSnapshot.entries[0].currentRange.mid, 22.5);

  const ids = merged.entries.map((e) => e.id).sort();
  assert.deepEqual(ids, ['ai-2', 'doc-1', 'manual-1']);
  assert.equal(merged.entries.find((e) => e.id === 'manual-1')?.origin, 'manual');
  assert.equal(merged.entries.find((e) => e.id === 'doc-1')?.origin, 'document');

  // Verify snapshot is persisted and restorable without losing manual/document entries
  const snaps = await repo.listGuidanceSnapshots('TRENT');
  assert.equal(snaps.length, 1);

  const restored = await repo.restoreGuidanceSnapshotById('TRENT', snaps[0].id);
  assert.ok(restored);
  assert.equal(restored.entries.find((e) => e.metric === 'sales')?.currentRange.mid, 22.5);
  assert.ok(restored.entries.some((e) => e.id === 'manual-1'));
  assert.ok(restored.entries.some((e) => e.id === 'doc-1'));
});

test('WorkspaceRepository persists peer lists (default public) and chart settings', async () => {
  const ctx = await createDbContext({ url: ':memory:' });
  const repo = new WorkspaceRepository(ctx.db);

  const pubList = await repo.upsertPeerList({
    name: 'Auto Ancillaries',
    tickers: ['TENNIND', 'SUNDRMFAST', 'CIEINDIA'],
  });
  assert.ok(pubList);
  assert.equal(pubList.visibility, 'public');

  const privList = await repo.upsertPeerList({
    name: 'Private Ideas',
    tickers: ['TRENT', 'V2RETAIL'],
    visibility: 'private',
    pinned: true,
  });
  assert.ok(privList);
  assert.equal(privList.visibility, 'private');

  const all = await repo.getAllPeerLists();
  assert.equal(all.length, 2);
  assert.equal(all[0].name, 'Private Ideas'); // Pinned sorted first

  await repo.saveChartSettings({
    panes: [
      { id: 'p1', metric: 'stock_price' },
      { id: 'p2', metric: 'q_sales' },
    ],
    timeframe: '5y',
    fairComparison: false,
    multiYAxis: true,
    reportingLagEnabled: true,
    showGuidanceOverlay: true,
  });
  const loadedSettings = await repo.getChartSettings();
  assert.ok(loadedSettings);
  assert.equal(loadedSettings.timeframe, '5y');
  assert.equal(loadedSettings.multiYAxis, true);
});

test('AdminAuthService supports one-time first-run bootstrap lock, scrypt login, env override, and Bearer tokens', async () => {
  const ctx = await createDbContext({ url: ':memory:' });
  const repo = new WorkspaceRepository(ctx.db);

  let envPasscode = '';
  const auth = new AdminAuthService(repo, {
    sessionSecret: 'test-secret-key-for-unit-tests',
    envPasscodeProvider: () => envPasscode,
  });

  assert.equal(await auth.getMode(), 'needs_bootstrap');

  // Short passcode rejected
  const tooShort = await auth.bootstrapAdmin('123');
  assert.equal(tooShort.ok, false);
  assert.equal(tooShort.status, 400);

  // First-run bootstrap succeeds and issues valid token
  const firstClaim = await auth.bootstrapAdmin('my-secure-admin-pass');
  assert.equal(firstClaim.ok, true);
  assert.equal(firstClaim.status, 201);
  assert.ok(firstClaim.token);
  assert.equal(auth.verifySessionToken(firstClaim.token), true);
  assert.equal(auth.verifySessionToken(`${firstClaim.token}tampered`), false);

  // Second bootstrap is locked (409)
  assert.equal(await auth.getMode(), 'claimed');
  const secondClaim = await auth.bootstrapAdmin('another-pass-attempt');
  assert.equal(secondClaim.ok, false);
  assert.equal(secondClaim.status, 409);

  // Login works with claimed password and rejects wrong password
  const badLogin = await auth.login('wrong-password');
  assert.equal(badLogin.ok, false);
  assert.equal(badLogin.status, 401);

  const goodLogin = await auth.login('my-secure-admin-pass');
  assert.equal(goodLogin.ok, true);
  assert.ok(goodLogin.token);
  assert.equal(auth.verifySessionToken(goodLogin.token), true);

  // Env passcode overrides claimed fallback hash
  envPasscode = 'env-secret-override';
  assert.equal(await auth.getMode(), 'env_passcode');
  assert.equal((await auth.login('my-secure-admin-pass')).ok, false);
  assert.equal((await auth.login('env-secret-override')).ok, true);
});

test('SharedStockService coalesces concurrent requests for the same key into one upstream call', async () => {
  const ctx = await createDbContext({ url: ':memory:' });
  const repo = new WorkspaceRepository(ctx.db);
  const service = new SharedStockService(repo);

  let upstreamCalls = 0;
  const runTask = () =>
    service.coalesce('fundamentals:TRENT', async () => {
      upstreamCalls++;
      await new Promise((r) => setTimeout(r, 30));
      return { ok: true, count: upstreamCalls };
    });

  const [r1, r2, r3] = await Promise.all([runTask(), runTask(), runTask()]);
  assert.equal(upstreamCalls, 1);
  assert.deepEqual(r1, r2);
  assert.deepEqual(r2, r3);
});

test('getAllStockSummaries projects lightweight summary fields without heavy blobs and getStocksByTickers hydrates full records', async () => {
  const ctx = await createDbContext({ url: ':memory:' });
  const repo = new WorkspaceRepository(ctx.db);

  const trent = makeMockPeer('TRENT', 5200);
  trent.screener.basicIndustry = 'Speciality Retail';
  trent.screener.quarters = {
    columns: ['Sep 2024', 'Dec 2024', 'Mar 2025'],
    rows: [
      {
        label: 'Sales',
        values: [3000, 3400, 3900],
        rawValues: ['3,000', '3,400', '3,900'],
        isStrong: false,
        isPercent: false,
      },
    ],
  };
  await repo.upsertStock(trent);
  await repo.upsertStock(makeMockPeer('DMART', 4100));

  const summaries = await repo.getAllStockSummaries();
  assert.equal(Object.keys(summaries).length, 2);
  assert.equal(summaries.TRENT.isSummaryOnly, true);
  assert.equal(summaries.TRENT.weeklyPrices.length, 0);
  assert.equal(summaries.TRENT.screener.basicIndustry, 'Speciality Retail');
  assert.equal(summaries.TRENT.screener.topRatios.marketCapCr, 50000);
  assert.deepEqual(summaries.TRENT.screener.quarters.columns, ['Mar 2025']);
  assert.equal(summaries.TRENT.screener.quarters.rows.length, 0);

  const fullBatch = await repo.getStocksByTickers(['trent', 'NONEXISTENT']);
  assert.deepEqual(Object.keys(fullBatch), ['TRENT']);
  assert.equal(fullBatch.TRENT.isSummaryOnly, undefined);
  assert.equal(fullBatch.TRENT.weeklyPrices.length, 1);
  assert.equal(fullBatch.TRENT.screener.quarters.rows.length, 1);
});
