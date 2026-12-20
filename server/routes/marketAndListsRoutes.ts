import type { Express, Request, Response } from 'express';
import type { SavedPeerList, UserChartSettings } from '../../src/types/financial.ts';
import type { AdminAuthService } from '../adminAuth.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import {
  fetchScreenerIndustryCompanies,
  fetchScreenerMarketDirectory,
  parseUploadedScreenerMarketHtml,
  validateScreenerMarketPath,
} from '../screenerMarket.ts';
import type { SharedStockService } from '../stockService.ts';

export interface MarketAndListsRoutesDeps {
  repo: WorkspaceRepository;
  adminAuth: AdminAuthService;
  stockService: SharedStockService;
  invalidateBootstrapCache: () => void;
  isRateLimitedMessage: (msg: string) => boolean;
}

export function registerMarketAndListsRoutes(app: Express, deps: MarketAndListsRoutesDeps): void {
  const { repo, adminAuth, stockService, invalidateBootstrapCache, isRateLimitedMessage } = deps;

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
    },
  );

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
}
