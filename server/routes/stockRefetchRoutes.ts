import type { Express, Request, Response } from 'express';
import type { RefetchScope } from '../../src/types/financial.ts';
import type { AdminAuthService } from '../adminAuth.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import { isRateLimitedMessage, parseRangeParam } from '../httpHelpers.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import type { SharedStockService } from '../stockService.ts';
import { parseRecentQuarters } from './guidanceRoutes.ts';

interface StockRefetchRouteDeps {
  repo: WorkspaceRepository;
  adminAuth: AdminAuthService;
  stockService: SharedStockService;
  invalidateBootstrapCache: () => void;
}

const ALLOWED_REFETCH_SCOPES = new Set<RefetchScope>([
  'fundamentals',
  'prices',
  'guidance',
  'all',
]);

export function registerStockRefetchRoute(app: Express, deps: StockRefetchRouteDeps): void {
  const { repo, adminAuth, stockService, invalidateBootstrapCache } = deps;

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

        const scope =
          typeof body?.scope === 'string' && ALLOWED_REFETCH_SCOPES.has(body.scope as RefetchScope)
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
}
