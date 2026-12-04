import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Request } from 'express';
import type { CompanyPeerData } from '../../src/types/financial.ts';
import { createDbContext } from '../db/index.ts';
import { WorkspaceRepository } from '../db/repository.ts';
import { AdminAuthService } from '../adminAuth.ts';
import { SharedStockService } from '../stockService.ts';
import { resolveStdioAccessContext, verifyMcpHttpRequest, type McpAccessContext } from './auth.ts';
import { MCP_TOOL_CATALOG_SUMMARY, createEquityPeerPaceMcpServer } from './createMcpServer.ts';

function buildMockPeer(ticker: string, companyName: string, basePrice: number, baseSales: number): CompanyPeerData {
  const startMs = Date.UTC(2023, 0, 6);
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const weeklyPrices = Array.from({ length: 120 }, (_, i) => {
    const ts = startMs + i * weekMs;
    const d = new Date(ts);
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
    const close = Math.round((basePrice + i * (ticker === 'TRENT' ? 12 : 4) + Math.sin(i / 4) * 15) * 100) / 100;
    return { date, timestamp: ts, close };
  });

  const qCols = ['Mar 2023', 'Jun 2023', 'Sep 2023', 'Dec 2023', 'Mar 2024', 'Jun 2024', 'Sep 2024', 'Dec 2024'];
  const yCols = ['Mar 2022', 'Mar 2023', 'Mar 2024'];

  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName,
    latestPrice: weeklyPrices[weeklyPrices.length - 1].close,
    dayChangePct: 1.4,
    currency: 'INR',
    weeklyPrices,
    fetchedAt: '2026-12-01T10:00:00.000Z',
    fundamentalsFetchedAt: '2026-12-01T10:00:00.000Z',
    pricesFetchedAt: '2026-12-01T10:00:00.000Z',
    dataSource: 'live',
    priceHistoryStatus: 'live',
    priceSource: 'yahoo',
    screener: {
      ticker,
      companyName,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: baseSales * 15,
        currentPrice: weeklyPrices[weeklyPrices.length - 1].close,
        high52W: weeklyPrices[weeklyPrices.length - 1].close * 1.15,
        low52W: basePrice * 0.9,
        stockPE: ticker === 'TRENT' ? 95 : 48,
        bookValue: 220,
        dividendYieldPct: 0.2,
        rocePct: ticker === 'TRENT' ? 31.5 : 18.2,
        roePct: ticker === 'TRENT' ? 28.4 : 15.6,
        faceValue: 1,
      },
      quarters: {
        columns: qCols,
        rows: [
          {
            label: 'Sales',
            values: qCols.map((_, idx) => baseSales + idx * 120),
            rawValues: qCols.map((_, idx) => String(baseSales + idx * 120)),
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'Operating Profit',
            values: qCols.map((_, idx) => Math.round((baseSales + idx * 120) * 0.16)),
            rawValues: qCols.map((_, idx) => String(Math.round((baseSales + idx * 120) * 0.16))),
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: qCols.map(() => (ticker === 'TRENT' ? 16 : 12)),
            rawValues: qCols.map(() => (ticker === 'TRENT' ? '16%' : '12%')),
            isStrong: false,
            isPercent: true,
          },
          {
            label: 'Profit before tax',
            values: qCols.map((_, idx) => Math.round((baseSales + idx * 120) * 0.12)),
            rawValues: qCols.map((_, idx) => String(Math.round((baseSales + idx * 120) * 0.12))),
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'Net Profit',
            values: qCols.map((_, idx) => Math.round((baseSales + idx * 120) * 0.09)),
            rawValues: qCols.map((_, idx) => String(Math.round((baseSales + idx * 120) * 0.09))),
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'EPS in Rs',
            values: qCols.map((_, idx) => 8 + idx * 1.5),
            rawValues: qCols.map((_, idx) => String(8 + idx * 1.5)),
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      profitLoss: {
        columns: yCols,
        rows: [
          {
            label: 'Sales',
            values: [baseSales * 3.2, baseSales * 3.8, baseSales * 4.5],
            rawValues: ['1', '2', '3'],
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: [14, 15, 16],
            rawValues: ['14%', '15%', '16%'],
            isStrong: false,
            isPercent: true,
          },
          {
            label: 'Net Profit',
            values: [baseSales * 0.25, baseSales * 0.32, baseSales * 0.4],
            rawValues: ['1', '2', '3'],
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'EPS in Rs',
            values: [28, 36, 46],
            rawValues: ['28', '36', '46'],
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      balanceSheet: {
        columns: yCols,
        rows: [
          { label: 'Equity Capital', values: [35, 35, 35], rawValues: ['35', '35', '35'], isStrong: false, isPercent: false },
          { label: 'Reserves', values: [2200, 2800, 3600], rawValues: ['2200', '2800', '3600'], isStrong: false, isPercent: false },
          { label: 'Borrowings', values: [400, 450, 500], rawValues: ['400', '450', '500'], isStrong: false, isPercent: false },
        ],
      },
      cashFlow: {
        columns: yCols,
        rows: [
          { label: 'Cash from Operating Activity', values: [500, 680, 920], rawValues: ['500', '680', '920'], isStrong: false, isPercent: false },
          { label: 'Net Cash Flow', values: [80, 110, 140], rawValues: ['80', '110', '140'], isStrong: true, isPercent: false },
        ],
      },
      ratios: {
        columns: yCols,
        rows: [
          { label: 'Inventory Days', values: [54, 52, 49], rawValues: ['54', '52', '49'], isStrong: false, isPercent: false },
          { label: 'ROCE %', values: [24, 28, 31], rawValues: ['24%', '28%', '31%'], isStrong: false, isPercent: true },
        ],
      },
      shareholdingQuarterly: {
        columns: qCols.slice(-4),
        rows: [
          { label: 'Promoters', values: [37, 37, 37, 37], rawValues: ['37%', '37%', '37%', '37%'], isStrong: false, isPercent: true },
          { label: 'FIIs', values: [24, 25, 26, 27], rawValues: ['24%', '25%', '26%', '27%'], isStrong: false, isPercent: true },
          { label: 'DIIs', values: [15, 15, 16, 16], rawValues: ['15%', '15%', '16%', '16%'], isStrong: false, isPercent: true },
          { label: 'Public', values: [24, 23, 21, 20], rawValues: ['24%', '23%', '21%', '20%'], isStrong: false, isPercent: true },
        ],
      },
    },
  };
}

async function createConnectedTestHarness(access: McpAccessContext) {
  const dbCtx = await createDbContext({
    url: ':memory:',
    authToken: '',
  });
  const repo = new WorkspaceRepository(dbCtx.db);
  const stockService = new SharedStockService(repo);

  await repo.upsertStock(buildMockPeer('TRENT', 'Trent Ltd', 2000, 3200));
  await repo.upsertStock(buildMockPeer('VMART', 'V-Mart Retail Ltd', 700, 850));

  await repo.saveMarketDirectory({
    industries: [
      {
        path: '/market/IN02/IN0206/IN020601/IN020601001/',
        url: 'https://www.screener.in/market/IN02/IN0206/IN020601/IN020601001/',
        name: 'Speciality Retail',
        companyCount: 28,
        totalMarketCapCr: 250000,
        medianMarketCapCr: 4500,
        medianPe: 54,
        salesGrowthPct: 22.5,
        opmPct: 14.2,
        rocePct: 19.8,
        return1yPct: 35.1,
      },
    ],
    fetchedAt: '2026-12-01T10:00:00.000Z',
  });

  await repo.saveMarketIndustry('/market/IN02/IN0206/IN020601/IN020601001/?page=1', {
    industryPath: '/market/IN02/IN0206/IN020601/IN020601001/',
    industryUrl: 'https://www.screener.in/market/IN02/IN0206/IN020601/IN020601001/',
    industryName: 'Speciality Retail',
    breadcrumbs: [],
    companies: [
      {
        name: 'Trent Ltd',
        ticker: 'TRENT',
        screenerPath: '/company/TRENT/consolidated/',
        screenerUrl: 'https://www.screener.in/company/TRENT/consolidated/',
        isConsolidated: true,
        isBseNumericCode: false,
        cmp: 3440,
        pe: 95,
        marketCapCr: 48000,
        divYieldPct: 0.2,
        npQtrCr: 360,
        qtrProfitVarPct: 45,
        salesQtrCr: 4040,
        qtrSalesVarPct: 38,
        rocePct: 31.5,
      },
      {
        name: 'V-Mart Retail Ltd',
        ticker: 'VMART',
        screenerPath: '/company/VMART/consolidated/',
        screenerUrl: 'https://www.screener.in/company/VMART/consolidated/',
        isConsolidated: true,
        isBseNumericCode: false,
        cmp: 1180,
        pe: 48,
        marketCapCr: 12750,
        divYieldPct: 0,
        npQtrCr: 110,
        qtrProfitVarPct: 18,
        salesQtrCr: 1690,
        qtrSalesVarPct: 15,
        rocePct: 18.2,
      },
    ],
    page: 1,
    totalPages: 1,
    fetchedAt: '2026-12-01T10:00:00.000Z',
  });

  const server = createEquityPeerPaceMcpServer({
    repo,
    stockService,
    driver: dbCtx.driver,
    access,
  });

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-mcp-client', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  const cleanup = async () => {
    await client.close();
    await server.close();
    dbCtx.client.close();
  };

  return { client, server, repo, cleanup };
}

function parseToolJson(result: Awaited<ReturnType<Client['callTool']>>): Record<string, unknown> {
  const content = result.content as Array<{ type: string; text?: string }>;
  const firstText = content.find((c) => c.type === 'text')?.text ?? '{}';
  return JSON.parse(firstText) as Record<string, unknown>;
}

test('verifyMcpHttpRequest validates MCP_API_KEY, AdminAuth tokens, and defaults unauthenticated callers to guest read-only', async () => {
  const dbCtx = await createDbContext({ url: ':memory:', authToken: '' });
  const repo = new WorkspaceRepository(dbCtx.db);
  const adminAuth = new AdminAuthService(repo, {
    sessionSecret: 'test-secret-key',
    envPasscodeProvider: () => 'super-secret-pass',
  });

  try {
    const guestReq = { headers: {} } as unknown as Request;
    const guestAccess = await verifyMcpHttpRequest(guestReq, adminAuth, {
      mcpApiKeyProvider: () => 'mcp-live-secret-123',
    });
    assert.equal(guestAccess.canWrite, false);
    assert.equal(guestAccess.authMethod, 'guest');

    const badKeyReq = { headers: { authorization: 'Bearer wrong-key' } } as unknown as Request;
    const badAccess = await verifyMcpHttpRequest(badKeyReq, adminAuth, {
      mcpApiKeyProvider: () => 'mcp-live-secret-123',
    });
    assert.equal(badAccess.canWrite, false);

    const goodKeyReq = { headers: { authorization: 'Bearer mcp-live-secret-123' } } as unknown as Request;
    const goodAccess = await verifyMcpHttpRequest(goodKeyReq, adminAuth, {
      mcpApiKeyProvider: () => 'mcp-live-secret-123',
    });
    assert.equal(goodAccess.canWrite, true);
    assert.equal(goodAccess.authMethod, 'mcp_api_key');

    const headerKeyReq = { headers: { 'x-mcp-api-key': 'mcp-live-secret-123' } } as unknown as Request;
    const headerAccess = await verifyMcpHttpRequest(headerKeyReq, adminAuth, {
      mcpApiKeyProvider: () => 'mcp-live-secret-123',
    });
    assert.equal(headerAccess.canWrite, true);
    assert.equal(headerAccess.authMethod, 'mcp_api_key');

    const loginRes = await adminAuth.login('super-secret-pass');
    assert.ok(loginRes.token);
    const adminReq = { headers: { authorization: `Bearer ${loginRes.token}` } } as unknown as Request;
    const adminAccess = await verifyMcpHttpRequest(adminReq, adminAuth, {
      mcpApiKeyProvider: () => '',
    });
    assert.equal(adminAccess.canWrite, true);
    assert.equal(adminAccess.authMethod, 'admin_passcode');

    assert.equal(resolveStdioAccessContext(undefined).canWrite, true);
    assert.equal(resolveStdioAccessContext('true').canWrite, false);
  } finally {
    dbCtx.client.close();
  }
});

test('MCP server exposes full tool, resource, and prompt catalogs and executes read analytics accurately', async () => {
  const harness = await createConnectedTestHarness({
    canWrite: false,
    authMethod: 'guest',
    actorLabel: 'Guest (Read-Only)',
  });

  try {
    const [toolsRes, resourcesRes, templatesRes, promptsRes] = await Promise.all([
      harness.client.listTools(),
      harness.client.listResources(),
      harness.client.listResourceTemplates(),
      harness.client.listPrompts(),
    ]);

    const expectedToolCount =
      MCP_TOOL_CATALOG_SUMMARY.readTools.length + MCP_TOOL_CATALOG_SUMMARY.writeTools.length;
    assert.equal(toolsRes.tools.length, expectedToolCount);
    assert.equal(expectedToolCount, 27);
    assert.ok(resourcesRes.resources.length >= 3);
    assert.equal(templatesRes.resourceTemplates.length, 2);
    assert.equal(promptsRes.prompts.length, 3);

    // 1. Workspace summary & cached stocks
    const summary = parseToolJson(await harness.client.callTool({ name: 'get_workspace_summary', arguments: {} }));
    assert.deepEqual(summary.cachedTickers, ['TRENT', 'VMART']);

    const stockList = parseToolJson(
      await harness.client.callTool({ name: 'list_cached_stocks', arguments: { query: 'trent' } }),
    );
    assert.equal(stockList.returned, 1);

    // 2. Stock profile & financial table
    const profile = parseToolJson(
      await harness.client.callTool({ name: 'get_stock_profile', arguments: { ticker: 'trent.ns', includeWeeklyPricesCount: 5 } }),
    );
    assert.equal(profile.ticker, 'TRENT');
    assert.equal((profile.priceHistory as { recentPoints: unknown[] }).recentPoints.length, 5);

    const qTable = parseToolJson(
      await harness.client.callTool({
        name: 'get_financial_table',
        arguments: { ticker: 'TRENT', section: 'quarters', rowFilter: 'Sales', recentColumns: 4 },
      }),
    );
    assert.equal((qTable.columns as string[]).length, 4);
    assert.equal((qTable.rows as Array<{ label: string }>)[0].label, 'Sales');

    // 3. Peer comparison (Matrix + Heatmap + 4-Axis & 5-Axis Radars + CSV)
    const comparison = parseToolJson(
      await harness.client.callTool({
        name: 'compare_peers',
        arguments: { tickers: ['TRENT', 'VMART'], focalTicker: 'TRENT', includeCsv: true },
      }),
    );
    assert.equal(comparison.peerCount, 2);
    assert.equal(comparison.focalTicker, 'TRENT');
    assert.equal((comparison.matrix as unknown[]).length, 2);
    assert.equal(
      (comparison.focalVsPeerRadar5Axis as { axes: unknown[] }).axes.length,
      5,
    );
    assert.ok(String(comparison.csv).includes('TRENT'));

    // 4. Price correlation matrix
    const corr = parseToolJson(
      await harness.client.callTool({
        name: 'compute_price_correlation',
        arguments: { tickers: ['TRENT', 'VMART'], window: '3Y', orderMode: 'clustered' },
      }),
    );
    assert.equal(corr.validPairCount, 1);
    assert.equal((corr.orderedTickers as string[]).length, 2);

    // 5. Aligned multi-pane chart series
    const chartRes = parseToolJson(
      await harness.client.callTool({
        name: 'get_chart_series',
        arguments: {
          tickers: ['TRENT', 'VMART'],
          metrics: ['stock_price', 'q_sales', 'val_q_pe'],
          timeframe: '3y',
          fairComparison: true,
          maxPointsPerSeries: 25,
        },
      }),
    );
    assert.equal((chartRes.panes as unknown[]).length, 3);

    // 6. Metric guides & Screener market cache
    const guide = parseToolJson(
      await harness.client.callTool({ name: 'get_metric_guide', arguments: { metricKey: 'val_q_pe' } }),
    );
    assert.equal((guide.metric as { key: string }).key, 'val_q_pe');
    assert.ok(typeof guide.derivationNote === 'string');

    const market = parseToolJson(
      await harness.client.callTool({ name: 'browse_screener_market', arguments: { query: 'Retail' } }),
    );
    assert.equal(market.matchedCount, 1);

    const industry = parseToolJson(
      await harness.client.callTool({
        name: 'get_screener_industry',
        arguments: {
          industryPath: '/market/IN02/IN0206/IN020601/IN020601001/',
          minMarketCapCr: 20000,
        },
      }),
    );
    assert.equal(industry.matchedCount, 1);
    assert.equal((industry.companies as Array<{ ticker: string; isCachedInDb: boolean }>)[0].isCachedInDb, true);

    // 7. Resources & path traversal protection
    const stockResource = await harness.client.readResource({ uri: 'equitypeerpace://stocks/TRENT' });
    assert.ok(JSON.parse((stockResource.contents[0] as { text: string }).text).ticker === 'TRENT');

    const mcpDocResource = await harness.client.readResource({ uri: 'equitypeerpace://docs/MCP' });
    assert.ok((mcpDocResource.contents[0] as { text: string }).text.includes('equitypeerpace-mcp'));

    const traversalResource = await harness.client.readResource({ uri: 'equitypeerpace://docs/..%2Fpackage.json' });
    assert.ok((traversalResource.contents[0] as { text: string }).text.includes('Unknown document'));

    // 8. Prompts
    const prompt = await harness.client.getPrompt({
      name: 'peer-comparison-brief',
      arguments: { tickers: 'TRENT, VMART', focalTicker: 'TRENT' },
    });
    assert.equal(prompt.messages.length, 1);

    // 9. Guest caller is blocked from all write/fetch tools
    const deniedListSave = await harness.client.callTool({
      name: 'save_peer_list',
      arguments: { name: 'Blocked List', tickers: ['TRENT'] },
    });
    assert.equal(deniedListSave.isError, true);
    assert.equal(parseToolJson(deniedListSave).requiresAuth, true);

    const deniedFetch = await harness.client.callTool({
      name: 'fetch_stock',
      arguments: { ticker: 'DMART' },
    });
    assert.equal(deniedFetch.isError, true);
    assert.equal(parseToolJson(deniedFetch).requiresAuth, true);
  } finally {
    await harness.cleanup();
  }
});

test('MCP server executes authorized write tools end-to-end (peer lists, chart settings, CSV import, manual guidance, feedback/inbox)', async () => {
  const harness = await createConnectedTestHarness({
    canWrite: true,
    authMethod: 'mcp_api_key',
    actorLabel: 'MCP API Key',
  });

  try {
    // 1. Peer list CRUD
    const createdList = parseToolJson(
      await harness.client.callTool({
        name: 'save_peer_list',
        arguments: {
          name: 'Retail Leaders',
          tickers: ['TRENT', 'VMART'],
          sectorTag: 'Value Retail',
          pinned: true,
        },
      }),
    );
    assert.equal(createdList.saved, true);
    const listId = (createdList.peerList as { id: string }).id;

    const listsAfterCreate = parseToolJson(
      await harness.client.callTool({ name: 'list_peer_lists', arguments: { query: 'Retail' } }),
    );
    assert.equal(listsAfterCreate.count, 1);

    const deletedList = parseToolJson(
      await harness.client.callTool({ name: 'delete_peer_list', arguments: { id: listId } }),
    );
    assert.equal(deletedList.deleted, true);

    // 1b. Large peer list (>15 tickers) saves without truncation
    const largeTickers = Array.from({ length: 20 }, (_, i) => `PEER${i + 1}`);
    const createdLargeList = parseToolJson(
      await harness.client.callTool({
        name: 'save_peer_list',
        arguments: {
          name: 'Broad Consumer Basket',
          tickers: largeTickers,
        },
      }),
    );
    assert.equal(createdLargeList.saved, true);
    assert.equal((createdLargeList.peerList as { tickers: string[] }).tickers.length, 20);
    await harness.client.callTool({
      name: 'delete_peer_list',
      arguments: { id: (createdLargeList.peerList as { id: string }).id },
    });

    // 2. Chart settings update + reset to defaults
    const customSettings = parseToolJson(
      await harness.client.callTool({
        name: 'update_chart_settings',
        arguments: {
          timeframe: '5y',
          multiYAxis: true,
          paneMetrics: ['stock_price', 'q_sales', 'val_q_pe'],
        },
      }),
    );
    assert.equal((customSettings.chartSettings as { hasCustomizedPanes: boolean }).hasCustomizedPanes, true);
    assert.equal((customSettings.chartSettings as { panes: unknown[] }).panes.length, 3);

    const resetSettings = parseToolJson(
      await harness.client.callTool({
        name: 'update_chart_settings',
        arguments: { resetToDefaultPanes: true },
      }),
    );
    assert.equal((resetSettings.chartSettings as { hasCustomizedPanes: boolean }).hasCustomizedPanes, false);
    assert.equal((resetSettings.chartSettings as { panes: unknown[] }).panes.length, 24);

    // 3. Manual guidance import + analyze_guidance
    const guidanceJson = JSON.stringify({
      ticker: 'TRENT',
      companyName: 'Trent Ltd',
      horizonLabel: 'FY26E',
      entries: [
        {
          metric: 'sales',
          frequency: 'yearly',
          periodLabel: 'FY26E',
          periodEndDate: '2026-03-31',
          valueType: 'growth_pct',
          currentRange: { low: 25, mid: 30, high: 35, rawPhrase: '25-35% revenue growth' },
          isHistorical: false,
          revisions: [
            {
              asOfQuarter: 'Q4 FY25',
              reportedDate: '2025-05-05',
              low: 25,
              mid: 30,
              high: 35,
              speaker: 'P. Venkatesalu, MD & CEO',
              sourceType: 'concall',
              sourceTitle: 'Q4 FY25 Earnings Call',
              quote: 'We expect 25-35% revenue growth in FY26.',
            },
          ],
        },
      ],
      drivers: [],
      statements: ['Strong Zudio store expansion pipeline.'],
      sources: [{ title: 'Q4 FY25 Earnings Call', url: 'https://example.com/concall' }],
    });

    const savedGuidance = parseToolJson(
      await harness.client.callTool({
        name: 'save_manual_guidance',
        arguments: { rawJson: guidanceJson, fallbackTicker: 'TRENT' },
      }),
    );
    assert.equal(savedGuidance.saved, true);
    assert.deepEqual(savedGuidance.savedTickers, ['TRENT']);

    const analyzed = parseToolJson(
      await harness.client.callTool({ name: 'analyze_guidance', arguments: { ticker: 'TRENT' } }),
    );
    assert.equal(analyzed.hasGuidance, true);
    assert.equal((analyzed.entries as unknown[]).length, 1);

    // 4. Price CSV import
    const csvSample = [
      'Date,Close',
      '2025-01-03,3100',
      '2025-01-10,3150',
      '2025-01-17,3220',
      '2025-01-24,3300',
      '2025-01-31,3410',
    ].join('\n');
    const csvRes = parseToolJson(
      await harness.client.callTool({
        name: 'import_price_csv',
        arguments: { ticker: 'TRENT', csvText: csvSample },
      }),
    );
    assert.equal(csvRes.imported, true);
    assert.equal(csvRes.latestPrice, 3410);

    // 5. Feedback submission + Admin inbox triage
    const feedbackRes = parseToolJson(
      await harness.client.callTool({
        name: 'submit_feedback',
        arguments: {
          category: 'feature_request',
          title: 'Add sector benchmark overlays',
          description: 'Allow plotting Nifty sector index alongside peer lines.',
        },
      }),
    );
    assert.equal(feedbackRes.submitted, true);
    const feedbackId = (feedbackRes.item as { id: string }).id;

    const inboxList = parseToolJson(
      await harness.client.callTool({
        name: 'manage_admin_inbox',
        arguments: { action: 'list', category: 'feature_request' },
      }),
    );
    assert.equal(inboxList.total, 1);

    const inboxUpdate = parseToolJson(
      await harness.client.callTool({
        name: 'manage_admin_inbox',
        arguments: {
          action: 'update',
          itemId: feedbackId,
          setAdminStatus: 'reviewed',
          setRoadmapStatus: 'planned',
          setIsPublicRoadmap: true,
          setAdminReplyNote: 'Planned for next milestone.',
        },
      }),
    );
    assert.equal(inboxUpdate.updated, true);

    const publicQueue = parseToolJson(
      await harness.client.callTool({
        name: 'list_public_roadmap_and_requests',
        arguments: { roadmapSort: 'top' },
      }),
    );
    assert.equal(publicQueue.roadmapCount, 1);
  } finally {
    await harness.cleanup();
  }
});
