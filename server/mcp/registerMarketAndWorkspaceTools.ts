import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  filterAndSortMarketCompanies,
  filterAndSortMarketIndustries,
  type MarketCompanyColumnKey,
  type MarketIndustrySortKey,
  type MarketNumericColumnKey,
  type NumericRangeInput,
} from '../../src/utils/screenerMarketFilter.ts';
import {
  fetchScreenerIndustryCompanies,
  fetchScreenerMarketDirectory,
  validateScreenerMarketPath,
} from '../screenerMarket.ts';
import {
  errText,
  okJson,
  requireWriteAccess,
  type McpServerDeps,
} from './mcpShared.ts';
import { registerWorkspaceTools } from './registerWorkspaceTools.ts';

export function registerMarketAndWorkspaceTools(server: McpServer, deps: McpServerDeps): void {
  const { repo, stockService, access } = deps;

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

  registerWorkspaceTools(server, deps);
}
