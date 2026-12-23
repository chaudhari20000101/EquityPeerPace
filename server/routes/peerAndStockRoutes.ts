import type { Express, Request, Response } from 'express';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  PeerFetchError,
  PeersApiResponse,
  RefetchScope,
  SinglePeerApiResponse,
} from '../../src/types/financial.ts';
import type { AdminAuthService } from '../adminAuth.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import {
  isRateLimitedMessage,
  parseRangeParam,
  sendJsonCompressed,
  sleepMs,
} from '../httpHelpers.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import type { SharedStockService } from '../stockService.ts';
import { parseRecentQuarters } from './guidanceRoutes.ts';
import { registerStockImportRoutes } from './stockImportRoutes.ts';

const BATCH_PACING_DELAY_MS = 1500;

export interface PeerAndStockRoutesDeps {
  repo: WorkspaceRepository;
  adminAuth: AdminAuthService;
  stockService: SharedStockService;
  invalidateBootstrapCache: () => void;
  buildAdminStatus: (
    req: Request,
    statsOverride?: Awaited<ReturnType<WorkspaceRepository['getDbStats']>>,
  ) => Promise<AdminAuthStatus>;
}

export function registerPeerAndStockRoutes(
  app: Express,
  deps: PeerAndStockRoutesDeps,
): void {
  const { repo, adminAuth, stockService, invalidateBootstrapCache } = deps;

  registerStockImportRoutes(app, deps);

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
}
