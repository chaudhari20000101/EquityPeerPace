import type { Express, Request, Response } from 'express';
import type {
  CompanyPeerData,
  ImportPriceCsvResponse,
  ImportScreenerHtmlResponse,
  ManagementGuidance,
  PeerFetchError,
  PriceDataSource,
  SavedPeerList,
} from '../../src/types/financial.ts';
import { sleepMs, parseRangeParam } from '../httpHelpers.ts';
import { parseUploadedScreenerHtml, sanitizeTicker } from '../screenerParser.ts';
import { fetchWeeklyPricesWithFallback, parsePriceHistoryCsv } from '../yahooFinance.ts';
import type { PeerAndStockRoutesDeps } from './peerAndStockRoutes.ts';

export function registerStockImportRoutes(
  app: Express,
  deps: PeerAndStockRoutesDeps,
): void {
  const { repo, adminAuth, invalidateBootstrapCache, buildAdminStatus } = deps;

  // One-click Admin migration from existing Browser IndexedDB into Turso/SQLite (zero scraping)
  app.post(
    '/api/db/import-local',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          peers?: unknown;
          guidanceByTicker?: unknown;
          savedPeerLists?: unknown;
        };

        let importedStocks = 0;
        let importedGuidance = 0;
        let importedLists = 0;

        if (body.peers && typeof body.peers === 'object' && !Array.isArray(body.peers)) {
          for (const candidate of Object.values(body.peers as Record<string, unknown>)) {
            if (!candidate || typeof candidate !== 'object') continue;
            const peer = candidate as CompanyPeerData;
            const cleanTicker = sanitizeTicker(peer.ticker || '');
            if (!cleanTicker || !peer.screener) continue;
            await repo.upsertStock({ ...peer, ticker: cleanTicker });
            importedStocks++;
          }
        }

        if (
          body.guidanceByTicker &&
          typeof body.guidanceByTicker === 'object' &&
          !Array.isArray(body.guidanceByTicker)
        ) {
          for (const [key, candidate] of Object.entries(
            body.guidanceByTicker as Record<string, unknown>,
          )) {
            if (!candidate || typeof candidate !== 'object') continue;
            const g = candidate as ManagementGuidance;
            const cleanTicker = sanitizeTicker(g.ticker || key);
            if (!cleanTicker) continue;
            await repo.saveGuidance({ ...g, ticker: cleanTicker });
            importedGuidance++;
          }
        }

        if (Array.isArray(body.savedPeerLists)) {
          for (const list of body.savedPeerLists) {
            if (!list || typeof list !== 'object') continue;
            const saved = await repo.upsertPeerList(list as Partial<SavedPeerList>);
            if (saved) importedLists++;
          }
        }

        invalidateBootstrapCache();
        res.json({
          ok: true,
          importedStocks,
          importedGuidance,
          importedLists,
          adminStatus: await buildAdminStatus(req),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sync local data into database.';
        res.status(500).json({ error: msg });
      }
    },
  );

  // Saved Screener.in HTML page importer (persists directly into Turso/SQLite DB)
  app.post('/api/peers/import-html', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        files?: unknown;
        fetchYahooPrices?: unknown;
        range?: unknown;
      };

      if (!Array.isArray(body?.files) || body.files.length === 0) {
        res.status(400).json({ error: 'Select at least one saved Screener.in .html file.' });
        return;
      }

      const range = parseRangeParam(body.range);
      const isAdmin = await adminAuth.isRequestAuthenticatedAsync(req);
      const shouldFetchYahoo = body.fetchYahooPrices !== false && isAdmin;

      const peers: CompanyPeerData[] = [];
      const warnings: string[] = [];
      const errors: PeerFetchError[] = [];

      if (body.fetchYahooPrices !== false && !isAdmin) {
        warnings.push(
          'Imported Screener HTML fundamentals. Unlock Admin access to also fetch live weekly prices from Yahoo/Moneycontrol/Groww.',
        );
      }

      for (let i = 0; i < body.files.length; i++) {
        const rawItem = body.files[i];
        if (!rawItem || typeof rawItem !== 'object') {
          errors.push({ ticker: `FILE_${i + 1}`, message: 'Invalid upload payload.' });
          continue;
        }

        const item = rawItem as {
          fileName?: unknown;
          ticker?: unknown;
          html?: unknown;
        };
        const fileName =
          typeof item.fileName === 'string' && item.fileName.trim()
            ? item.fileName.trim().slice(0, 140)
            : `screener_${i + 1}.html`;
        const preferredTicker = typeof item.ticker === 'string' ? item.ticker.trim() : undefined;
        const html = typeof item.html === 'string' ? item.html : '';

        try {
          const screener = parseUploadedScreenerHtml(html, preferredTicker, fileName);
          const nowIso = new Date().toISOString();
          const existing = await repo.getStock(screener.ticker);

          let yahooSymbol = existing?.yahooSymbol || `${screener.ticker}.NS`;
          let latestPrice = existing?.latestPrice ?? screener.topRatios.currentPrice;
          let dayChangePct: number | null = existing?.dayChangePct ?? null;
          let currency = existing?.currency || 'INR';
          let weeklyPrices: CompanyPeerData['weeklyPrices'] = existing?.weeklyPrices ?? [];
          let priceHistoryStatus: 'live' | 'unavailable' =
            weeklyPrices.length > 0 ? 'live' : 'unavailable';
          let priceSource: PriceDataSource =
            weeklyPrices.length > 0 ? existing?.priceSource || 'yahoo' : 'unavailable';
          let pricesFetchedAt: string | null = existing?.pricesFetchedAt ?? null;
          let sourceNote = 'Imported from saved Screener.in HTML · Stored in shared DB';

          if (shouldFetchYahoo) {
            if (i > 0) await sleepMs(450);
            try {
              const prices = await fetchWeeklyPricesWithFallback(screener.ticker, range);
              yahooSymbol = prices.yahooSymbol;
              latestPrice = prices.latestPrice ?? screener.topRatios.currentPrice;
              dayChangePct = prices.dayChangePct;
              currency = prices.currency;
              weeklyPrices = prices.weeklyPrices;
              priceHistoryStatus = prices.weeklyPrices.length > 0 ? 'live' : 'unavailable';
              priceSource = prices.weeklyPrices.length > 0 ? prices.priceSource : 'unavailable';
              pricesFetchedAt = prices.weeklyPrices.length > 0 ? nowIso : pricesFetchedAt;
              const providerLabel =
                prices.priceSource === 'moneycontrol'
                  ? 'Moneycontrol backup'
                  : prices.priceSource === 'groww'
                    ? 'Groww backup'
                    : 'Yahoo Finance';
              sourceNote = `Imported from saved Screener.in HTML · Weekly prices via ${providerLabel}`;
            } catch {
              warnings.push(
                `${screener.ticker}: Imported Screener fundamentals successfully, but live price feeds were unavailable.`,
              );
            }
          }

          const stored = await repo.upsertStock({
            ticker: screener.ticker,
            yahooSymbol,
            companyName: screener.companyName || screener.ticker,
            latestPrice,
            dayChangePct,
            currency,
            weeklyPrices,
            screener,
            fetchedAt: nowIso,
            fundamentalsFetchedAt: nowIso,
            pricesFetchedAt,
            dataSource: 'screener_html',
            priceHistoryStatus,
            priceSource,
            sourceNote,
          });
          await repo.resolveStockRequestsForTicker(
            stored.ticker,
            'Imported via Screener.in HTML into shared database.',
          );
          peers.push(stored);
        } catch (parseErr) {
          const fallbackLabel =
            (preferredTicker && sanitizeTicker(preferredTicker)) || fileName;
          errors.push({
            ticker: fallbackLabel,
            message:
              parseErr instanceof Error
                ? parseErr.message
                : `Failed to parse Screener.in HTML from "${fileName}".`,
          });
        }
      }

      const payload: ImportScreenerHtmlResponse = {
        peers,
        warnings,
        errors,
        fetchedAt: new Date().toISOString(),
      };
      if (peers.length > 0) invalidateBootstrapCache();
      res.json(payload);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected server error importing HTML file.';
      res.status(500).json({ error: msg });
    }
  });

  // Manual historical price CSV upload endpoint (persists to Turso/SQLite DB)
  app.post('/api/peer/import-price-csv', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        ticker?: unknown;
        csvText?: unknown;
        fileName?: unknown;
      };

      if (typeof body?.ticker !== 'string') {
        res.status(400).json({ error: 'Select a valid stock ticker for the price CSV.' });
        return;
      }

      const ticker = sanitizeTicker(body.ticker);
      if (!ticker) {
        res.status(400).json({ error: 'Invalid NSE/BSE ticker symbol.' });
        return;
      }

      if (typeof body?.csvText !== 'string' || !body.csvText.trim()) {
        res.status(400).json({ error: 'Uploaded CSV file is empty.' });
        return;
      }

      const fileName =
        typeof body.fileName === 'string' && body.fileName.trim()
          ? body.fileName.trim().slice(0, 140)
          : `${ticker}_prices.csv`;

      const parsed = parsePriceHistoryCsv(body.csvText, fileName);
      const nowIso = new Date().toISOString();

      await repo.updateStockPrices(ticker, {
        yahooSymbol: `${ticker}.NS`,
        latestPrice: parsed.latestPrice,
        dayChangePct: null,
        currency: 'INR',
        weeklyPrices: parsed.weeklyPrices,
        priceSource: 'csv',
        sourceNote: `Weekly prices imported from CSV (${fileName})`,
        fetchedAt: nowIso,
      });
      invalidateBootstrapCache();

      const payload: ImportPriceCsvResponse = {
        ticker,
        weeklyPrices: parsed.weeklyPrices,
        latestPrice: parsed.latestPrice,
        priceSource: 'csv',
        dateRangeLabel: parsed.dateRangeLabel,
        rowCount: parsed.rawRowCount,
        fetchedAt: nowIso,
      };
      res.json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse uploaded price CSV.';
      res.status(400).json({ error: msg });
    }
  });
}
