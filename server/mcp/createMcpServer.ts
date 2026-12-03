import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  FeedbackAdminStatus,
  FeedbackCategory,
  GuidanceCredibilitySummary,
  MetricKey,
  RoadmapStatus,
  ScreenerSectionKey,
  TimeframeRange,
  UserChartSettings,
} from '../../src/types/financial.ts';
import {
  DEFAULT_CHART_METRIC_KEYS,
  METRIC_CATEGORIES,
  METRIC_OPTIONS,
  buildAlignedPaneData,
  buildDefaultChartPanes,
  buildMasterWeeklyTimeline,
  computePeerAxisDomains,
  computePeerRadarMetrics,
  findRowByKeywords,
  getAvailableMetricOptions,
  getInitialZoomWindowForTimeframe,
  getLatestTtmBaseline,
  getMetricDefinition,
  getMetricDerivationNote,
  parsePeriodEndMs,
} from '../../src/utils/valuation.ts';
import {
  applyMultiPeerGuidanceOverlayToPaneRows,
  computeGuidanceCredibility,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
  computeProjectedColumnsFromGuidance,
  getMaxForwardGuidanceDateMsForPeers,
  mergeManagementGuidance,
  normalizeManagementGuidance,
} from '../../src/utils/guidance.ts';
import {
  buildBatchPeersGuidancePrompt,
  buildSingleStockGuidancePrompt,
  parseExternalLlmGuidanceText,
} from '../../src/utils/guidancePrompt.ts';
import { computeFocalVsPeerRadar } from '../../src/utils/focalPeerRadar.ts';
import { computePeerMatrixHeatmap } from '../../src/utils/peerMatrixHeatmap.ts';
import { generatePeerMatrixCsv } from '../../src/utils/peerMatrixCsvExport.ts';
import {
  computeCorrelationTickerOrder,
  computePriceCorrelationMatrix,
  type CorrelationOrderMode,
  type CorrelationWindow,
} from '../../src/utils/priceCorrelationMatrix.ts';
import { METRIC_GUIDES, getMetricGuide } from '../../src/utils/metricGuides.ts';
import {
  filterAndSortMarketCompanies,
  filterAndSortMarketIndustries,
  type MarketCompanyColumnKey,
  type MarketIndustrySortKey,
  type MarketNumericColumnKey,
  type NumericRangeInput,
} from '../../src/utils/screenerMarketFilter.ts';
import {
  isValidFeedbackAdminStatus,
  isValidRoadmapStatus,
  normalizeFeedbackTicker,
  stripFeedbackItemForPublicRoadmap,
  stripFeedbackItemForStockQueue,
  validateFeedbackSubmission,
} from '../../src/utils/feedback.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import type { SharedStockService } from '../stockService.ts';
import {
  fetchScreenerIndustryCompanies,
  fetchScreenerMarketDirectory,
  validateScreenerMarketPath,
} from '../screenerMarket.ts';
import { parseUploadedScreenerHtml, sanitizeTicker } from '../screenerParser.ts';
import { parsePriceHistoryCsv } from '../yahooFinance.ts';
import type { McpAccessContext } from './auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DOCS_DIR = path.resolve(__dirname, '../../docs');

const ALLOWED_DOC_KEYS: Record<string, { fileName: string; title: string }> = {
  RS: { fileName: 'RS.md', title: 'Requirements Specification' },
  FS: { fileName: 'FS.md', title: 'Functional Specification' },
  DS: { fileName: 'DS.md', title: 'Design Specification' },
  UM: { fileName: 'UM.md', title: 'User Manual' },
  TP: { fileName: 'TP.md', title: 'Test Plan' },
  MCP: { fileName: 'MCP.md', title: 'MCP Server Integration Guide' },
};

const VALID_METRIC_KEY_SET = new Set<string>(METRIC_OPTIONS.map((m) => m.key));

const SCREENER_SECTIONS = [
  'quarters',
  'profitLoss',
  'balanceSheet',
  'cashFlow',
  'ratios',
  'shareholdingQuarterly',
] as const;

export const MCP_SERVER_INFO = {
  name: 'equitypeerpace-mcp',
  version: '1.0.0',
} as const;

export const MCP_TOOL_CATALOG_SUMMARY = {
  readTools: [
    'get_workspace_summary',
    'list_cached_stocks',
    'get_stock_profile',
    'get_financial_table',
    'get_available_metrics',
    'get_metric_guide',
    'compare_peers',
    'compute_price_correlation',
    'get_chart_series',
    'analyze_guidance',
    'generate_guidance_prompt',
    'browse_screener_market',
    'get_screener_industry',
    'list_peer_lists',
    'get_chart_settings',
    'list_public_roadmap_and_requests',
  ],
  writeTools: [
    'fetch_stock',
    'extract_ai_guidance',
    'save_manual_guidance',
    'restore_guidance_snapshot',
    'import_price_csv',
    'import_screener_html',
    'save_peer_list',
    'delete_peer_list',
    'update_chart_settings',
    'submit_feedback',
    'manage_admin_inbox',
  ],
  resources: [
    'equitypeerpace://workspace/summary',
    'equitypeerpace://metrics/catalog',
    'equitypeerpace://peer-lists',
    'equitypeerpace://stocks/{ticker}',
    'equitypeerpace://docs/{doc}',
  ],
  prompts: [
    'peer-comparison-brief',
    'guidance-credibility-audit',
    'sector-screening-workflow',
  ],
} as const;

export interface McpServerDeps {
  repo: WorkspaceRepository;
  stockService: SharedStockService;
  driver: 'turso' | 'local_sqlite';
  access: McpAccessContext;
}

type ToolTextResult = {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
};

function okJson(payload: unknown): ToolTextResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
  };
}

function errText(message: string, details?: Record<string, unknown>): ToolTextResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: JSON.stringify(
          {
            error: message,
            ...(details ? details : {}),
          },
          null,
          2,
        ),
      },
    ],
  };
}

function requireWriteAccess(access: McpAccessContext, actionName: string): ToolTextResult | null {
  if (access.canWrite) return null;
  return errText(
    `Write or upstream-fetch authorization required to run '${actionName}'. Supply 'Authorization: Bearer <MCP_API_KEY>' (or an Admin session / Admin Firebase ID token) over HTTP, or run the local stdio MCP server.`,
    {
      requiresAuth: true,
      currentAccess: access.actorLabel,
    },
  );
}

function cleanTickersList(rawTickers: string[], maxCount = 15): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of rawTickers) {
    const t = sanitizeTicker(raw);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    clean.push(t);
    if (clean.length >= maxCount) break;
  }
  return clean;
}

function summarizeLatestQuarter(peer: CompanyPeerData): string | null {
  const cols = peer.screener.quarters.columns.filter((c) => parsePeriodEndMs(c) !== null);
  return cols.length > 0 ? cols[cols.length - 1].trim() : null;
}

function extractRecentQuarters(peer: CompanyPeerData) {
  const qTable = peer.screener.quarters;
  const salesRow = findRowByKeywords(qTable, ['sales', 'revenue']);
  const opmRow = findRowByKeywords(qTable, ['opm %', 'financing margin %']);
  const npRow = findRowByKeywords(qTable, ['net profit']);
  const epsRow = findRowByKeywords(qTable, ['eps in rs', 'eps']);

  const datedIndices: number[] = [];
  for (let i = 0; i < qTable.columns.length; i++) {
    if (parsePeriodEndMs(qTable.columns[i]) !== null) {
      datedIndices.push(i);
    }
  }

  return datedIndices.slice(-4).map((idx) => ({
    period: qTable.columns[idx].trim(),
    sales: salesRow?.values[idx] ?? null,
    opmPct: opmRow?.values[idx] ?? null,
    netProfit: npRow?.values[idx] ?? null,
    eps: epsRow?.values[idx] ?? null,
  }));
}

function downsampleArray<T>(items: T[], maxPoints: number): T[] {
  if (items.length <= maxPoints || maxPoints <= 2) return items;
  const result: T[] = [];
  const step = (items.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    result.push(items[Math.round(i * step)]);
  }
  return result;
}

async function resolveCachedPeers(
  repo: WorkspaceRepository,
  rawTickers: string[],
): Promise<{ peers: CompanyPeerData[]; missingTickers: string[] }> {
  const tickers = cleanTickersList(rawTickers, 15);
  const loaded = await Promise.all(tickers.map((t) => repo.getStock(t)));
  const peers: CompanyPeerData[] = [];
  const missingTickers: string[] = [];
  tickers.forEach((ticker, idx) => {
    const peer = loaded[idx];
    if (peer) peers.push(peer);
    else missingTickers.push(ticker);
  });
  return { peers, missingTickers };
}

function readSafeDocMarkdown(docKeyRaw: string): { key: string; title: string; fileName: string; markdown: string } | null {
  const key = docKeyRaw.trim().toUpperCase();
  const meta = ALLOWED_DOC_KEYS[key];
  if (!meta) return null;
  const resolved = path.resolve(DOCS_DIR, meta.fileName);
  if (!resolved.startsWith(DOCS_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return {
    key,
    title: meta.title,
    fileName: meta.fileName,
    markdown: fs.readFileSync(resolved, 'utf8'),
  };
}

/**
 * Creates an MCP server exposing all EquityPeerPace read analytics, database queries,
 * Screener market discovery, management guidance analysis, peer list management,
 * and write/upstream-fetch operations (gated by `deps.access.canWrite`).
 */
export function createEquityPeerPaceMcpServer(deps: McpServerDeps): McpServer {
  const { repo, stockService, driver, access } = deps;

  const server = new McpServer(MCP_SERVER_INFO, {
    capabilities: {
      tools: {},
      resources: {},
      prompts: {},
    },
  });

  // =========================================================================
  // 1. WORKSPACE & STOCK DATA TOOLS (READ)
  // =========================================================================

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

  server.registerTool(
    'get_available_metrics',
    {
      title: 'Get Available Chart Metrics',
      description:
        'Lists all chartable metrics available for a given basket of cached tickers (with sector-adaptive labels like Sales vs Revenue or OPM vs Financing Margin) plus the sector-adapted 24-metric default stack.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .max(15)
          .optional()
          .describe('Optional cached tickers; if omitted, returns the full global catalog of 66+ metrics'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ tickers }) => {
      if (!tickers || tickers.length === 0) {
        return okJson({
          scope: 'global',
          categories: METRIC_CATEGORIES,
          defaultMetricKeys: DEFAULT_CHART_METRIC_KEYS,
          metrics: METRIC_OPTIONS,
        });
      }

      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length === 0) {
        return errText('None of the requested tickers are cached in the database.', { missingTickers });
      }

      const available = getAvailableMetricOptions(peers);
      const defaultPanes = buildDefaultChartPanes(available);
      return okJson({
        scope: 'basket',
        tickers: peers.map((p) => p.ticker),
        missingTickers,
        defaultPaneCount: defaultPanes.length,
        defaultMetricKeys: defaultPanes.map((p) => p.metric),
        availableCount: available.length,
        metrics: available,
      });
    },
  );

  server.registerTool(
    'get_metric_guide',
    {
      title: 'Get Metric Guide & Formula',
      description:
        'Returns plain-language definition, formula, investor interpretation, and in-app derivation note for a specific metric key or searches across all 66+ metric guides.',
      inputSchema: {
        metricKey: z
          .string()
          .max(40)
          .optional()
          .describe('Exact MetricKey (e.g. val_q_ev_ebitda, q_opm, ratio_roce, shp_fii)'),
        query: z
          .string()
          .max(80)
          .optional()
          .describe('Optional keyword search across metric labels and guides when metricKey is omitted'),
        reportingLagDays: z
          .number()
          .int()
          .min(0)
          .max(90)
          .optional()
          .describe('Reporting lag days used in derivation note explanation (default 45)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ metricKey, query, reportingLagDays }) => {
      const lag = reportingLagDays ?? 45;
      if (metricKey) {
        if (!VALID_METRIC_KEY_SET.has(metricKey)) {
          return errText(`Unknown metricKey '${metricKey}'. Use get_available_metrics to list valid keys.`);
        }
        const key = metricKey as MetricKey;
        const def = getMetricDefinition(key);
        const guide = getMetricGuide(key);
        return okJson({
          metric: def,
          guide,
          derivationNote: getMetricDerivationNote(key, lag),
        });
      }

      const q = (query ?? '').trim().toLowerCase();
      const matches = METRIC_OPTIONS.filter((m) => {
        if (!q) return true;
        const guide = METRIC_GUIDES[m.key];
        return (
          m.key.toLowerCase().includes(q) ||
          m.label.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          guide.what.toLowerCase().includes(q) ||
          guide.peerCheck.toLowerCase().includes(q) ||
          guide.direction.toLowerCase().includes(q)
        );
      }).map((m) => ({
        key: m.key,
        label: m.label,
        category: m.category,
        unit: m.unit,
        guide: METRIC_GUIDES[m.key],
        derivationNote: getMetricDerivationNote(m.key, lag),
      }));

      return okJson({
        count: matches.length,
        metrics: matches,
      });
    },
  );

  // =========================================================================
  // 2. PEER ANALYTICS, CHARTS & EXPORTS (READ)
  // =========================================================================

  server.registerTool(
    'compare_peers',
    {
      title: 'Compare Peer Group Matrix, Heatmap & Radars',
      description:
        'Runs EquityPeerPace’s full peer comparison engine for 1 to 15 cached stocks: TTM financial metrics, 5-tier peer percentile heatmap scores, 4-axis Peer Radar, 5-axis Focal vs. Peer Average Radar, management guidance credibility summary, and optional RFC 4180 CSV export.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .min(1)
          .max(15)
          .describe('1 to 15 cached NSE/BSE tickers to compare'),
        focalTicker: z
          .string()
          .max(30)
          .optional()
          .describe('Optional focal stock ticker for 5-axis Focal vs. Peer Average radar (defaults to first ticker)'),
        includeCsv: z
          .boolean()
          .optional()
          .describe('When true, includes the 28-column Peer Matrix CSV string'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ tickers, focalTicker, includeCsv }) => {
      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length === 0) {
        return errText('None of the requested tickers are cached in the database.', { missingTickers });
      }

      const guidanceList = await Promise.all(peers.map((p) => repo.getGuidance(p.ticker)));
      const credibilityByTicker: Record<string, GuidanceCredibilitySummary> = {};
      peers.forEach((peer, idx) => {
        credibilityByTicker[peer.ticker] = computeGuidanceCredibility(peer, guidanceList[idx] ?? null);
      });

      const cleanFocal = focalTicker ? sanitizeTicker(focalTicker) : peers[0].ticker;
      const activeFocal = peers.some((p) => p.ticker === cleanFocal) ? cleanFocal : peers[0].ticker;

      const heatmap = computePeerMatrixHeatmap(peers, credibilityByTicker);
      const peerRadar4Axis = computePeerRadarMetrics(peers);
      const focalVsPeerRadar5Axis = computeFocalVsPeerRadar(peers, activeFocal);

      const matrixRows = peers.map((peer) => {
        const baseline = getLatestTtmBaseline(peer);
        const r = peer.screener.topRatios;
        return {
          ticker: peer.ticker,
          companyName: peer.companyName,
          sourceType: peer.screener.sourceType,
          latestPrice: peer.latestPrice ?? r.currentPrice,
          marketCapCr: r.marketCapCr,
          stockPE: r.stockPE,
          bookValue: r.bookValue,
          dividendYieldPct: r.dividendYieldPct,
          rocePct: r.rocePct,
          roePct: r.roePct,
          ttmSalesCr: baseline.sales,
          ttmOperatingProfitCr: baseline.operatingProfit,
          ttmOpmPct: baseline.opmPct,
          ttmNetProfitCr: baseline.netProfit,
          ttmEps: baseline.eps,
          latestQuarter: summarizeLatestQuarter(peer),
          guidanceCredibility: credibilityByTicker[peer.ticker],
          heatmapPercentiles: heatmap[peer.ticker],
        };
      });

      return okJson({
        peerCount: peers.length,
        focalTicker: activeFocal,
        missingTickers,
        matrix: matrixRows,
        focalVsPeerRadar5Axis: {
          focalTicker: focalVsPeerRadar5Axis.focalTicker,
          beatsPeerAvgCount: focalVsPeerRadar5Axis.beatsPeerAvgCount,
          comparableMetricCount: focalVsPeerRadar5Axis.comparableMetricCount,
          axes: focalVsPeerRadar5Axis.axes.map((a) => ({
            axisKey: a.axisKey,
            axisLabel: a.axisLabel,
            focalRaw: a.focalRaw,
            peerAvgRaw: a.peerAvgRaw,
            deltaRaw: a.deltaRaw,
            focalScore: a.focalScore,
            peerAvgScore: a.peerAvgScore,
            rawByTicker: a.rawByTicker,
            scoresByTicker: a.scoresByTicker,
          })),
        },
        peerRadar4Axis: {
          isSinglePeer: peerRadar4Axis.isSinglePeer,
          peerMetrics: peerRadar4Axis.peerMetrics,
          axes: peerRadar4Axis.axes.map((a) => ({
            axisKey: a.axisKey,
            axisLabel: a.axisLabel,
            minRaw: a.minRaw,
            maxRaw: a.maxRaw,
            rawByTicker: a.rawByTicker,
            scoresByTicker: a.scoresByTicker,
          })),
        },
        ...(includeCsv ? { csv: generatePeerMatrixCsv(peers, credibilityByTicker) } : {}),
      });
    },
  );

  server.registerTool(
    'compute_price_correlation',
    {
      title: 'Compute Weekly Price Correlation Matrix',
      description:
        'Calculates pairwise Pearson correlation coefficients (r) on aligned weekly close-to-close percentage returns across 2 to 15 cached stocks, including strongest/weakest pairs, average correlation, and clustered ordering.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .min(2)
          .max(15)
          .describe('2 to 15 cached tickers'),
        window: z
          .enum(['1Y', '3Y', '5Y', 'ALL'])
          .optional()
          .describe('Lookback window (default 3Y)'),
        orderMode: z
          .enum(['basket', 'clustered', 'avg_corr'])
          .optional()
          .describe('Ticker ordering strategy (default clustered)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ tickers, window: win, orderMode }) => {
      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length < 2) {
        return errText('At least 2 cached stocks are required for price correlation.', {
          cachedFound: peers.map((p) => p.ticker),
          missingTickers,
        });
      }

      const lookback: CorrelationWindow = win ?? '3Y';
      const order: CorrelationOrderMode = orderMode ?? 'clustered';
      const result = computePriceCorrelationMatrix(peers, lookback);
      const orderedTickers = computeCorrelationTickerOrder(result, order);

      const matrixByTicker: Record<string, Record<string, number | null>> = {};
      for (const rowT of orderedTickers) {
        matrixByTicker[rowT] = {};
        for (const colT of orderedTickers) {
          matrixByTicker[rowT][colT] = result.cellsByTicker[rowT]?.[colT]?.correlation ?? null;
        }
      }

      return okJson({
        window: result.window,
        orderMode: order,
        orderedTickers,
        missingTickers,
        dateRange: result.dateRange,
        validPairCount: result.validPairCount,
        totalPairCount: result.totalPairCount,
        avgCorrelation: result.avgCorrelation,
        strongestPair: result.strongestPair,
        weakestPair: result.weakestPair,
        matrix: matrixByTicker,
      });
    },
  );

  server.registerTool(
    'get_chart_series',
    {
      title: 'Get Aligned Synchronized Chart Series',
      description:
        'Generates aligned weekly time-series data for one or more metrics across 1 to 15 cached stocks, supporting Fair Comparison Mode (0%-indexed), +45d reporting lag, multi-peer guidance overlays, and per-peer Y-axis domains.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .min(1)
          .max(15)
          .describe('1 to 15 cached stock tickers'),
        metrics: z
          .array(z.string().min(1).max(40))
          .min(1)
          .max(12)
          .describe('1 to 12 MetricKey values (e.g. ["stock_price", "q_sales", "q_opm", "val_q_pe"])'),
        timeframe: z
          .enum(['1y', '3y', '5y'])
          .optional()
          .describe('Default zoom window preset (default 3y)'),
        fairComparison: z
          .boolean()
          .optional()
          .describe('If true (and >1 peer), indexes each series to 0% at window start (default false for raw numbers)'),
        reportingLagDays: z
          .number()
          .int()
          .min(0)
          .max(90)
          .optional()
          .describe('Reporting lag offset in days for quarterly announcements (default 45)'),
        showGuidanceOverlay: z
          .boolean()
          .optional()
          .describe('Include historical/forward management guidance target series when present (default true)'),
        maxPointsPerSeries: z
          .number()
          .int()
          .min(10)
          .max(350)
          .optional()
          .describe('Maximum weekly points per pane to return (downsampled evenly if exceeded; default 60)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({
      tickers,
      metrics,
      timeframe,
      fairComparison,
      reportingLagDays,
      showGuidanceOverlay,
      maxPointsPerSeries,
    }) => {
      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length === 0) {
        return errText('None of the requested tickers are cached in the database.', { missingTickers });
      }

      const invalidMetrics = metrics.filter((m) => !VALID_METRIC_KEY_SET.has(m));
      if (invalidMetrics.length > 0) {
        return errText('One or more metric keys are invalid.', { invalidMetrics });
      }

      const tf: TimeframeRange = timeframe ?? '3y';
      const lag = reportingLagDays ?? 45;
      const includeGuidance = showGuidanceOverlay !== false;
      const effectiveFairComparison = peers.length > 1 ? Boolean(fairComparison) : false;
      const pointCap = maxPointsPerSeries ?? 60;

      const guidanceByTicker: Record<string, NonNullable<Awaited<ReturnType<typeof repo.getGuidance>>>> = {};
      if (includeGuidance) {
        const gList = await Promise.all(peers.map((p) => repo.getGuidance(p.ticker)));
        peers.forEach((p, idx) => {
          if (gList[idx]) guidanceByTicker[p.ticker] = gList[idx]!;
        });
      }

      const forwardEndMs = includeGuidance
        ? getMaxForwardGuidanceDateMsForPeers(peers, guidanceByTicker, lag)
        : null;
      const timeline = buildMasterWeeklyTimeline(peers, '5y', forwardEndMs);
      const zoomWindow = getInitialZoomWindowForTimeframe(timeline, tf);
      const tickerList = peers.map((p) => p.ticker);

      const panes = (metrics as MetricKey[]).map((metricKey) => {
        const def = getMetricDefinition(metricKey);
        const baseRows = buildAlignedPaneData({
          peers,
          timeline,
          zoomWindow,
          metric: metricKey,
          fairComparison: effectiveFairComparison,
          reportingLagDays: lag,
        });

        const overlaid = includeGuidance
          ? applyMultiPeerGuidanceOverlayToPaneRows({
              rows: baseRows,
              peers,
              guidanceByTicker,
              metric: metricKey,
              fairComparison: effectiveFairComparison,
              reportingLagDays: lag,
            })
          : { rows: baseRows, hasGuidanceSeries: false, guidedTickers: [] as string[] };

        const domains = computePeerAxisDomains(
          overlaid.rows,
          tickerList,
          overlaid.hasGuidanceSeries ? overlaid.guidedTickers : null,
        );

        const compactRows = downsampleArray(overlaid.rows, pointCap).map((row) => {
          const values: Record<string, number | null> = {};
          for (const t of tickerList) {
            const v = row[t];
            values[t] = typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
          }
          return {
            date: row.date,
            isFuture: Boolean(row.isFuture),
            values,
            ...(row.actualDots && Object.keys(row.actualDots).length > 0 ? { actualPeriods: row.actualDots } : {}),
            ...(row.guidMarkers && Object.keys(row.guidMarkers).length > 0
              ? {
                  guidanceMarkers: Object.fromEntries(
                    Object.entries(row.guidMarkers).map(([t, m]) => [
                      t,
                      {
                        periodLabel: m.periodLabel,
                        low: m.low,
                        mid: m.mid,
                        high: m.high,
                        actual: m.actual,
                        verdict: m.verdict,
                        variancePct: m.variancePct,
                      },
                    ]),
                  ),
                }
              : {}),
          };
        });

        return {
          metric: metricKey,
          label: def.label,
          unit: effectiveFairComparison ? '%' : def.unit,
          derivationNote: getMetricDerivationNote(metricKey, lag),
          totalWindowPoints: overlaid.rows.length,
          returnedPoints: compactRows.length,
          hasGuidanceSeries: overlaid.hasGuidanceSeries,
          guidedTickers: overlaid.guidedTickers,
          peerAxisDomains: domains,
          series: compactRows,
        };
      });

      return okJson({
        tickers: tickerList,
        missingTickers,
        timeframe: tf,
        fairComparison: effectiveFairComparison,
        reportingLagDays: lag,
        windowDateRange:
          timeline.length > 0
            ? {
                start: timeline[zoomWindow.start]?.date ?? null,
                end: timeline[zoomWindow.end]?.date ?? null,
              }
            : null,
        panes,
      });
    },
  );

  // =========================================================================
  // 3. MANAGEMENT GUIDANCE ANALYTICS TOOLS (READ)
  // =========================================================================

  server.registerTool(
    'analyze_guidance',
    {
      title: 'Analyze Management Guidance, Credibility, Heatmap & Drift',
      description:
        'Returns complete management guidance analysis for a cached stock: entries & revision trails, unit operating drivers, promise-vs-delivery credibility scorecard, reliability heatmap, management bias/drift series, projected forward P&L columns, and archived AI snapshots.',
      inputSchema: {
        ticker: z.string().min(1).max(30).describe('Cached stock ticker (e.g. TRENT)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ ticker }) => {
      const clean = sanitizeTicker(ticker);
      if (!clean) return errText('Provide a valid stock ticker.');

      const [peer, guidance, snapshots] = await Promise.all([
        repo.getStock(clean),
        repo.getGuidance(clean),
        repo.listGuidanceSnapshots(clean),
      ]);

      if (!peer) {
        return errText(`Stock '${clean}' is not cached in the shared database.`);
      }

      if (!guidance) {
        return okJson({
          ticker: clean,
          companyName: peer.companyName,
          hasGuidance: false,
          message:
            'No management guidance recorded for this stock yet. Use extract_ai_guidance or save_manual_guidance to add guidance.',
          archivedSnapshots: snapshots.map((s) => ({
            id: s.id,
            archivedAt: s.archivedAt,
            entryCount: s.entryCount,
            reason: s.reason,
          })),
        });
      }

      const credibility = computeGuidanceCredibility(peer, guidance);
      const reliabilityHeatmap = computeGuidanceReliabilityHeatmap(peer, guidance);
      const driftSeries = computeGuidanceDriftSeries(peer, guidance);
      const projectedColumns = computeProjectedColumnsFromGuidance(peer, guidance);

      return okJson({
        ticker: clean,
        companyName: peer.companyName,
        hasGuidance: true,
        horizonLabel: guidance.horizonLabel,
        sourceSummary: guidance.sourceSummary,
        extractedAt: guidance.extractedAt,
        aiFetchedAt: guidance.aiFetchedAt ?? null,
        isUserCustomized: Boolean(guidance.isUserCustomized),
        credibility,
        reliabilityHeatmap,
        driftSeries: {
          activeMetrics: driftSeries.activeMetrics,
          totalEvaluatedPoints: driftSeries.totalEvaluatedPoints,
          overallAvgDriftPct: driftSeries.overallAvgDriftPct,
          summaries: driftSeries.summaries,
          points: driftSeries.points,
        },
        projectedColumns,
        entries: guidance.entries,
        drivers: guidance.drivers,
        statements: guidance.statements,
        sources: guidance.sources,
        archivedSnapshots: snapshots.map((s) => ({
          id: s.id,
          archivedAt: s.archivedAt,
          aiFetchedAt: s.aiFetchedAt,
          entryCount: s.entryCount,
          horizonLabel: s.horizonLabel,
          reason: s.reason,
        })),
      });
    },
  );

  server.registerTool(
    'generate_guidance_prompt',
    {
      title: 'Generate External Research Guidance Prompt',
      description:
        'Generates EquityPeerPace’s structured deep-research management guidance prompt for 1 to 10 cached stocks so any external AI research tool can output JSON directly importable via save_manual_guidance.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .min(1)
          .max(10)
          .describe('1 to 10 cached stock tickers'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ tickers }) => {
      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length === 0) {
        return errText('None of the requested tickers are cached in the database.', { missingTickers });
      }
      const prompt =
        peers.length === 1
          ? buildSingleStockGuidancePrompt(peers[0])
          : buildBatchPeersGuidancePrompt(peers);
      return okJson({
        mode: peers.length === 1 ? 'single' : 'batch',
        tickers: peers.map((p) => p.ticker),
        missingTickers,
        prompt,
      });
    },
  );

  // =========================================================================
  // 4. SCREENER.IN MARKET EXPLORER TOOLS
  // =========================================================================

  server.registerTool(
    'browse_screener_market',
    {
      title: 'Browse Screener.in Market Industries',
      description:
        'Lists Screener.in industry sectors (company count, total/median market cap, median P/E, sales growth, OPM, ROCE, 1Y return) from the shared database cache, with search and sorting. Setting refresh=true fetches live from Screener.in (requires write access).',
      inputSchema: {
        query: z.string().max(80).optional().describe('Search substring on industry name (e.g. "Retail", "Banks", "IT")'),
        sortKey: z
          .enum(['name', 'companyCount', 'totalMarketCapCr', 'medianPe', 'salesGrowthPct', 'opmPct', 'rocePct', 'return1yPct'])
          .optional()
          .describe('Column to sort by (default totalMarketCapCr)'),
        direction: z.enum(['asc', 'desc']).optional().describe('Sort direction (default desc)'),
        limit: z.number().int().min(1).max(250).optional().describe('Max industries to return (default 50)'),
        refresh: z
          .boolean()
          .optional()
          .describe('Force live refresh from Screener.in /market/ (requires write access)'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ query, sortKey, direction, limit, refresh }) => {
      let directory = await repo.getMarketDirectory();
      if (refresh || !directory) {
        if (refresh) {
          const denied = requireWriteAccess(access, 'browse_screener_market (refresh=true)');
          if (denied) return denied;
        }
        if (!directory && !access.canWrite) {
          return errText(
            'Screener.in market directory is not cached in the shared database yet. Provide write authorization with refresh=true to fetch it live.',
            { requiresAuth: true },
          );
        }
        await stockService.acquireUpstreamPacingSlot();
        directory = await stockService.coalesce('screener:market:directory', async () => {
          const fresh = await fetchScreenerMarketDirectory();
          await repo.saveMarketDirectory(fresh);
          return fresh;
        });
      }

      const filtered = filterAndSortMarketIndustries(
        directory.industries,
        query ?? '',
        (sortKey ?? 'totalMarketCapCr') as MarketIndustrySortKey,
        direction ?? 'desc',
      );
      const maxRows = limit ?? 50;

      return okJson({
        fetchedAt: directory.fetchedAt,
        fromCache: !refresh,
        totalIndustries: directory.industries.length,
        matchedCount: filtered.length,
        industries: filtered.slice(0, maxRows),
      });
    },
  );

  server.registerTool(
    'get_screener_industry',
    {
      title: 'Get Companies in a Screener.in Industry',
      description:
        'Screens, filters, and sorts companies within a specific Screener.in /market/... industry path (e.g. from browse_screener_market), showing which stocks are already cached in EquityPeerPace. Setting refresh=true fetches live (requires write access).',
      inputSchema: {
        industryPath: z
          .string()
          .min(1)
          .max(200)
          .describe('Screener.in /market/... path or full https://www.screener.in/market/... URL'),
        page: z.number().int().min(1).max(10).optional().describe('Page number (1..10, default 1)'),
        query: z.string().max(80).optional().describe('Filter companies by name or ticker'),
        nseOnly: z.boolean().optional().describe('Hide numeric BSE-only codes (default false)'),
        minMarketCapCr: z.number().min(0).optional().describe('Minimum market cap in ₹ Cr'),
        maxPe: z.number().optional().describe('Maximum P/E ratio'),
        minRocePct: z.number().optional().describe('Minimum ROCE %'),
        sortKey: z
          .enum(['name', 'cmp', 'pe', 'marketCapCr', 'divYieldPct', 'npQtrCr', 'qtrProfitVarPct', 'salesQtrCr', 'qtrSalesVarPct', 'rocePct'])
          .optional()
          .describe('Column to sort by (default marketCapCr)'),
        direction: z.enum(['asc', 'desc']).optional().describe('Sort direction (default desc)'),
        refresh: z.boolean().optional().describe('Force live refresh from Screener.in (requires write access)'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({
      industryPath,
      page,
      query,
      nseOnly,
      minMarketCapCr,
      maxPe,
      minRocePct,
      sortKey,
      direction,
      refresh,
    }) => {
      let target;
      try {
        target = validateScreenerMarketPath(industryPath, page);
      } catch (err) {
        return errText(err instanceof Error ? err.message : 'Invalid Screener.in market path.');
      }

      const cacheKey = `${target.path}?page=${target.page}`;
      let detail = await repo.getMarketIndustry(cacheKey);
      if (refresh || !detail) {
        if (refresh) {
          const denied = requireWriteAccess(access, 'get_screener_industry (refresh=true)');
          if (denied) return denied;
        }
        if (!detail && !access.canWrite) {
          return errText(
            `Industry '${target.path}' (page ${target.page}) is not cached yet. Provide write authorization to fetch it live from Screener.in.`,
            { requiresAuth: true },
          );
        }
        await stockService.acquireUpstreamPacingSlot();
        detail = await stockService.coalesce(`screener:market:industry:${cacheKey}`, async () => {
          const fresh = await fetchScreenerIndustryCompanies(target.path, target.page);
          await repo.saveMarketIndustry(cacheKey, fresh);
          return fresh;
        });
      }

      const ranges: Partial<Record<MarketNumericColumnKey, NumericRangeInput>> = {};
      if (minMarketCapCr !== undefined && minMarketCapCr > 0) {
        ranges.marketCapCr = { min: String(minMarketCapCr), max: '' };
      }
      if (maxPe !== undefined) ranges.pe = { min: '', max: String(maxPe) };
      if (minRocePct !== undefined) ranges.rocePct = { min: String(minRocePct), max: '' };

      const filtered = filterAndSortMarketCompanies(
        detail.companies,
        {
          query: query ?? '',
          nseOnly: Boolean(nseOnly),
          minMcapPreset: 0,
          ranges,
        },
        {
          column: (sortKey ?? 'marketCapCr') as MarketCompanyColumnKey,
          direction: direction ?? 'desc',
        },
      );

      const cachedStocks = await repo.getAllStocks();

      return okJson({
        industryName: detail.industryName,
        industryPath: detail.industryPath,
        industryUrl: detail.industryUrl,
        page: detail.page,
        totalPages: detail.totalPages,
        fetchedAt: detail.fetchedAt,
        fromCache: !refresh,
        totalCompanies: detail.companies.length,
        matchedCount: filtered.length,
        companies: filtered.map((c) => ({
          ...c,
          isCachedInDb: Boolean(cachedStocks[c.ticker.toUpperCase()]),
        })),
      });
    },
  );

  // =========================================================================
  // 5. SAVED PEER LISTS & CHART SETTINGS TOOLS
  // =========================================================================

  server.registerTool(
    'list_peer_lists',
    {
      title: 'List Saved Peer Lists',
      description:
        'Returns saved peer lists from the shared database along with how many tickers in each list are already cached.',
      inputSchema: {
        query: z.string().max(80).optional().describe('Optional filter on list name, sector tag, or ticker'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ query }) => {
      const [lists, stocks] = await Promise.all([
        repo.getAllPeerLists(),
        repo.getAllStocks(),
      ]);
      const q = (query ?? '').trim().toLowerCase();

      const filtered = lists
        .filter((list) => {
          if (!q) return true;
          return (
            list.name.toLowerCase().includes(q) ||
            (list.sectorTag ?? '').toLowerCase().includes(q) ||
            list.tickers.some((t) => t.toLowerCase().includes(q))
          );
        })
        .map((list) => ({
          ...list,
          cachedTickerCount: list.tickers.filter((t) => Boolean(stocks[t.toUpperCase()])).length,
          missingTickers: list.tickers.filter((t) => !stocks[t.toUpperCase()]),
        }));

      return okJson({
        count: filtered.length,
        peerLists: filtered,
      });
    },
  );

  server.registerTool(
    'save_peer_list',
    {
      title: 'Create or Update Saved Peer List',
      description:
        'Creates or updates a saved peer basket (1 to 15 NSE/BSE tickers) in the shared database. Requires write access.',
      inputSchema: {
        id: z.string().max(128).optional().describe('Optional existing list ID to update (omit to create new)'),
        name: z.string().min(1).max(80).describe('Peer list name (e.g. "Value Retail India")'),
        tickers: z.array(z.string().min(1).max(30)).min(1).max(15).describe('1 to 15 NSE/BSE tickers'),
        sectorTag: z.string().max(60).optional().describe('Optional sector label'),
        notes: z.string().max(400).optional().describe('Optional study thesis/notes'),
        visibility: z.enum(['public', 'private']).optional().describe('List visibility (default public)'),
        pinned: z.boolean().optional().describe('Pin list to top of gallery'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ id, name, tickers, sectorTag, notes, visibility, pinned }) => {
      const denied = requireWriteAccess(access, 'save_peer_list');
      if (denied) return denied;

      const cleanTickers = cleanTickersList(tickers, 15);
      if (cleanTickers.length === 0) {
        return errText('Provide at least 1 valid stock ticker.');
      }

      const saved = await repo.upsertPeerList({
        ...(id?.trim() ? { id: id.trim() } : {}),
        name: name.trim().slice(0, 80),
        tickers: cleanTickers,
        ...(sectorTag?.trim() ? { sectorTag: sectorTag.trim().slice(0, 60) } : {}),
        ...(notes?.trim() ? { notes: notes.trim().slice(0, 400) } : {}),
        visibility: visibility === 'private' ? 'private' : 'public',
        pinned: Boolean(pinned),
        ownerLabel: access.actorLabel,
      });

      return okJson({ saved: true, peerList: saved });
    },
  );

  server.registerTool(
    'delete_peer_list',
    {
      title: 'Delete Saved Peer List',
      description: 'Deletes a saved peer list by ID from the shared database. Requires write access.',
      inputSchema: {
        id: z.string().min(1).max(128).describe('Peer list ID to delete'),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const denied = requireWriteAccess(access, 'delete_peer_list');
      if (denied) return denied;

      const deleted = await repo.deletePeerList(id.trim());
      if (!deleted) {
        return errText(`Peer list '${id}' was not found.`);
      }
      return okJson({ deleted: true, id: id.trim() });
    },
  );

  server.registerTool(
    'get_chart_settings',
    {
      title: 'Get Chart Settings',
      description:
        'Returns persisted workspace chart preferences (configured panes, timeframe, Fair Comparison, Multi Y-Axis, +45d reporting lag, guidance overlay, and whether panes are customized or sector-adaptive defaults).',
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async () => {
      const settings = await repo.getChartSettings('default');
      return okJson({
        chartSettings: settings ?? {
          panes: buildDefaultChartPanes(),
          timeframe: '3y',
          fairComparison: true,
          multiYAxis: false,
          reportingLagEnabled: true,
          showGuidanceOverlay: true,
          hasCustomizedPanes: false,
        },
        canonicalDefaultMetrics: DEFAULT_CHART_METRIC_KEYS,
      });
    },
  );

  server.registerTool(
    'update_chart_settings',
    {
      title: 'Update Chart Settings',
      description:
        'Updates workspace chart preferences (timeframe, Fair Comparison, Multi Y-Axis, reporting lag, guidance overlay, custom pane list, or resetToDefaultPanes=true). Requires write access.',
      inputSchema: {
        timeframe: z.enum(['1y', '3y', '5y']).optional(),
        fairComparison: z.boolean().optional(),
        multiYAxis: z.boolean().optional(),
        reportingLagEnabled: z.boolean().optional(),
        showGuidanceOverlay: z.boolean().optional(),
        paneMetrics: z
          .array(z.string().min(1).max(40))
          .min(2)
          .max(48)
          .optional()
          .describe('Optional ordered list of MetricKeys to set as custom chart panes'),
        resetToDefaultPanes: z
          .boolean()
          .optional()
          .describe('When true, restores the canonical 24-metric sector-adaptive default stack'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({
      timeframe,
      fairComparison,
      multiYAxis,
      reportingLagEnabled,
      showGuidanceOverlay,
      paneMetrics,
      resetToDefaultPanes,
    }) => {
      const denied = requireWriteAccess(access, 'update_chart_settings');
      if (denied) return denied;

      const existing = await repo.getChartSettings('default');
      let panes: ChartPaneConfig[] = existing?.panes ?? buildDefaultChartPanes();
      let hasCustomizedPanes = existing?.hasCustomizedPanes ?? false;

      if (resetToDefaultPanes) {
        panes = buildDefaultChartPanes();
        hasCustomizedPanes = false;
      } else if (paneMetrics && paneMetrics.length >= 2) {
        const invalid = paneMetrics.filter((m) => !VALID_METRIC_KEY_SET.has(m));
        if (invalid.length > 0) {
          return errText('One or more paneMetrics are invalid.', { invalid });
        }
        panes = paneMetrics.map((m, idx) => ({
          id: `pane-mcp-${idx + 1}-${m}`,
          metric: m as MetricKey,
        }));
        hasCustomizedPanes = true;
      }

      const next: UserChartSettings = {
        panes,
        timeframe: timeframe ?? existing?.timeframe ?? '3y',
        fairComparison: fairComparison ?? existing?.fairComparison ?? true,
        multiYAxis: multiYAxis ?? existing?.multiYAxis ?? false,
        reportingLagEnabled: reportingLagEnabled ?? existing?.reportingLagEnabled ?? true,
        showGuidanceOverlay: showGuidanceOverlay ?? existing?.showGuidanceOverlay ?? true,
        hasCustomizedPanes,
      };

      const saved = await repo.saveChartSettings(next, 'default');
      return okJson({ saved: true, chartSettings: saved });
    },
  );

  // =========================================================================
  // 6. UPSTREAM FETCH, AI GUIDANCE & DATA IMPORT TOOLS (WRITE-GATED)
  // =========================================================================

  server.registerTool(
    'fetch_stock',
    {
      title: 'Fetch or Refresh Stock Live Data',
      description:
        'Fetches live fundamentals from Screener.in and/or weekly split-adjusted prices (Yahoo Finance -> Moneycontrol -> Groww) and saves them atomically into the shared database. Requires write access.',
      inputSchema: {
        ticker: z.string().min(1).max(30).describe('NSE/BSE stock ticker (e.g. DMART, TCS, HDFCBANK)'),
        scope: z
          .enum(['all', 'fundamentals', 'prices'])
          .optional()
          .describe('Fetch scope: all (fundamentals + prices), fundamentals only, or prices only (default all)'),
        range: z
          .enum(['1y', '3y', '5y', '10y'])
          .optional()
          .describe('Weekly price history window (default 5y)'),
      },
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    async ({ ticker, scope, range }) => {
      const denied = requireWriteAccess(access, 'fetch_stock');
      if (denied) return denied;

      const clean = sanitizeTicker(ticker);
      if (!clean) return errText('Provide a valid stock ticker.');

      const fetchScope = scope ?? 'all';
      const priceRange = range ?? '5y';

      try {
        const outcome =
          fetchScope === 'fundamentals'
            ? await stockService.refetchFundamentals(clean)
            : fetchScope === 'prices'
              ? await stockService.refetchPrices(clean, priceRange)
              : await stockService.fetchAndStoreStockAll(clean, priceRange);

        if (outcome.peer) {
          await repo.resolveStockRequestsForTicker(
            clean,
            'Fetched and added to the shared database via MCP.',
          );
        }

        return okJson({
          ticker: outcome.ticker,
          scope: outcome.scope,
          skippedCooldown: Boolean(outcome.skippedCooldown),
          warning: outcome.warning ?? null,
          fetchedAt: outcome.fetchedAt,
          companyName: outcome.peer?.companyName ?? null,
          latestPrice: outcome.peer?.latestPrice ?? null,
          marketCapCr: outcome.peer?.screener.topRatios.marketCapCr ?? null,
          weeklyPricePoints: outcome.peer?.weeklyPrices.length ?? 0,
          priceSource: outcome.peer?.priceSource ?? null,
        });
      } catch (err) {
        return errText(err instanceof Error ? err.message : `Failed to fetch ${clean}.`);
      }
    },
  );

  server.registerTool(
    'extract_ai_guidance',
    {
      title: 'Extract AI Management Guidance (Gemini + Search)',
      description:
        'Runs server-side Gemini AI + Google Search grounding to extract historical and forward management guidance (entries, Q1->Q4 revision trails, unit drivers, citations) for a cached stock, archiving any prior AI snapshot and preserving manual/document entries. Requires write access.',
      inputSchema: {
        ticker: z.string().min(1).max(30).describe('Cached stock ticker (e.g. TRENT)'),
      },
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    async ({ ticker }) => {
      const denied = requireWriteAccess(access, 'extract_ai_guidance');
      if (denied) return denied;

      const clean = sanitizeTicker(ticker);
      if (!clean) return errText('Provide a valid stock ticker.');

      const peer = await repo.getStock(clean);
      if (!peer) {
        return errText(`Stock '${clean}' must be cached in the database first. Call fetch_stock first.`);
      }

      const baseline = getLatestTtmBaseline(peer);
      const plCols = peer.screener.profitLoss.columns.filter((c) => parsePeriodEndMs(c) !== null);
      const latestFyLabel = plCols.length > 0 ? plCols[plCols.length - 1].trim() : null;

      try {
        const outcome = await stockService.refetchGuidance({
          ticker: clean,
          companyName: peer.companyName,
          latestPrice: peer.latestPrice,
          ttmSalesCr: baseline.sales,
          ttmOpmPct: baseline.opmPct,
          ttmNetProfitCr: baseline.netProfit,
          ttmEps: baseline.eps,
          ...(latestFyLabel ? { latestFyLabel } : {}),
          recentQuarters: extractRecentQuarters(peer),
        });

        return okJson({
          ticker: clean,
          skippedCooldown: Boolean(outcome.skippedCooldown),
          fetchedAt: outcome.fetchedAt,
          archivedSnapshotId: outcome.archivedSnapshot?.id ?? null,
          horizonLabel: outcome.guidance?.horizonLabel ?? null,
          entryCount: outcome.guidance?.entries.length ?? 0,
          driverCount: outcome.guidance?.drivers.length ?? 0,
          sourceCount: outcome.guidance?.sources.length ?? 0,
          sourceSummary: outcome.guidance?.sourceSummary ?? null,
        });
      } catch (err) {
        return errText(err instanceof Error ? err.message : `Failed to extract AI guidance for ${clean}.`);
      }
    },
  );

  server.registerTool(
    'save_manual_guidance',
    {
      title: 'Import or Merge Structured Management Guidance JSON',
      description:
        'Parses and merges structured management guidance JSON (supporting EquityPeerPace external LLM JSON output or direct ManagementGuidance JSON) into the shared database for one or more stocks. Requires write access.',
      inputSchema: {
        rawJson: z
          .string()
          .min(2)
          .max(500_000)
          .describe('JSON string containing management guidance payload (single stock, ticker map, or array)'),
        fallbackTicker: z
          .string()
          .max(30)
          .optional()
          .describe('Optional fallback ticker if the JSON omits top-level ticker'),
        replaceExisting: z
          .boolean()
          .optional()
          .describe('If false (default), merges non-destructively with existing guidance; if true, replaces stored guidance'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ rawJson, fallbackTicker, replaceExisting }) => {
      const denied = requireWriteAccess(access, 'save_manual_guidance');
      if (denied) return denied;

      try {
        const allStocks = Object.values(await repo.getAllStocks());
        const parsed = parseExternalLlmGuidanceText(rawJson, {
          fallbackTicker: fallbackTicker ? sanitizeTicker(fallbackTicker) ?? undefined : undefined,
          peers: allStocks,
        });

        if (parsed.importedCount === 0) {
          return errText('No valid guidance entries were found in the supplied JSON.', {
            warnings: parsed.warnings,
          });
        }

        const savedTickers: string[] = [];
        for (const [ticker, incoming] of Object.entries(parsed.guidanceByTicker)) {
          const existing = replaceExisting ? null : await repo.getGuidance(ticker);
          const merged = existing
            ? mergeManagementGuidance(existing, incoming)
            : normalizeManagementGuidance(incoming);
          await repo.saveGuidance({
            ...merged,
            ticker,
            isUserCustomized: true,
          });
          savedTickers.push(ticker);
        }

        return okJson({
          saved: true,
          importedCount: savedTickers.length,
          savedTickers,
          summaries: parsed.summaries,
          warnings: parsed.warnings,
        });
      } catch (err) {
        return errText(err instanceof Error ? err.message : 'Unable to parse or save guidance JSON.');
      }
    },
  );

  server.registerTool(
    'restore_guidance_snapshot',
    {
      title: 'Restore Archived AI Guidance Snapshot',
      description:
        'Restores a previous archived AI guidance snapshot for a stock while preserving all manual and document entries untouched. Requires write access.',
      inputSchema: {
        ticker: z.string().min(1).max(30).describe('Stock ticker'),
        snapshotId: z.string().min(1).max(128).describe('Archived snapshot ID (from analyze_guidance)'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ ticker, snapshotId }) => {
      const denied = requireWriteAccess(access, 'restore_guidance_snapshot');
      if (denied) return denied;

      const clean = sanitizeTicker(ticker);
      if (!clean) return errText('Provide a valid stock ticker.');

      const restored = await repo.restoreGuidanceSnapshotById(clean, snapshotId.trim());
      if (!restored) {
        return errText(`Guidance snapshot '${snapshotId}' was not found for '${clean}'.`);
      }
      return okJson({
        restored: true,
        ticker: clean,
        snapshotId: snapshotId.trim(),
        entryCount: restored.entries.length,
        driverCount: restored.drivers.length,
      });
    },
  );

  server.registerTool(
    'import_price_csv',
    {
      title: 'Import Historical Price CSV',
      description:
        'Parses historical Date/Close CSV text (NSE, BSE, Yahoo Finance, Investing.com) into canonical split-adjusted weekly closes and updates a cached stock in the shared database. Requires write access.',
      inputSchema: {
        ticker: z.string().min(1).max(30).describe('Cached stock ticker'),
        csvText: z.string().min(10).max(2_000_000).describe('Raw CSV text with Date and Close columns'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ ticker, csvText }) => {
      const denied = requireWriteAccess(access, 'import_price_csv');
      if (denied) return denied;

      const clean = sanitizeTicker(ticker);
      if (!clean) return errText('Provide a valid stock ticker.');
      const existing = await repo.getStock(clean);
      if (!existing) {
        return errText(`Stock '${clean}' is not cached in the database yet. Import or fetch fundamentals first.`);
      }

      try {
        const parsed = parsePriceHistoryCsv(csvText, clean);
        const nowIso = new Date().toISOString();
        const updated = await repo.updateStockPrices(clean, {
          yahooSymbol: existing.yahooSymbol,
          latestPrice: parsed.latestPrice,
          dayChangePct: existing.dayChangePct,
          currency: existing.currency || 'INR',
          weeklyPrices: parsed.weeklyPrices,
          priceSource: 'csv',
          sourceNote: `Weekly prices imported from CSV (${parsed.dateRangeLabel})`,
          fetchedAt: nowIso,
        });

        return okJson({
          imported: true,
          ticker: clean,
          weeklyPointCount: parsed.weeklyPrices.length,
          parsedRowCount: parsed.rawRowCount,
          latestPrice: parsed.latestPrice,
          dateRangeLabel: parsed.dateRangeLabel,
          updatedAt: updated?.pricesFetchedAt ?? nowIso,
        });
      } catch (err) {
        return errText(err instanceof Error ? err.message : 'Unable to parse price history CSV.');
      }
    },
  );

  server.registerTool(
    'import_screener_html',
    {
      title: 'Import Saved Screener.in Company HTML',
      description:
        'Parses a saved Screener.in company webpage HTML string into 1st-level financial tables and saves fundamentals into the shared database. Requires write access.',
      inputSchema: {
        html: z.string().min(100).max(6_000_000).describe('Raw Screener.in company page HTML'),
        ticker: z.string().max(30).optional().describe('Optional ticker hint if not inferable from HTML'),
        fileName: z.string().max(120).optional().describe('Optional source filename hint (e.g. TRENT.html)'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ html, ticker, fileName }) => {
      const denied = requireWriteAccess(access, 'import_screener_html');
      if (denied) return denied;

      try {
        const screener = parseUploadedScreenerHtml(html, ticker, fileName);
        const nowIso = new Date().toISOString();
        const saved = await repo.updateStockFundamentals(screener.ticker, screener, {
          dataSource: 'screener_html',
          fetchedAt: nowIso,
        });
        await repo.resolveStockRequestsForTicker(
          screener.ticker,
          'Imported from Screener.in HTML via MCP.',
        );

        return okJson({
          imported: true,
          ticker: saved.ticker,
          companyName: saved.companyName,
          sourceType: saved.screener.sourceType,
          latestQuarter: summarizeLatestQuarter(saved),
          marketCapCr: saved.screener.topRatios.marketCapCr,
          fetchedAt: nowIso,
        });
      } catch (err) {
        return errText(err instanceof Error ? err.message : 'Unable to parse Screener.in HTML.');
      }
    },
  );

  // =========================================================================
  // 7. COMMUNITY ROADMAP, STOCK QUEUE & ADMIN INBOX TOOLS
  // =========================================================================

  server.registerTool(
    'list_public_roadmap_and_requests',
    {
      title: 'List Public Roadmap & Stock Fetch Queue',
      description:
        'Returns the public feature roadmap (sorted by upvotes or newest) and the public stock fetch request queue (all PII stripped).',
      inputSchema: {
        roadmapSort: z.enum(['top', 'newest']).optional().describe('Sort order for feature roadmap (default top)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ roadmapSort }) => {
      const [roadmap, stockRequests] = await Promise.all([
        repo.getPublicRoadmapItems(null, roadmapSort ?? 'top'),
        repo.getPublicStockRequestQueue(),
      ]);

      return okJson({
        roadmapCount: roadmap.length,
        roadmap,
        stockRequestCount: stockRequests.length,
        stockRequests,
      });
    },
  );

  server.registerTool(
    'submit_feedback',
    {
      title: 'Submit Feedback, Feature Idea, or Stock Request',
      description:
        'Submits a structured bug report, feature request, stock fetch request, guidance correction, or general message into the shared workspace database. Requires write access.',
      inputSchema: {
        category: z.enum([
          'bug_report',
          'feature_request',
          'stock_request',
          'guidance_correction',
          'general_message',
        ]),
        title: z.string().min(3).max(120).describe('Short summary title'),
        description: z.string().min(5).max(2000).describe('Detailed description'),
        requestedTicker: z
          .string()
          .max(24)
          .optional()
          .describe('Stock ticker (required for stock_request)'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ category, title, description, requestedTicker }) => {
      const denied = requireWriteAccess(access, 'submit_feedback');
      if (denied) return denied;

      const validation = validateFeedbackSubmission({
        category: category as FeedbackCategory,
        title,
        description,
        requestedTicker,
      });
      if (!validation.ok) {
        return errText(validation.error);
      }

      const normalizedTicker = requestedTicker ? normalizeFeedbackTicker(requestedTicker) : null;
      const created = await repo.createFeedbackItem(
        {
          ...validation.value,
          requestedTicker: normalizedTicker ?? validation.value.requestedTicker,
        },
        {
          authorName: access.actorLabel,
          authorUid: `mcp_${access.authMethod}`,
        },
      );

      const publicView =
        created.item.category === 'stock_request'
          ? stripFeedbackItemForStockQueue(created.item, null)
          : created.item.isPublicRoadmap
            ? stripFeedbackItemForPublicRoadmap(created.item, false)
            : {
                id: created.item.id,
                category: created.item.category,
                title: created.item.title,
                adminStatus: created.item.adminStatus,
                createdAt: created.item.createdAt,
              };

      return okJson({
        submitted: true,
        deduplicated: created.mergedExistingRequest,
        item: publicView,
      });
    },
  );

  server.registerTool(
    'manage_admin_inbox',
    {
      title: 'List or Update Admin Feedback Inbox',
      description:
        'Admin triage tool to list feedback/stock-request inbox items or update an item’s adminStatus, roadmapStatus, isPublicRoadmap visibility, or adminReplyNote. Requires write access.',
      inputSchema: {
        action: z.enum(['list', 'update']).describe('Action to perform: list or update'),
        category: z
          .enum(['all', 'bug_report', 'feature_request', 'stock_request', 'guidance_correction', 'general_message'])
          .optional()
          .describe('Filter category when action=list'),
        adminStatus: z
          .enum(['all', 'new', 'reviewed', 'in_progress', 'resolved', 'archived'])
          .optional()
          .describe('Filter status when action=list'),
        itemId: z.string().max(128).optional().describe('Inbox item ID (required when action=update)'),
        setAdminStatus: z
          .enum(['new', 'reviewed', 'in_progress', 'resolved', 'archived'])
          .optional()
          .describe('New adminStatus when action=update'),
        setRoadmapStatus: z
          .enum(['under_review', 'planned', 'in_progress', 'shipped'])
          .optional()
          .describe('New roadmapStatus when action=update'),
        setIsPublicRoadmap: z.boolean().optional().describe('Publish/unpublish to public roadmap'),
        setAdminReplyNote: z.string().max(1000).optional().describe('Admin reply note shown to users'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({
      action,
      category,
      adminStatus,
      itemId,
      setAdminStatus,
      setRoadmapStatus,
      setIsPublicRoadmap,
      setAdminReplyNote,
    }) => {
      const denied = requireWriteAccess(access, 'manage_admin_inbox');
      if (denied) return denied;

      if (action === 'list') {
        const [items, counts] = await Promise.all([
          repo.getAdminInboxItems({
            category: category && category !== 'all' ? (category as FeedbackCategory) : undefined,
            adminStatus:
              adminStatus && adminStatus !== 'all' ? (adminStatus as FeedbackAdminStatus) : undefined,
          }),
          repo.getAdminInboxCounts(),
        ]);

        // Strip raw contactEmail / authorUid even for AI agents unless needed for triage
        return okJson({
          counts,
          total: items.length,
          items: items.map((item) => ({
            id: item.id,
            category: item.category,
            title: item.title,
            description: item.description,
            requestedTicker: item.requestedTicker,
            authorName: item.authorName,
            adminStatus: item.adminStatus,
            roadmapStatus: item.roadmapStatus,
            isPublicRoadmap: item.isPublicRoadmap,
            adminReplyNote: item.adminReplyNote,
            upvoteCount: item.upvoteCount,
            requestCount: item.requestCount,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          })),
        });
      }

      if (!itemId?.trim()) {
        return errText('itemId is required when action is "update".');
      }
      if (setAdminStatus && !isValidFeedbackAdminStatus(setAdminStatus)) {
        return errText('Invalid adminStatus.');
      }
      if (setRoadmapStatus && !isValidRoadmapStatus(setRoadmapStatus)) {
        return errText('Invalid roadmapStatus.');
      }

      const updated = await repo.updateAdminInboxItem(itemId.trim(), {
        ...(setAdminStatus ? { adminStatus: setAdminStatus as FeedbackAdminStatus } : {}),
        ...(setRoadmapStatus ? { roadmapStatus: setRoadmapStatus as RoadmapStatus } : {}),
        ...(typeof setIsPublicRoadmap === 'boolean' ? { isPublicRoadmap: setIsPublicRoadmap } : {}),
        ...(setAdminReplyNote !== undefined ? { adminReplyNote: setAdminReplyNote } : {}),
      });

      if (!updated) {
        return errText(`Inbox item '${itemId}' was not found.`);
      }

      return okJson({
        updated: true,
        item: {
          id: updated.id,
          category: updated.category,
          title: updated.title,
          adminStatus: updated.adminStatus,
          roadmapStatus: updated.roadmapStatus,
          isPublicRoadmap: updated.isPublicRoadmap,
          adminReplyNote: updated.adminReplyNote,
          updatedAt: updated.updatedAt,
        },
      });
    },
  );

  // =========================================================================
  // 8. MCP RESOURCES
  // =========================================================================

  server.registerResource(
    'workspace-summary',
    'equitypeerpace://workspace/summary',
    {
      title: 'Workspace Summary',
      description: 'Live summary of EquityPeerPace cached stocks, peer lists, guidance count, and chart settings.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const [stats, stocks, peerLists, chartSettings] = await Promise.all([
        repo.getDbStats(),
        repo.getAllStocks(),
        repo.getAllPeerLists(),
        repo.getChartSettings('default'),
      ]);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                app: 'EquityPeerPace',
                databaseDriver: driver,
                stats,
                cachedTickers: Object.keys(stocks).sort(),
                savedPeerListCount: peerLists.length,
                chartSettings,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerResource(
    'metrics-catalog',
    'equitypeerpace://metrics/catalog',
    {
      title: 'Chart Metrics Catalog',
      description: 'Complete catalog of all 66+ chartable financial/valuation metrics, guides, and the 24 default chart keys.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              categories: METRIC_CATEGORIES,
              defaultChartMetricKeys: DEFAULT_CHART_METRIC_KEYS,
              metrics: METRIC_OPTIONS.map((m) => ({
                ...m,
                guide: METRIC_GUIDES[m.key],
              })),
            },
            null,
            2,
          ),
        },
      ],
    }),
  );

  server.registerResource(
    'peer-lists',
    'equitypeerpace://peer-lists',
    {
      title: 'Saved Peer Lists',
      description: 'All saved peer lists in the shared database.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const lists = await repo.getAllPeerLists();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(lists, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    'cached-stock',
    new ResourceTemplate('equitypeerpace://stocks/{ticker}', {
      list: async () => {
        const stocks = await repo.getAllStocks();
        return {
          resources: Object.values(stocks).map((p) => ({
            uri: `equitypeerpace://stocks/${encodeURIComponent(p.ticker)}`,
            name: `${p.ticker} — ${p.companyName}`,
            description: `Cached fundamentals, ratios, and price summary for ${p.companyName} (${p.ticker})`,
            mimeType: 'application/json',
          })),
        };
      },
    }),
    {
      title: 'Cached Stock Profile',
      description: 'Cached ratios, TTM fundamentals, recent quarters, and guidance summary for an Indian equity ticker.',
      mimeType: 'application/json',
    },
    async (uri, variables) => {
      const ticker = sanitizeTicker(String(variables.ticker ?? ''));
      const peer = ticker ? await repo.getStock(ticker) : null;
      if (!peer) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'application/json',
              text: JSON.stringify({ error: `Stock '${ticker || variables.ticker}' is not cached.` }),
            },
          ],
        };
      }
      const guidance = await repo.getGuidance(peer.ticker);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                ticker: peer.ticker,
                companyName: peer.companyName,
                sourceType: peer.screener.sourceType,
                latestPrice: peer.latestPrice ?? peer.screener.topRatios.currentPrice,
                topRatios: peer.screener.topRatios,
                ttmBaseline: getLatestTtmBaseline(peer),
                recentQuarters: extractRecentQuarters(peer),
                guidanceCredibility: computeGuidanceCredibility(peer, guidance),
                fetchedAt: peer.fetchedAt,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerResource(
    'project-doc',
    new ResourceTemplate('equitypeerpace://docs/{doc}', {
      list: async () => ({
        resources: Object.entries(ALLOWED_DOC_KEYS).map(([key, meta]) => ({
          uri: `equitypeerpace://docs/${key}`,
          name: `${key} — ${meta.title}`,
          description: `EquityPeerPace ${meta.title} (/docs/${meta.fileName})`,
          mimeType: 'text/markdown',
        })),
      }),
    }),
    {
      title: 'EquityPeerPace Specification Docs',
      description: 'Project Markdown specifications: RS, FS, DS, UM, TP, and MCP.',
      mimeType: 'text/markdown',
    },
    async (uri, variables) => {
      const docKey = String(variables.doc ?? '');
      const doc = readSafeDocMarkdown(docKey);
      if (!doc) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'text/plain',
              text: `Unknown document '${docKey}'. Allowed keys: ${Object.keys(ALLOWED_DOC_KEYS).join(', ')}.`,
            },
          ],
        };
      }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/markdown',
            text: doc.markdown,
          },
        ],
      };
    },
  );

  // =========================================================================
  // 9. MCP PROMPTS (GUIDED EQUITY RESEARCH WORKFLOWS)
  // =========================================================================

  server.registerPrompt(
    'peer-comparison-brief',
    {
      title: 'Peer Comparison Research Brief',
      description:
        'Runs a comprehensive institutional equity peer comparison across cached Indian stocks using compare_peers, compute_price_correlation, get_chart_series, and analyze_guidance.',
      argsSchema: {
        tickers: z.string().describe('Comma-separated NSE/BSE tickers (e.g. "TRENT, V2RETAIL, VMART, STYLEBAAZA")'),
        focalTicker: z.string().optional().describe('Optional focal stock ticker to benchmark against peer average'),
      },
    },
    ({ tickers, focalTicker }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Prepare a concise, institutional-grade Indian equity peer comparison brief for: ${tickers}${
                focalTicker ? ` (focal stock: ${focalTicker})` : ''
              }.`,
              '',
              'Use the EquityPeerPace MCP tools in order:',
              '1. Call `compare_peers` to retrieve TTM financials, valuation multiples, 5-tier percentile heatmap scores, and the 5-axis Focal vs. Peer Average radar.',
              '2. Call `compute_price_correlation` (3Y, clustered) to highlight co-movement and diversification within the basket.',
              '3. Call `get_chart_series` for `["stock_price", "q_sales", "q_opm", "val_q_pe"]` (timeframe `3y`, `fairComparison: true`) to summarize relative trajectory.',
              '4. Call `analyze_guidance` for the focal stock (and peers with recorded guidance) to evaluate forward outlook and management credibility.',
              '5. Present a crisp markdown summary table, key strengths/risks, valuation vs. growth positioning, and any missing cached stocks.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'guidance-credibility-audit',
    {
      title: 'Management Guidance Credibility Audit',
      description:
        'Audits a company’s historical management guidance promise-vs-delivery track record, revision direction, drift bias, and forward P&L projections.',
      argsSchema: {
        ticker: z.string().describe('NSE/BSE stock ticker (e.g. TRENT)'),
      },
    },
    ({ ticker }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Conduct a management guidance credibility audit for ${ticker}.`,
              '',
              '1. Call `get_stock_profile` and `analyze_guidance` for this ticker.',
              '2. Summarize overall hit rate, management style (Conservative / Accurate / Aggressive / Mixed), and quarter-by-quarter reliability heatmap outcomes.',
              '3. Highlight metric-level drift bias (actual minus guided mid %) and any recent guidance raises or cuts across Q1→Q4 calls.',
              '4. Summarize forward projected P&L ranges and underlying unit operating drivers.',
              '5. If no guidance exists yet, offer to run `extract_ai_guidance` or generate a research prompt via `generate_guidance_prompt`.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'sector-screening-workflow',
    {
      title: 'Screener.in Sector Screening Workflow',
      description:
        'Discovers an Indian equity sector on Screener.in, screens top companies by market cap/ROCE/P/E, checks cache coverage, and builds a peer comparison.',
      argsSchema: {
        industryQuery: z.string().describe('Sector or industry keyword (e.g. "Retail", "Diagnostics", "IT", "Banks")'),
        maxPeers: z.string().optional().describe('Target number of top peers to compare (default "4")'),
      },
    },
    ({ industryQuery, maxPeers }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Screen the "${industryQuery}" sector in EquityPeerPace and select up to ${maxPeers || '4'} leading peers.`,
              '',
              '1. Call `browse_screener_market` with `query` to find the matching industry path.',
              '2. Call `get_screener_industry` sorted by `marketCapCr` descending (with `nseOnly: true`) to see top companies and which tickers are already cached.',
              '3. For already-cached tickers, call `compare_peers` immediately; for uncached tickers, report which ones can be fetched via `fetch_stock` (if write access is enabled) or requested via `submit_feedback`.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  return server;
}
