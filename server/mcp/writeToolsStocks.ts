import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getLatestTtmBaseline, parsePeriodEndMs } from '../../src/utils/valuation.ts';
import {
  mergeManagementGuidance,
  normalizeManagementGuidance,
} from '../../src/utils/guidance.ts';
import { parseExternalLlmGuidanceText } from '../../src/utils/guidancePrompt.ts';
import { parseUploadedScreenerHtml, sanitizeTicker } from '../screenerParser.ts';
import { parsePriceHistoryCsv } from '../yahooFinance.ts';
import {
  errText,
  extractRecentQuarters,
  okJson,
  requireWriteAccess,
  summarizeLatestQuarter,
  type McpServerDeps,
} from './mcpShared.ts';

export function registerStockWriteTools(server: McpServer, deps: McpServerDeps): void {
  const { repo, stockService, access } = deps;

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
}
