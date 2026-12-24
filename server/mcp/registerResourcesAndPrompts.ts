import { ResourceTemplate, type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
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
import { registerMcpPrompts } from './registerPrompts.ts';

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

  registerMcpPrompts(server);
}
