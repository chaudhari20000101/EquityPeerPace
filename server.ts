import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  SavedPeerList,
  UserChartSettings,
  WorkspaceBootstrapResponse,
} from './src/types/financial.ts';
import { AdminAuthService } from './server/adminAuth.ts';
import { createDbContext } from './server/db/index.ts';
import { WorkspaceRepository } from './server/db/repository.ts';
import { isRateLimitedMessage, sendJsonCompressed } from './server/httpHelpers.ts';
import { SharedStockService } from './server/stockService.ts';
import { registerGuidanceRoutes } from './server/routes/guidanceRoutes.ts';
import { registerMarketAndListsRoutes } from './server/routes/marketAndListsRoutes.ts';
import { registerFeedbackRoutes } from './server/routes/feedbackRoutes.ts';
import { registerPeerAndStockRoutes } from './server/routes/peerAndStockRoutes.ts';
import { registerMcpHttpRoutes } from './server/routes/mcpHttpRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const IS_PROD = process.env.NODE_ENV === 'production';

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

  // ---------------------------------------------------------------------------
  // Feature Route Modules
  // ---------------------------------------------------------------------------

  ({ invalidateGuidanceScreenerCache } = registerGuidanceRoutes(app, {
    repo,
    adminAuth,
    stockService,
    sendJsonCompressed,
    invalidateBootstrapCache,
    cacheTtlMs: BOOTSTRAP_CACHE_TTL_MS,
  }));

  registerPeerAndStockRoutes(app, {
    repo,
    adminAuth,
    stockService,
    invalidateBootstrapCache,
    buildAdminStatus,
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

  registerMcpHttpRoutes(app, {
    repo,
    adminAuth,
    stockService,
    driver: dbCtx.driver,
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
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'suppress-disabled-hmr-ws',
          apply: 'serve',
          enforce: 'post',
          transform(code, id) {
            if (!id.includes('vite/dist/client/client.mjs')) return null;
            return code
              .replace('console.debug("[vite] connecting...");', '/* HMR disabled */')
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR disabled: skip unreachable WebSocket connect */',
              );
          },
        },
      ],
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
