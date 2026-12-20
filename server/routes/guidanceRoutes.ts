import type { Express, Request, Response } from 'express';
import type { ManagementGuidance } from '../../src/types/financial.ts';
import { computeGuidanceCredibility } from '../../src/utils/guidance.ts';
import type { GuidanceScreenerRow } from '../../src/utils/guidanceScreener.ts';
import type { AdminAuthService } from '../adminAuth.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import type { SharedStockService } from '../stockService.ts';

export function parseRecentQuarters(raw: unknown) {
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

export interface GuidanceRoutesDeps {
  repo: WorkspaceRepository;
  adminAuth: AdminAuthService;
  stockService: SharedStockService;
  sendJsonCompressed: (req: Request, res: Response, payload: unknown) => Promise<void>;
  invalidateBootstrapCache: () => void;
  cacheTtlMs: number;
}

export function registerGuidanceRoutes(app: Express, deps: GuidanceRoutesDeps): {
  invalidateGuidanceScreenerCache: () => void;
} {
  const { repo, adminAuth, stockService, sendJsonCompressed, invalidateBootstrapCache, cacheTtlMs } =
    deps;

  let guidanceScreenerCache: { rows: GuidanceScreenerRow[]; builtAt: number } | null = null;
  let guidanceScreenerInFlight: Promise<{ rows: GuidanceScreenerRow[]; builtAt: number }> | null =
    null;

  const invalidateGuidanceScreenerCache = () => {
    guidanceScreenerCache = null;
  };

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
      if (guidanceScreenerCache && Date.now() - guidanceScreenerCache.builtAt < cacheTtlMs) {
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
      const msg = err instanceof Error ? err.message : 'Failed to build guidance screener.';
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

  return { invalidateGuidanceScreenerCache };
}
