import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CompanyPeerData } from '../../src/types/financial.ts';
import { METRIC_OPTIONS, findRowByKeywords, parsePeriodEndMs } from '../../src/utils/valuation.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import type { SharedStockService } from '../stockService.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import type { McpAccessContext } from './auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DOCS_DIR = path.resolve(__dirname, '../../docs');

export const ALLOWED_DOC_KEYS: Record<string, { fileName: string; title: string }> = {
  RS: { fileName: 'RS.md', title: 'Requirements Specification' },
  FS: { fileName: 'FS.md', title: 'Functional Specification' },
  DS: { fileName: 'DS.md', title: 'Design Specification' },
  UM: { fileName: 'UM.md', title: 'User Manual' },
  TP: { fileName: 'TP.md', title: 'Test Plan' },
  MCP: { fileName: 'MCP.md', title: 'MCP Server Integration Guide' },
};

export const VALID_METRIC_KEY_SET = new Set<string>(METRIC_OPTIONS.map((m) => m.key));

export const SCREENER_SECTIONS = [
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

export type ToolTextResult = {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
};

export function okJson(payload: unknown): ToolTextResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
  };
}

export function errText(message: string, details?: Record<string, unknown>): ToolTextResult {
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

export function requireWriteAccess(access: McpAccessContext, actionName: string): ToolTextResult | null {
  if (access.canWrite) return null;
  return errText(
    `Write or upstream-fetch authorization required to run '${actionName}'. Supply 'Authorization: Bearer <MCP_API_KEY>' (or an Admin session / Admin Firebase ID token) over HTTP, or run the local stdio MCP server.`,
    {
      requiresAuth: true,
      currentAccess: access.actorLabel,
    },
  );
}

export function cleanTickersList(rawTickers: string[], maxCount?: number): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of rawTickers) {
    const t = sanitizeTicker(raw);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    clean.push(t);
    if (maxCount !== undefined && clean.length >= maxCount) break;
  }
  return clean;
}

export function summarizeLatestQuarter(peer: CompanyPeerData): string | null {
  const cols = peer.screener.quarters.columns.filter((c) => parsePeriodEndMs(c) !== null);
  return cols.length > 0 ? cols[cols.length - 1].trim() : null;
}

export function extractRecentQuarters(peer: CompanyPeerData) {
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

export function downsampleArray<T>(items: T[], maxPoints: number): T[] {
  if (items.length <= maxPoints || maxPoints <= 2) return items;
  const result: T[] = [];
  const step = (items.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    result.push(items[Math.round(i * step)]);
  }
  return result;
}

export async function resolveCachedPeers(
  repo: WorkspaceRepository,
  rawTickers: string[],
): Promise<{ peers: CompanyPeerData[]; missingTickers: string[] }> {
  const tickers = cleanTickersList(rawTickers);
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

export function readSafeDocMarkdown(
  docKeyRaw: string,
): { key: string; title: string; fileName: string; markdown: string } | null {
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
