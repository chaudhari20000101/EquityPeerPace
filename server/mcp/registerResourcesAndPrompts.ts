import { ResourceTemplate, type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  DEFAULT_CHART_METRIC_KEYS,
  METRIC_CATEGORIES,
  METRIC_OPTIONS,
  getLatestTtmBaseline,
} from '../../src/utils/valuation.ts';
import { computeGuidanceCredibility } from '../../src/utils/guidance.ts';
import { getMetricGuide } from '../../src/utils/metricGuides.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import {
  ALLOWED_DOC_KEYS,
  extractRecentQuarters,
  readSafeDocMarkdown,
  type McpServerDeps,
} from './mcpShared.ts';

export function registerResourcesAndPrompts(server: McpServer, deps: McpServerDeps): void {
  const { repo, driver } = deps;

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
                guide: getMetricGuide(m.key),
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
}
