import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ScreenerSectionKey } from '../../src/types/financial.ts';
import {
  DEFAULT_CHART_METRIC_KEYS,
  buildDefaultChartPanes,
  getAvailableMetricOptions,
  getLatestTtmBaseline,
} from '../../src/utils/valuation.ts';
import { computeGuidanceCredibility } from '../../src/utils/guidance.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import {
  SCREENER_SECTIONS,
  errText,
  extractRecentQuarters,
  okJson,
  summarizeLatestQuarter,
  type McpServerDeps,
} from './mcpShared.ts';
import { registerMetricReadTools } from './readToolsMetrics.ts';

export function registerStockReadTools(server: McpServer, deps: McpServerDeps): void {
  const { repo, driver, access } = deps;

  server.registerTool(
    'get_workspace_summary',
    {
      title: 'Get Workspace Summary',
      description:
        'Returns EquityPeerPace database statistics (cached stocks, saved peer lists, guidance records, market cache), chart settings summary, and current MCP authorization mode.',
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async () => {
      const [stats, chartSettings, stocks, peerLists] = await Promise.all([
        repo.getDbStats(),
        repo.getChartSettings('default'),
        repo.getAllStocks(),
        repo.getAllPeerLists(),
      ]);

      return okJson({
        app: 'EquityPeerPace',
        databaseDriver: driver,
        access: {
          canWrite: access.canWrite,
          authMethod: access.authMethod,
          actorLabel: access.actorLabel,
        },
        stats,
        cachedTickers: Object.keys(stocks).sort(),
        savedPeerLists: peerLists.map((l) => ({
          id: l.id,
          name: l.name,
          tickers: l.tickers,
          visibility: l.visibility ?? 'public',
          pinned: Boolean(l.pinned),
        })),
        chartSettings: chartSettings ?? {
          timeframe: '3y',
          fairComparison: true,
          multiYAxis: false,
          reportingLagEnabled: true,
          showGuidanceOverlay: true,
          hasCustomizedPanes: false,
          paneCount: DEFAULT_CHART_METRIC_KEYS.length,
        },
      });
    },
  );

  server.registerTool(
    'list_cached_stocks',
    {
      title: 'List Cached Stocks',
      description:
        'Lists all Indian equity stocks already cached in the shared database with latest price, market cap, P/E, ROCE, ROE, latest quarter, price history range, and guidance entry count. Zero upstream network calls.',
      inputSchema: {
        query: z
          .string()
          .max(80)
          .optional()
          .describe('Optional case-insensitive filter on ticker or company name'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(200)
          .optional()
          .describe('Maximum number of stocks to return (default 100)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ query, limit }) => {
      const [stocksMap, guidanceMap] = await Promise.all([
        repo.getAllStocks(),
        repo.getAllGuidance(),
      ]);
      const q = (query ?? '').trim().toLowerCase();
      const maxRows = limit ?? 100;

      const items = Object.values(stocksMap)
        .filter((peer) => {
          if (!q) return true;
          return (
            peer.ticker.toLowerCase().includes(q) ||
            peer.companyName.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => (b.screener.topRatios.marketCapCr ?? -1) - (a.screener.topRatios.marketCapCr ?? -1))
        .slice(0, maxRows)
        .map((peer) => {
          const g = guidanceMap[peer.ticker];
          const baseline = getLatestTtmBaseline(peer);
          return {
            ticker: peer.ticker,
            companyName: peer.companyName,
            sourceType: peer.screener.sourceType,
            latestPrice: peer.latestPrice ?? peer.screener.topRatios.currentPrice,
            dayChangePct: peer.dayChangePct,
            marketCapCr: peer.screener.topRatios.marketCapCr,
            stockPE: peer.screener.topRatios.stockPE,
            rocePct: peer.screener.topRatios.rocePct,
            roePct: peer.screener.topRatios.roePct,
            ttmSalesCr: baseline.sales,
            ttmOpmPct: baseline.opmPct,
            ttmNetProfitCr: baseline.netProfit,
            ttmEps: baseline.eps,
            latestQuarter: summarizeLatestQuarter(peer),
            weeklyPricePoints: peer.weeklyPrices.length,
            priceDateRange:
              peer.weeklyPrices.length > 0
                ? {
                    start: peer.weeklyPrices[0].date,
                    end: peer.weeklyPrices[peer.weeklyPrices.length - 1].date,
                  }
                : null,
            priceSource: peer.priceSource ?? 'unavailable',
            guidanceEntryCount: g?.entries.length ?? 0,
            fetchedAt: peer.fetchedAt,
          };
        });

      return okJson({
        totalCached: Object.keys(stocksMap).length,
        returned: items.length,
        stocks: items,
      });
    },
  );

  server.registerTool(
    'get_stock_profile',
    {
      title: 'Get Stock Profile',
      description:
        'Fetches the full cached profile for a single stock: top Screener ratios, TTM fundamentals, recent 4 quarters, weekly price stats (and optional recent weekly prices), available chart metrics, and management guidance summary.',
      inputSchema: {
        ticker: z.string().min(1).max(30).describe('NSE/BSE stock ticker (e.g. TRENT, DMART, HDFCBANK)'),
        includeWeeklyPricesCount: z
          .number()
          .int()
          .min(0)
          .max(260)
          .optional()
          .describe('Number of most recent weekly price points to include (default 12, 0 to omit)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ ticker, includeWeeklyPricesCount }) => {
      const clean = sanitizeTicker(ticker);
      if (!clean) return errText('Provide a valid stock ticker (e.g. TRENT).');

      const peer = await repo.getStock(clean);
      if (!peer) {
        return errText(`Stock '${clean}' is not cached in the shared database yet.`, {
          hint: 'Use list_cached_stocks to view cached tickers or fetch_stock (with write access) to fetch it live.',
        });
      }

      const guidance = await repo.getGuidance(clean);
      const credibility = computeGuidanceCredibility(peer, guidance);
      const baseline = getLatestTtmBaseline(peer);
      const availableMetrics = getAvailableMetricOptions([peer]);
      const priceLimit = includeWeeklyPricesCount ?? 12;

      return okJson({
        ticker: peer.ticker,
        yahooSymbol: peer.yahooSymbol,
        companyName: peer.companyName,
        sourceType: peer.screener.sourceType,
        screenerUrl: peer.screener.screenerUrl,
        latestPrice: peer.latestPrice ?? peer.screener.topRatios.currentPrice,
        dayChangePct: peer.dayChangePct,
        currency: peer.currency,
        topRatios: peer.screener.topRatios,
        ttmBaseline: baseline,
        latestQuarter: summarizeLatestQuarter(peer),
        recentQuarters: extractRecentQuarters(peer),
        priceHistory: {
          pointCount: peer.weeklyPrices.length,
          priceSource: peer.priceSource ?? 'unavailable',
          startDate: peer.weeklyPrices[0]?.date ?? null,
          endDate: peer.weeklyPrices[peer.weeklyPrices.length - 1]?.date ?? null,
          recentPoints: priceLimit > 0 ? peer.weeklyPrices.slice(-priceLimit) : [],
        },
        availableMetricCount: availableMetrics.length,
        defaultChartMetrics: buildDefaultChartPanes(availableMetrics).map((p) => p.metric),
        guidanceSummary: guidance
          ? {
              horizonLabel: guidance.horizonLabel,
              entryCount: guidance.entries.length,
              driverCount: guidance.drivers.length,
              sourceSummary: guidance.sourceSummary,
              extractedAt: guidance.extractedAt,
              credibility,
            }
          : null,
        fetchedAt: peer.fetchedAt,
        fundamentalsFetchedAt: peer.fundamentalsFetchedAt ?? null,
        pricesFetchedAt: peer.pricesFetchedAt ?? null,
      });
    },
  );

  server.registerTool(
    'get_financial_table',
    {
      title: 'Get Screener Financial Table',
      description:
        'Returns one of the six 1st-level Screener.in financial tables (quarters, profitLoss, balanceSheet, cashFlow, ratios, shareholdingQuarterly) for a cached stock.',
      inputSchema: {
        ticker: z.string().min(1).max(30).describe('Stock ticker (e.g. TRENT)'),
        section: z
          .enum(SCREENER_SECTIONS)
          .describe('Financial table section to retrieve'),
        rowFilter: z
          .string()
          .max(60)
          .optional()
          .describe('Optional case-insensitive substring filter on row labels (e.g. "Sales", "OPM", "Borrowings")'),
        recentColumns: z
          .number()
          .int()
          .min(1)
          .max(40)
          .optional()
          .describe('Optional limit to return only the most recent N columns'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ ticker, section, rowFilter, recentColumns }) => {
      const clean = sanitizeTicker(ticker);
      if (!clean) return errText('Provide a valid stock ticker.');
      const peer = await repo.getStock(clean);
      if (!peer) return errText(`Stock '${clean}' is not cached in the shared database.`);

      const table = peer.screener[section as ScreenerSectionKey];
      const totalCols = table.columns.length;
      const startIdx = recentColumns ? Math.max(0, totalCols - recentColumns) : 0;
      const columns = table.columns.slice(startIdx);
      const q = (rowFilter ?? '').trim().toLowerCase();

      const rows = table.rows
        .filter((row) => (!q ? true : row.label.toLowerCase().includes(q)))
        .map((row) => ({
          label: row.label,
          isPercent: row.isPercent,
          isStrong: row.isStrong,
          values: row.values.slice(startIdx),
          rawValues: row.rawValues.slice(startIdx),
        }));

      return okJson({
        ticker: peer.ticker,
        companyName: peer.companyName,
        sourceType: peer.screener.sourceType,
        section,
        totalColumns: totalCols,
        columns,
        rows,
      });
    },
  );

  registerMetricReadTools(server, deps);
}
