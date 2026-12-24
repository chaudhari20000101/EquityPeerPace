import type { Express, Request, Response } from 'express';
import type {
  FeedbackAdminStatus,
  FeedbackCategory,
  RoadmapStatus,
} from '../../src/types/financial.ts';
import {
  isValidFeedbackAdminStatus,
  isValidFeedbackCategory,
  isValidRoadmapStatus,
  normalizeFeedbackTicker,
} from '../../src/utils/feedback.ts';
import type { FeedbackRoutesDeps } from './feedbackRoutes.ts';

export function registerFeedbackAdminRoutes(app: Express, deps: FeedbackRoutesDeps): void {
  const { repo, adminAuth, stockService, isRateLimitedMessage } = deps;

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
}
