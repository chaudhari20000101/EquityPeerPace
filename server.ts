import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  FeedbackAdminStatus,
  FeedbackCategory,
  ImportPriceCsvResponse,
  ImportScreenerHtmlResponse,
  ManagementGuidance,
  PeerFetchError,
  PeersApiResponse,
  PriceDataSource,
  RefetchScope,
  RoadmapStatus,
  SavedPeerList,
  SinglePeerApiResponse,
  UserChartSettings,
  WorkspaceBootstrapResponse,
} from './src/types/financial.ts';
import {
  isValidFeedbackAdminStatus,
  isValidFeedbackCategory,
  isValidRoadmapStatus,
  normalizeFeedbackTicker,
  normalizeVoterKey,
  stripFeedbackItemForPublicRoadmap,
  stripFeedbackItemForStockQueue,
  validateFeedbackSubmission,
} from './src/utils/feedback.ts';
import { computeGuidanceCredibility } from './src/utils/guidance.ts';
import type { GuidanceScreenerRow } from './src/utils/guidanceScreener.ts';
import { AdminAuthService } from './server/adminAuth.ts';
import { createDbContext } from './server/db/index.ts';
import { WorkspaceRepository } from './server/db/repository.ts';
import {
  fetchScreenerIndustryCompanies,
  fetchScreenerMarketDirectory,
  parseUploadedScreenerMarketHtml,
  validateScreenerMarketPath,
} from './server/screenerMarket.ts';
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

function parseRecentQuarters(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .slice(-4)
    .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
    .map((q) => ({
      period: String(q.period || '').slice(0, 24),
      sales: typeof q.sales === 'number' ? q.sales : null,
      opmPct: typeof q.opmPct === 'number' ? q.opmPct : null,
      netProfit: typeof q.netProfit === 'number' ? q.netProfit : null,
      eps: typeof q.eps === 'number' ? q.eps : null,
    }))
    .filter((q) => q.period.length > 0);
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
  let guidanceScreenerCache: { rows: GuidanceScreenerRow[]; builtAt: number } | null = null;
  let guidanceScreenerInFlight: Promise<{ rows: GuidanceScreenerRow[]; builtAt: number }> | null =
    null;

  const invalidateBootstrapCache = () => {
    bootstrapCache = null;
    guidanceScreenerCache = null;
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

  // On-demand batch guidance hydration for an opened peer list (zero AI/upstream calls)
  app.post('/api/guidance/batch', async (req: Request, res: Response) => {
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
      ).slice(0, 100);

      if (cleanTickers.length === 0) {
        res.status(400).json({ error: 'No valid stock tickers provided.' });
        return;
      }

      const guidanceByTicker = await repo.getGuidanceByTickers(cleanTickers);
      await sendJsonCompressed(req, res, { guidanceByTicker });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load management guidance.';
      res.status(500).json({ error: msg });
    }
  });

  // On-demand cross-market guidance screener (zero AI/upstream calls; cached 60s & invalidated on writes)
  app.get('/api/guidance/screener', async (req: Request, res: Response) => {
    try {
      if (
        guidanceScreenerCache &&
        Date.now() - guidanceScreenerCache.builtAt < BOOTSTRAP_CACHE_TTL_MS
      ) {
        await sendJsonCompressed(req, res, { rows: guidanceScreenerCache.rows });
        return;
      }

      if (!guidanceScreenerInFlight) {
        guidanceScreenerInFlight = (async () => {
          const allGuidance = await repo.getAllGuidance();
          const guidedTickers = Object.keys(allGuidance);
          const peersByTicker =
            guidedTickers.length > 0 ? await repo.getStocksByTickers(guidedTickers) : {};

          const rows: GuidanceScreenerRow[] = [];
          for (const ticker of guidedTickers) {
            const peer = peersByTicker[ticker];
            const guidance = allGuidance[ticker];
            if (!peer || !guidance) continue;
            const cred = computeGuidanceCredibility(peer, guidance);
            rows.push({
              ticker,
              companyName: peer.companyName || ticker,
              cmp: peer.latestPrice ?? peer.screener?.topRatios?.currentPrice ?? null,
              marketCapCr: peer.screener?.topRatios?.marketCapCr ?? null,
              evaluatedCount: cred.evaluatedCount,
              beatCount: cred.beatCount,
              inRangeCount: cred.inRangeCount,
              missedCount: cred.missedCount,
              hitRatePct: cred.hitRatePct,
              managementStyle: cred.managementStyle,
              netRevisionTrend: cred.netRevisionTrend,
              latestSalesDirection: cred.latestSalesDirection,
              latestSalesGrowthLow: cred.latestSalesGrowthRange?.low ?? null,
              latestSalesGrowthHigh: cred.latestSalesGrowthRange?.high ?? null,
              aiFetchedAt: guidance.aiFetchedAt ?? null,
              entryCount: Array.isArray(guidance.entries) ? guidance.entries.length : 0,
            });
          }

          const snapshot = { rows, builtAt: Date.now() };
          guidanceScreenerCache = snapshot;
          return snapshot;
        })().finally(() => {
          guidanceScreenerInFlight = null;
        });
      }

      const snapshot = await guidanceScreenerInFlight;
      await sendJsonCompressed(req, res, { rows: snapshot.rows });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to build guidance screener.';
      res.status(500).json({ error: msg });
    }
  });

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

  // ---------------------------------------------------------------------------
  // Management Guidance (DB-First + Safe AI Replacement + Snapshots)
  // ---------------------------------------------------------------------------

  app.post('/api/guidance', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        ticker?: unknown;
        companyName?: unknown;
        ttmSalesCr?: unknown;
        ttmOpmPct?: unknown;
        ttmNetProfitCr?: unknown;
        ttmEps?: unknown;
        latestPrice?: unknown;
        recentQuarters?: unknown;
        latestFyLabel?: unknown;
        refresh?: unknown;
      };

      if (typeof body?.ticker !== 'string') {
        res.status(400).json({ error: 'Ticker is required.' });
        return;
      }

      const ticker = sanitizeTicker(body.ticker);
      if (!ticker) {
        res.status(400).json({ error: 'Invalid ticker symbol.' });
        return;
      }

      const bypassCache = body.refresh === true;
      if (!bypassCache) {
        const cached = await repo.getGuidance(ticker);
        if (cached) {
          res.json(cached);
          return;
        }
      }

      if (!(await adminAuth.isRequestAuthenticatedAsync(req))) {
        res.status(401).json({
          error: `Admin access is required to ${bypassCache ? 'refetch' : 'extract'} AI guidance for ${ticker}.`,
          requiresAdmin: true,
        });
        return;
      }

      const outcome = await stockService.refetchGuidance({
        ticker,
        companyName: typeof body.companyName === 'string' ? body.companyName : ticker,
        ttmSalesCr: typeof body.ttmSalesCr === 'number' ? body.ttmSalesCr : null,
        ttmOpmPct: typeof body.ttmOpmPct === 'number' ? body.ttmOpmPct : null,
        ttmNetProfitCr: typeof body.ttmNetProfitCr === 'number' ? body.ttmNetProfitCr : null,
        ttmEps: typeof body.ttmEps === 'number' ? body.ttmEps : null,
        latestPrice: typeof body.latestPrice === 'number' ? body.latestPrice : null,
        recentQuarters: parseRecentQuarters(body.recentQuarters),
        latestFyLabel:
          typeof body.latestFyLabel === 'string' ? body.latestFyLabel.slice(0, 24) : null,
      });

      res.json(outcome.guidance);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to extract management guidance right now.';
      const status =
        msg.includes('GEMINI_API_KEY') || msg.includes('PERMISSION_DENIED') ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // Save manual/document guidance updates to DB
  app.put('/api/stocks/:ticker/guidance/manual', async (req: Request, res: Response) => {
    try {
      const ticker = sanitizeTicker(req.params.ticker || '');
      if (!ticker) {
        res.status(400).json({ error: 'Invalid ticker symbol.' });
        return;
      }

      const body = req.body as { guidance?: unknown };
      if (!body?.guidance || typeof body.guidance !== 'object') {
        res.status(400).json({ error: 'Provide a valid guidance object.' });
        return;
      }

      const saved = await repo.saveGuidance({
        ...(body.guidance as ManagementGuidance),
        ticker,
      });
      invalidateBootstrapCache();
      res.json({ guidance: saved });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save guidance changes.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/stocks/:ticker/guidance/snapshots', async (req: Request, res: Response) => {
    try {
      const ticker = sanitizeTicker(req.params.ticker || '');
      if (!ticker) {
        res.status(400).json({ error: 'Invalid ticker symbol.' });
        return;
      }
      const snapshots = await repo.listGuidanceSnapshots(ticker);
      res.json({ ticker, snapshots });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load guidance snapshots.';
      res.status(500).json({ error: msg });
    }
  });

  app.post(
    '/api/admin/stocks/:ticker/guidance/restore/:snapshotId',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
      try {
        const ticker = sanitizeTicker(req.params.ticker || '');
        const snapshotId = String(req.params.snapshotId || '').trim();
        if (!ticker || !snapshotId) {
          res.status(400).json({ error: 'Valid ticker and snapshot ID are required.' });
          return;
        }
        const restored = await repo.restoreGuidanceSnapshotById(ticker, snapshotId);
        if (!restored) {
          res.status(404).json({ error: 'Guidance snapshot not found.' });
          return;
        }
        res.json({ ticker, guidance: restored });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to restore guidance snapshot.';
        res.status(500).json({ error: msg });
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Screener.in /market/ Explorer (DB-Backed Cache + Admin-Only Refresh)
  // ---------------------------------------------------------------------------

  app.get('/api/screener/market', async (req: Request, res: Response) => {
    try {
      const bypassCache = req.query.refresh === 'true';
      if (!bypassCache) {
        const cached = await repo.getMarketDirectory();
        if (cached) {
          res.json(cached);
          return;
        }
      }
      if (!(await adminAuth.isRequestAuthenticatedAsync(req))) {
        res.status(401).json({
          error: `Admin access is required to ${bypassCache ? 'refresh' : 'fetch'} the Screener.in industry directory.`,
          requiresAdmin: true,
        });
        return;
      }

      const directory = await stockService.coalesce('market:directory', async () => {
        await stockService.acquireUpstreamPacingSlot();
        const fresh = await fetchScreenerMarketDirectory();
        await repo.saveMarketDirectory(fresh);
        return fresh;
      });
      res.json(directory);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to load Screener.in industry directory right now.';
      const rateLimited = isRateLimitedMessage(msg);
      res.status(rateLimited ? 429 : 502).json({ error: msg, rateLimited });
    }
  });

  app.get('/api/screener/market/industry', async (req: Request, res: Response) => {
    try {
      const rawTarget =
        typeof req.query.url === 'string' && req.query.url.trim()
          ? req.query.url
          : typeof req.query.path === 'string'
            ? req.query.path
            : '';

      let validated;
      try {
        validated = validateScreenerMarketPath(rawTarget, req.query.page);
      } catch (validationErr) {
        res.status(400).json({
          error:
            validationErr instanceof Error
              ? validationErr.message
              : 'Invalid Screener.in market path.',
        });
        return;
      }

      if (validated.path === '/market/') {
        res.status(400).json({
          error: 'Select a specific Screener.in industry path under /market/.',
        });
        return;
      }

      const bypassCache = req.query.refresh === 'true';
      const cacheKey = `${validated.path}:p${validated.page}`;
      if (!bypassCache) {
        const cached = await repo.getMarketIndustry(cacheKey);
        if (cached) {
          res.json(cached);
          return;
        }
      }
      if (!(await adminAuth.isRequestAuthenticatedAsync(req))) {
        res.status(401).json({
          error: `Admin access is required to ${bypassCache ? 'refresh' : 'fetch'} Screener.in industry pages.`,
          requiresAdmin: true,
        });
        return;
      }

      const detail = await stockService.coalesce(`market:${cacheKey}`, async () => {
        await stockService.acquireUpstreamPacingSlot();
        const fresh = await fetchScreenerIndustryCompanies(validated.path, validated.page);
        await repo.saveMarketIndustry(cacheKey, fresh);
        return fresh;
      });
      res.json(detail);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to load companies for this Screener.in industry.';
      const rateLimited = isRateLimitedMessage(msg);
      res.status(rateLimited ? 429 : 502).json({ error: msg, rateLimited });
    }
  });

  app.post('/api/screener/market/import-html', async (req: Request, res: Response) => {
    try {
      const body = req.body as { html?: unknown; fileName?: unknown };
      if (typeof body?.html !== 'string' || body.html.trim().length < 200) {
        res.status(400).json({
          error: 'Upload a complete saved Screener.in /market/ or industry HTML page.',
        });
        return;
      }

      const rawLabel =
        typeof body.fileName === 'string' && body.fileName.trim()
          ? body.fileName
              .replace(/\.html?$/i, '')
              .replace(/[^A-Za-z0-9_-]+/g, '-')
              .slice(0, 48)
          : 'uploaded';

      const parsed = parseUploadedScreenerMarketHtml(body.html, `/market/uploaded/${rawLabel}/`);
      if (parsed.kind === 'directory') {
        await repo.saveMarketDirectory(parsed.directory);
      } else {
        await repo.saveMarketIndustry(`${parsed.industry.industryPath}:p1`, parsed.industry);
      }
      res.json(parsed);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to parse the uploaded Screener.in market HTML page.';
      res.status(400).json({ error: msg });
    }
  });

  // ---------------------------------------------------------------------------
  // Saved Peer Lists (Default visibility = 'public') & Chart Settings
  // ---------------------------------------------------------------------------

  app.get('/api/peer-lists', async (req: Request, res: Response) => {
    try {
      const [allLists, adminVerification] = await Promise.all([
        repo.getAllPeerLists(),
        adminAuth.verifyRequestAdmin(req),
      ]);
      const visibleLists = adminVerification.authenticated
        ? allLists
        : allLists.filter((list) => list.visibility !== 'private');
      res.json({ savedPeerLists: visibleLists });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load saved peer lists.';
      res.status(500).json({ error: msg });
    }
  });

  app.post(
    '/api/peer-lists',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
      try {
        const body = req.body as Partial<SavedPeerList>;
        const adminVerification = await adminAuth.verifyRequestAdmin(req);
        const saved = await repo.upsertPeerList(body, {
          ownerId: adminVerification.email || 'admin',
          ownerLabel: 'Admin',
        });
        if (!saved) {
          res.status(400).json({
            error: 'Provide a valid list name and at least 1 valid Indian stock ticker.',
          });
          return;
        }
        invalidateBootstrapCache();
        res.status(201).json({ peerList: saved });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to save peer list.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.delete(
    '/api/peer-lists/:id',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Peer list ID is required.' });
        return;
      }
      const deleted = await repo.deletePeerList(id);
      if (!deleted) {
        res.status(404).json({ error: 'Peer list not found.' });
        return;
      }
      invalidateBootstrapCache();
      res.json({ ok: true, id });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete peer list.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/settings', async (_req: Request, res: Response) => {
    try {
      res.json({ chartSettings: await repo.getChartSettings('default') });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load chart settings.';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/settings', async (req: Request, res: Response) => {
    try {
      const body = req.body as { chartSettings?: unknown };
      if (!body?.chartSettings || typeof body.chartSettings !== 'object') {
        res.status(400).json({ error: 'Provide valid chart settings.' });
        return;
      }
      const raw = body.chartSettings as Partial<UserChartSettings>;
      if (!Array.isArray(raw.panes) || raw.panes.length < 1 || raw.panes.length > 48) {
        res.status(400).json({ error: 'Chart settings must include between 1 and 48 panes.' });
        return;
      }
      const timeframe =
        raw.timeframe === '1y' || raw.timeframe === '3y' || raw.timeframe === '5y'
          ? raw.timeframe
          : '3y';
      const sanitized: UserChartSettings = {
        panes: raw.panes
          .filter((p) => p && typeof p.metric === 'string' && p.metric.trim().length > 0)
          .map((p, idx) => ({
            id: typeof p?.id === 'string' && p.id.trim() ? p.id.slice(0, 48) : `pane-${idx}`,
            metric: p.metric,
          })),
        timeframe,
        fairComparison: Boolean(raw.fairComparison),
        multiYAxis: Boolean(raw.multiYAxis),
        reportingLagEnabled: raw.reportingLagEnabled !== false,
        showGuidanceOverlay: raw.showGuidanceOverlay !== false,
        ...(typeof raw.hasCustomizedPanes === 'boolean'
          ? { hasCustomizedPanes: raw.hasCustomizedPanes }
          : {}),
      };
      const saved = await repo.saveChartSettings(sanitized, 'default');
      invalidateBootstrapCache();
      res.json({ chartSettings: saved });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save chart settings.';
      res.status(500).json({ error: msg });
    }
  });

  // ---------------------------------------------------------------------------
  // Community Feedback, Public Feature Roadmap, Stock Queue & Admin Inbox
  // ---------------------------------------------------------------------------

  const resolveVoterKey = async (req: Request): Promise<string | null> => {
    const authedUser = await adminAuth.verifyAuthenticatedUser(req);
    if (authedUser?.uid) {
      return normalizeVoterKey(`uid_${authedUser.uid}`);
    }
    const headerVoter = req.headers['x-voter-id'];
    return normalizeVoterKey(typeof headerVoter === 'string' ? headerVoter : null);
  };

  app.get('/api/roadmap', async (req: Request, res: Response) => {
    try {
      const sortBy = req.query.sort === 'newest' ? 'newest' : 'top';
      const voterKey = await resolveVoterKey(req);
      const items = await repo.getPublicRoadmapItems(voterKey, sortBy);
      res.json({ items });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load feature roadmap.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/roadmap/:id/upvote', async (req: Request, res: Response) => {
    try {
      const authedUser = await adminAuth.verifyAuthenticatedUser(req);
      if (!authedUser) {
        res.status(401).json({
          error: 'Please sign in with Google to upvote feature requests.',
          requiresLogin: true,
        });
        return;
      }

      const id = String(req.params.id || '').trim();
      if (!id || id.length > 64) {
        res.status(400).json({ error: 'Valid feature request ID is required.' });
        return;
      }
      const voterKey = normalizeVoterKey(`uid_${authedUser.uid}`);
      if (!voterKey) {
        res.status(400).json({ error: 'Missing valid voter identifier.' });
        return;
      }
      const outcome = await repo.toggleFeatureUpvote(id, voterKey);
      if (!outcome) {
        res.status(404).json({ error: 'Feature request not found on public roadmap.' });
        return;
      }
      res.json(outcome);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to toggle upvote.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/stock-requests', async (_req: Request, res: Response) => {
    try {
      const items = await repo.getPublicStockRequestQueue();
      res.json({ items });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load stock fetch queue.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/feedback', async (req: Request, res: Response) => {
    try {
      const authedUser = await adminAuth.verifyAuthenticatedUser(req);
      if (!authedUser) {
        res.status(401).json({
          error: 'Please sign in with Google to request a new stock fetch or send a message to Admin.',
          requiresLogin: true,
        });
        return;
      }

      const validated = validateFeedbackSubmission(req.body);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const voterKey = normalizeVoterKey(`uid_${authedUser.uid}`);
      const rawAuthorName =
        authedUser.name?.trim() ||
        authedUser.email?.split('@')[0] ||
        null;

      const { item, mergedExistingRequest } = await repo.createFeedbackItem(validated.value, {
        authorName: rawAuthorName,
        authorUid: authedUser.uid,
        voterKey,
      });

      const cachedStock =
        item.category === 'stock_request' && item.requestedTicker
          ? await repo.getStock(item.requestedTicker)
          : null;

      res.status(201).json({
        ok: true,
        id: item.id,
        mergedExistingRequest,
        ...(item.category === 'feature_request'
          ? { roadmapItem: stripFeedbackItemForPublicRoadmap(item, Boolean(voterKey)) }
          : {}),
        ...(item.category === 'stock_request'
          ? {
              stockRequestItem: stripFeedbackItemForStockQueue(
                item,
                cachedStock ? { companyName: cachedStock.companyName } : null,
              ),
            }
          : {}),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to submit feedback.';
      res.status(500).json({ error: msg });
    }
  });

  app.get(
    '/api/admin/inbox',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
      try {
        const categoryFilter: FeedbackCategory | undefined = isValidFeedbackCategory(
          req.query.category,
        )
          ? req.query.category
          : undefined;
        const statusFilter: FeedbackAdminStatus | undefined = isValidFeedbackAdminStatus(
          req.query.status,
        )
          ? req.query.status
          : undefined;

        const [items, counts] = await Promise.all([
          repo.getAdminInboxItems({ category: categoryFilter, adminStatus: statusFilter }),
          repo.getAdminInboxCounts(),
        ]);
        res.json({ items, counts });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load admin inbox.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.patch(
    '/api/admin/inbox/:id',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
      try {
        const id = String(req.params.id || '').trim();
        if (!id || id.length > 64) {
          res.status(400).json({ error: 'Valid inbox item ID is required.' });
          return;
        }
        const body = req.body as {
          adminStatus?: unknown;
          roadmapStatus?: unknown;
          isPublicRoadmap?: unknown;
          adminReplyNote?: unknown;
        };

        const patch: {
          adminStatus?: FeedbackAdminStatus;
          roadmapStatus?: RoadmapStatus;
          isPublicRoadmap?: boolean;
          adminReplyNote?: string | null;
        } = {};

        if (body.adminStatus !== undefined) {
          if (!isValidFeedbackAdminStatus(body.adminStatus)) {
            res.status(400).json({ error: 'Invalid admin status.' });
            return;
          }
          patch.adminStatus = body.adminStatus;
        }
        if (body.roadmapStatus !== undefined) {
          if (!isValidRoadmapStatus(body.roadmapStatus)) {
            res.status(400).json({ error: 'Invalid roadmap status.' });
            return;
          }
          patch.roadmapStatus = body.roadmapStatus;
        }
        if (body.isPublicRoadmap !== undefined) {
          patch.isPublicRoadmap = Boolean(body.isPublicRoadmap);
        }
        if (body.adminReplyNote !== undefined) {
          if (body.adminReplyNote !== null && typeof body.adminReplyNote !== 'string') {
            res.status(400).json({ error: 'Admin note must be a text string or null.' });
            return;
          }
          patch.adminReplyNote = body.adminReplyNote;
        }

        const updated = await repo.updateAdminInboxItem(id, patch);
        if (!updated) {
          res.status(404).json({ error: 'Inbox item not found.' });
          return;
        }
        const counts = await repo.getAdminInboxCounts();
        res.json({ item: updated, counts });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update inbox item.';
        res.status(500).json({ error: msg });
      }
    },
  );

  app.post(
    '/api/admin/inbox/:id/fetch-stock',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
      try {
        const id = String(req.params.id || '').trim();
        if (!id || id.length > 64) {
          res.status(400).json({ error: 'Valid inbox item ID is required.' });
          return;
        }
        const inboxItem = await repo.getAdminInboxItemById(id);
        if (!inboxItem) {
          res.status(404).json({ error: 'Inbox item not found.' });
          return;
        }

        const body = req.body as { ticker?: unknown };
        const targetTicker =
          normalizeFeedbackTicker(body?.ticker) ||
          normalizeFeedbackTicker(inboxItem.requestedTicker);
        if (!targetTicker) {
          res.status(400).json({ error: 'No valid NSE/BSE ticker associated with this request.' });
          return;
        }

        const outcome = await stockService.fetchAndStoreStockAll(targetTicker, '5y');
        if (!outcome.peer) {
          res.status(502).json({ error: `Unable to fetch data for ${targetTicker}.` });
          return;
        }

        const note = outcome.warning
          ? `Fetched ${targetTicker} into shared DB (${outcome.warning}).`
          : `Fetched ${targetTicker} (${outcome.peer.companyName}) into shared DB.`;

        await repo.resolveStockRequestsForTicker(targetTicker, note);
        const [updatedItem, counts] = await Promise.all([
          repo.getAdminInboxItemById(id),
          repo.getAdminInboxCounts(),
        ]);

        res.json({
          ok: true,
          peer: outcome.peer,
          item: updatedItem,
          counts,
          ...(outcome.warning ? { warning: outcome.warning } : {}),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to fetch requested stock.';
        const rateLimited = isRateLimitedMessage(msg);
        res.status(rateLimited ? 429 : 502).json({ error: msg, rateLimited });
      }
    },
  );

  app.delete(
    '/api/admin/inbox/:id',
    adminAuth.requireAdminMiddleware,
    async (req: Request, res: Response) => {
      try {
        const id = String(req.params.id || '').trim();
        if (!id || id.length > 64) {
          res.status(400).json({ error: 'Valid inbox item ID is required.' });
          return;
        }
        const deleted = await repo.deleteAdminInboxItem(id);
        if (!deleted) {
          res.status(404).json({ error: 'Inbox item not found.' });
          return;
        }
        const counts = await repo.getAdminInboxCounts();
        res.json({ ok: true, id, counts });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to delete inbox item.';
        res.status(500).json({ error: msg });
      }
    },
  );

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
