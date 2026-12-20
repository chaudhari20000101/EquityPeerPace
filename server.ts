import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  ImportPriceCsvResponse,
  ImportScreenerHtmlResponse,
  ManagementGuidance,
  PeerFetchError,
  PeersApiResponse,
  PriceDataSource,
  RefetchScope,
  SavedPeerList,
  SinglePeerApiResponse,
  UserChartSettings,
  WorkspaceBootstrapResponse,
} from './src/types/financial.ts';
import { AdminAuthService } from './server/adminAuth.ts';
import { createDbContext } from './server/db/index.ts';
import { WorkspaceRepository } from './server/db/repository.ts';
import {
  parseUploadedScreenerHtml,
  sanitizeTicker,
} from './server/screenerParser.ts';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { SharedStockService } from './server/stockService.ts';
import {
  fetchWeeklyPricesWithFallback,
  parsePriceHistoryCsv,
} from './server/yahooFinance.ts';
import { verifyMcpHttpRequest } from './server/mcp/auth.ts';
import {
  MCP_SERVER_INFO,
  MCP_TOOL_CATALOG_SUMMARY,
  createEquityPeerPaceMcpServer,
} from './server/mcp/createMcpServer.ts';
import {
  parseRecentQuarters,
  registerGuidanceRoutes,
} from './server/routes/guidanceRoutes.ts';
import { registerMarketAndListsRoutes } from './server/routes/marketAndListsRoutes.ts';
import { registerFeedbackRoutes } from './server/routes/feedbackRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const IS_PROD = process.env.NODE_ENV === 'production';

const BATCH_PACING_DELAY_MS = 1500;
const gzipAsync = promisify(gzip);

async function sendJsonCompressed(
  req: Request,
  res: Response,
  payload: unknown,
): Promise<void> {
  const json = JSON.stringify(payload);
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (json.length >= 16_384 && /\bgzip\b/i.test(acceptEncoding)) {
    const compressed = await gzipAsync(Buffer.from(json, 'utf8'));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.send(compressed);
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.send(json);
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitedMessage(msg: string): boolean {
  return /\b429\b|rate[- ]?limit/i.test(msg);
}

function parseRangeParam(raw: unknown): '1y' | '3y' | '5y' | '10y' {
  const allowed = new Set(['1y', '3y', '5y', '10y']);
  return typeof raw === 'string' && allowed.has(raw)
    ? (raw as '1y' | '3y' | '5y' | '10y')
    : '5y';
}

async function startServer(): Promise<void> {
  const dbCtx = await createDbContext();
  const repo = new WorkspaceRepository(dbCtx.db);
  const adminAuth = new AdminAuthService(repo);
  const stockService = new SharedStockService(repo);

  type BootstrapSharedSnapshot = {
    peersByTicker: Record<string, CompanyPeerData>;
    guidanceTickers: string[];
    savedPeerLists: SavedPeerList[];
    chartSettings: UserChartSettings | null;
    stats: Awaited<ReturnType<WorkspaceRepository['getDbStats']>>;
    builtAt: number;
  };

  const BOOTSTRAP_CACHE_TTL_MS = 60_000;
  let bootstrapCache: BootstrapSharedSnapshot | null = null;
  let bootstrapInFlight: Promise<BootstrapSharedSnapshot> | null = null;
  let invalidateGuidanceScreenerCache = () => {};

  const invalidateBootstrapCache = () => {
    bootstrapCache = null;
    invalidateGuidanceScreenerCache();
  };

  const getBootstrapSnapshot = async (): Promise<BootstrapSharedSnapshot> => {
    if (bootstrapCache && Date.now() - bootstrapCache.builtAt < BOOTSTRAP_CACHE_TTL_MS) {
      return bootstrapCache;
    }
    if (bootstrapInFlight) return bootstrapInFlight;
    bootstrapInFlight = Promise.all([
      repo.getAllStockSummaries(),
      repo.listGuidanceTickers(),
      repo.getAllPeerLists(),
      repo.getChartSettings('default'),
      repo.getDbStats(),
    ])
      .then(([peersByTicker, guidanceTickers, savedPeerLists, chartSettings, stats]) => {
        const snapshot: BootstrapSharedSnapshot = {
          peersByTicker,
          guidanceTickers,
          savedPeerLists,
          chartSettings,
          stats,
          builtAt: Date.now(),
        };
        bootstrapCache = snapshot;
        return snapshot;
      })
      .finally(() => {
        bootstrapInFlight = null;
      });
    return bootstrapInFlight;
  };

  const buildAdminStatus = async (
    req: Request,
    statsOverride?: Awaited<ReturnType<WorkspaceRepository['getDbStats']>>,
  ): Promise<AdminAuthStatus> => {
    const [mode, stats, verification] = await Promise.all([
      adminAuth.getMode(),
      statsOverride ? Promise.resolve(statsOverride) : repo.getDbStats(),
      adminAuth.verifyRequestAdmin(req),
    ]);
    const inboxCounts = verification.authenticated ? await repo.getAdminInboxCounts() : null;
    return {
      authenticated: verification.authenticated,
      authMethod: verification.method,
      ...(verification.email ? { adminEmail: verification.email } : {}),
      mode,
      driver: dbCtx.driver,
      cachedStockCount: stats.cachedStockCount,
      savedListCount: stats.savedListCount,
      guidanceCount: stats.guidanceCount,
      marketCacheCount: stats.marketCacheCount,
      ...(inboxCounts ? inboxCounts : {}),
    };
  };

  const app = express();
  const largeJsonParser = express.json({ limit: '16mb' });
  const mediumJsonParser = express.json({ limit: '3mb' });
  const defaultJsonParser = express.json({ limit: '512kb' });

  app.use((req, res, next) => {
    if (
      req.path === '/api/peers/import-html' ||
      req.path === '/api/screener/market/import-html' ||
      req.path === '/api/db/import-local' ||
      req.path === '/mcp'
    ) {
      largeJsonParser(req, res, next);
    } else if (
      req.path === '/api/peer/import-price-csv' ||
      req.path.endsWith('/guidance/manual')
    ) {
      mediumJsonParser(req, res, next);
    } else {
      defaultJsonParser(req, res, next);
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: IS_PROD ? 'production' : 'development',
      driver: dbCtx.driver,
    });
  });

  // ---------------------------------------------------------------------------
  // Admin Auth (First-Run Claim / Login — Bearer token held in client memory)
  // ---------------------------------------------------------------------------

  app.get('/api/admin/status', async (req: Request, res: Response) => {
    try {
      res.json(await buildAdminStatus(req));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read admin status.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/bootstrap', async (req: Request, res: Response) => {
    try {
      const body = req.body as { passcode?: unknown };
      if (typeof body?.passcode !== 'string') {
        res.status(400).json({ error: 'Provide an admin password (at least 6 characters).' });
        return;
      }
      const outcome = await adminAuth.bootstrapAdmin(body.passcode);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      const status = await buildAdminStatus(req);
      res.status(outcome.status).json({
        token: outcome.token,
        expiresAt: outcome.expiresAt,
        adminStatus: { ...status, authenticated: true, authMethod: 'passcode' },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize admin credentials.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/login', async (req: Request, res: Response) => {
    try {
      const body = req.body as { passcode?: unknown };
      if (typeof body?.passcode !== 'string') {
        res.status(400).json({ error: 'Enter the admin password.' });
        return;
      }
      const outcome = await adminAuth.login(body.passcode);
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      const status = await buildAdminStatus(req);
      res.status(outcome.status).json({
        token: outcome.token,
        expiresAt: outcome.expiresAt,
        adminStatus: { ...status, authenticated: true, authMethod: 'passcode' },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      res.status(500).json({ error: msg });
    }
  });

  // ---------------------------------------------------------------------------
  // Workspace Bootstrap (Zero External Fetches — Shared DB Read Only)
  // ---------------------------------------------------------------------------

  app.get('/api/workspace/bootstrap', async (req: Request, res: Response) => {
    try {
      const snapshot = await getBootstrapSnapshot();
      const adminStatus = await buildAdminStatus(req, snapshot.stats);

      const visiblePeerLists = adminStatus.authenticated
        ? snapshot.savedPeerLists
        : snapshot.savedPeerLists.filter((list) => list.visibility !== 'private');

      const payload: WorkspaceBootstrapResponse = {
        driver: dbCtx.driver,
        peersByTicker: snapshot.peersByTicker,
        guidanceByTicker: {},
        guidanceTickers: snapshot.guidanceTickers,
        savedPeerLists: visiblePeerLists,
        chartSettings: snapshot.chartSettings,
        adminStatus,
        lastUpdatedAt: snapshot.stats.lastUpdatedAt,
      };
      await sendJsonCompressed(req, res, payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to hydrate workspace from database.';
      res.status(500).json({ error: msg });
    }
  });

  // Management guidance, screener, and snapshot routes (registered below)
  ({ invalidateGuidanceScreenerCache } = registerGuidanceRoutes(app, {
    repo,
    adminAuth,
    stockService,
    sendJsonCompressed,
    invalidateBootstrapCache,
    cacheTtlMs: BOOTSTRAP_CACHE_TTL_MS,
  }));

  // On-demand full stock hydration from shared DB only (zero upstream scraping — safe for guests & mobile)
  app.post('/api/stocks/batch', async (req: Request, res: Response) => {
    try {
      const rawTickers = (req.body as { tickers?: unknown })?.tickers;
      if (!Array.isArray(rawTickers) || rawTickers.length === 0) {
        res.status(400).json({ error: 'Provide a non-empty array of stock tickers.' });
        return;
      }

      const cleanTickers = Array.from(
        new Set(
          rawTickers
            .filter((t): t is string => typeof t === 'string')
            .map((t) => sanitizeTicker(t))
            .filter((t): t is string => Boolean(t)),
        ),
      ).slice(0, 200);

      if (cleanTickers.length === 0) {
        res.status(400).json({ error: 'No valid stock tickers provided.' });
        return;
      }

      const peersByTicker = await repo.getStocksByTickers(cleanTickers);
      await sendJsonCompressed(req, res, { peersByTicker });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load cached stock details.';
      res.status(500).json({ error: msg });
    }
  });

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

  // ---------------------------------------------------------------------------
  // Shared Stocks: DB-First Read + Admin-Only Granular Refetch
  // ---------------------------------------------------------------------------

  app.post('/api/peer', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        ticker?: unknown;
        range?: unknown;
        refresh?: unknown;
      };

      if (typeof body?.ticker !== 'string') {
        res.status(400).json({ error: 'Provide a valid Indian stock ticker symbol.' });
        return;
      }

      const ticker = sanitizeTicker(body.ticker);
      if (!ticker) {
        res.status(400).json({
          error: 'Invalid ticker format (use standard NSE/BSE alphanumeric symbol).',
        });
        return;
      }

      const range = parseRangeParam(body.range);
      const bypassCache = body.refresh === true;

      if (!bypassCache) {
        const cached = await stockService.getCachedPeer(ticker);
        if (cached) {
          const responsePayload: SinglePeerApiResponse = {
            peer: cached,
            fromCache: true,
            fetchedAt: cached.fetchedAt,
          };
          res.json(responsePayload);
          return;
        }
      }

      // Upstream fetch / refetch strictly requires Admin authentication
      if (!(await adminAuth.isRequestAuthenticatedAsync(req))) {
        res.status(401).json({
          error: `Admin access is required to ${bypassCache ? 'refetch' : 'fetch'} ${ticker} from Screener.in and live price feeds.`,
          requiresAdmin: true,
        });
        return;
      }

      const outcome = await stockService.fetchAndStoreStockAll(ticker, range);
      if (!outcome.peer) {
        res.status(502).json({ error: `Unable to fetch data for ${ticker}.` });
        return;
      }

      invalidateBootstrapCache();
      await repo.resolveStockRequestsForTicker(
        outcome.peer.ticker,
        'Fetched live data and added to shared database.',
      );

      const responsePayload: SinglePeerApiResponse = {
        peer: outcome.peer,
        fromCache: Boolean(outcome.skippedCooldown),
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        fetchedAt: outcome.fetchedAt,
      };
      res.json(responsePayload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch live financial data.';
      const rateLimited = isRateLimitedMessage(msg);
      res.status(rateLimited ? 429 : 502).json({
        error: msg,
        rateLimited,
      });
    }
  });

  // Granular Admin-only Refetch Endpoint: fundamentals | prices | guidance | all
  app.post(
    '/api/stocks/:ticker/refetch',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
      try {
        const ticker = sanitizeTicker(req.params.ticker || '');
        if (!ticker) {
          res.status(400).json({ error: 'Invalid ticker symbol.' });
          return;
        }

        const body = req.body as {
          scope?: unknown;
          range?: unknown;
          companyName?: unknown;
          ttmSalesCr?: unknown;
          ttmOpmPct?: unknown;
          ttmNetProfitCr?: unknown;
          ttmEps?: unknown;
          latestPrice?: unknown;
          recentQuarters?: unknown;
          latestFyLabel?: unknown;
        };

        const allowedScopes = new Set<RefetchScope>([
          'fundamentals',
          'prices',
          'guidance',
          'all',
        ]);
        const scope =
          typeof body?.scope === 'string' && allowedScopes.has(body.scope as RefetchScope)
            ? (body.scope as RefetchScope)
            : null;

        if (!scope) {
          res.status(400).json({
            error: 'Specify a valid refetch scope: fundamentals, prices, guidance, or all.',
          });
          return;
        }

        const range = parseRangeParam(body.range);

        if (scope === 'fundamentals') {
          const outcome = await stockService.refetchFundamentals(ticker);
          res.json(outcome);
          return;
        }

        if (scope === 'prices') {
          const outcome = await stockService.refetchPrices(ticker, range);
          res.json(outcome);
          return;
        }

        if (scope === 'guidance') {
          const existingPeer = await repo.getStock(ticker);
          const outcome = await stockService.refetchGuidance({
            ticker,
            companyName:
              typeof body.companyName === 'string' && body.companyName.trim()
                ? body.companyName.trim()
                : existingPeer?.companyName || ticker,
            ttmSalesCr: typeof body.ttmSalesCr === 'number' ? body.ttmSalesCr : null,
            ttmOpmPct: typeof body.ttmOpmPct === 'number' ? body.ttmOpmPct : null,
            ttmNetProfitCr: typeof body.ttmNetProfitCr === 'number' ? body.ttmNetProfitCr : null,
            ttmEps: typeof body.ttmEps === 'number' ? body.ttmEps : null,
            latestPrice:
              typeof body.latestPrice === 'number'
                ? body.latestPrice
                : existingPeer?.latestPrice ?? null,
            recentQuarters: parseRecentQuarters(body.recentQuarters),
            latestFyLabel:
              typeof body.latestFyLabel === 'string' ? body.latestFyLabel.slice(0, 24) : null,
          });
          res.json(outcome);
          return;
        }

        // scope === 'all' (Fundamentals + Prices)
        const outcome = await stockService.fetchAndStoreStockAll(ticker, range);
        if (outcome.peer) {
          await repo.resolveStockRequestsForTicker(
            outcome.peer.ticker,
            'Fetched live fundamentals and weekly prices into shared database.',
          );
        }
        invalidateBootstrapCache();
        res.json(outcome);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to refetch stock data.';
        const rateLimited = isRateLimitedMessage(msg);
        const status = rateLimited
          ? 429
          : msg.includes('GEMINI_API_KEY') || msg.includes('PERMISSION_DENIED')
            ? 503
            : 502;
        res.status(status).json({ error: msg, rateLimited });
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

  // Batch peers endpoint (DB-first; Admin required for uncached or refresh=true)
  app.post('/api/peers', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        tickers?: unknown;
        range?: unknown;
        refresh?: unknown;
      };

      if (!Array.isArray(body?.tickers)) {
        res.status(400).json({ error: 'Provide an array of Indian ticker symbols.' });
        return;
      }

      const uniqueTickers: string[] = [];
      const invalidTickers: string[] = [];

      for (const item of body.tickers) {
        if (typeof item !== 'string') continue;
        const clean = sanitizeTicker(item);
        if (!clean) {
          if (item.trim()) invalidTickers.push(item.trim().slice(0, 24));
          continue;
        }
        if (!uniqueTickers.includes(clean)) uniqueTickers.push(clean);
      }

      if (uniqueTickers.length < 1) {
        res.status(400).json({ error: 'Provide at least 1 valid Indian ticker symbol.' });
        return;
      }

      const range = parseRangeParam(body.range);
      const bypassCache = body.refresh === true;
      const isAdmin = await adminAuth.isRequestAuthenticatedAsync(req);

      const peers: CompanyPeerData[] = [];
      const errors: PeerFetchError[] = invalidTickers.map((t) => ({
        ticker: t,
        message: 'Invalid ticker format (use NSE/BSE alphanumeric symbol).',
      }));

      for (let i = 0; i < uniqueTickers.length; i++) {
        const ticker = uniqueTickers[i];
        try {
          if (!bypassCache) {
            const cached = await stockService.getCachedPeer(ticker);
            if (cached) {
              peers.push(cached);
              continue;
            }
          }

          if (!isAdmin) {
            errors.push({
              ticker,
              message: 'Admin access required to fetch uncached or refreshed data.',
            });
            continue;
          }

          const outcome = await stockService.fetchAndStoreStockAll(ticker, range);
          if (outcome.peer) peers.push(outcome.peer);
          if (!outcome.skippedCooldown && i < uniqueTickers.length - 1) {
            await sleepMs(BATCH_PACING_DELAY_MS);
          }
        } catch (reason) {
          const msg =
            reason instanceof Error ? reason.message : 'Failed to fetch live financial data.';
          errors.push({
            ticker,
            message: msg,
            rateLimited: isRateLimitedMessage(msg),
          });
          if (i < uniqueTickers.length - 1) await sleepMs(BATCH_PACING_DELAY_MS);
        }
      }

      const responsePayload: PeersApiResponse = {
        peers,
        errors,
        fetchedAt: new Date().toISOString(),
      };
      res.json(responsePayload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error fetching peers.';
      res.status(500).json({ error: msg });
    }
  });

  registerMarketAndListsRoutes(app, {
    repo,
    adminAuth,
    stockService,
    invalidateBootstrapCache,
    isRateLimitedMessage,
  });

  registerFeedbackRoutes(app, {
    repo,
    adminAuth,
    stockService,
    isRateLimitedMessage,
  });

  // ---------------------------------------------------------------------------
  // Model Context Protocol (MCP) — Stateless Streamable HTTP Endpoint (/mcp)
  // ---------------------------------------------------------------------------

  app.get('/api/mcp/info', (_req: Request, res: Response) => {
    res.json({
      server: MCP_SERVER_INFO,
      httpEndpoint: '/mcp',
      transport: 'streamable-http (stateless)',
      stdioCommand: 'npm run mcp',
      auth: {
        readTools: 'public (guest read-only access)',
        writeTools:
          'Authorization: Bearer <MCP_API_KEY> (or x-mcp-api-key header, or Admin session / Admin Firebase ID token)',
        mcpApiKeyConfigured: Boolean((process.env.MCP_API_KEY ?? '').trim()),
      },
      catalog: MCP_TOOL_CATALOG_SUMMARY,
      toolCount:
        MCP_TOOL_CATALOG_SUMMARY.readTools.length +
        MCP_TOOL_CATALOG_SUMMARY.writeTools.length,
      resourceCount: MCP_TOOL_CATALOG_SUMMARY.resources.length,
      promptCount: MCP_TOOL_CATALOG_SUMMARY.prompts.length,
    });
  });

  app.post('/mcp', async (req: Request, res: Response) => {
    let mcpServer: ReturnType<typeof createEquityPeerPaceMcpServer> | null = null;
    let transport: StreamableHTTPServerTransport | null = null;

    try {
      const access = await verifyMcpHttpRequest(req, adminAuth);
      mcpServer = createEquityPeerPaceMcpServer({
        repo,
        stockService,
        driver: dbCtx.driver,
        access,
      });
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });

      res.on('close', () => {
        void transport?.close();
        void mcpServer?.close();
      });

      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[MCP /mcp] request error:', err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal MCP server error.',
          },
          id: null,
        });
      }
      void transport?.close();
      void mcpServer?.close();
    }
  });

  app.get('/mcp', (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed. Use POST /mcp for stateless Streamable HTTP MCP requests.',
      },
      id: null,
    });
  });

  app.delete('/mcp', (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed. Stateless /mcp endpoint does not hold server-side sessions.',
      },
      id: null,
    });
  });

  // ---------------------------------------------------------------------------
  // Frontend Serving (Vite Dev / Production Static)
  // ---------------------------------------------------------------------------

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '365d',
        immutable: true,
      }),
    );
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `EquityPeerPace server running on http://0.0.0.0:${PORT} (DB: ${dbCtx.driver})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
