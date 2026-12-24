import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { parseUploadedScreenerHtml, sanitizeTicker } from '../screenerParser.ts';
import { parsePriceHistoryCsv } from '../yahooFinance.ts';
import {
  errText,
  okJson,
  requireWriteAccess,
  summarizeLatestQuarter,
  type McpServerDeps,
} from './mcpShared.ts';

export function registerStockImportTools(server: McpServer, deps: McpServerDeps): void {
  const { repo, access } = deps;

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
