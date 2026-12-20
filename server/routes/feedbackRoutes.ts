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
  normalizeVoterKey,
  stripFeedbackItemForPublicRoadmap,
  stripFeedbackItemForStockQueue,
  validateFeedbackSubmission,
} from '../../src/utils/feedback.ts';
import type { AdminAuthService } from '../adminAuth.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import type { SharedStockService } from '../stockService.ts';

export interface FeedbackRoutesDeps {
  repo: WorkspaceRepository;
  adminAuth: AdminAuthService;
  stockService: SharedStockService;
  isRateLimitedMessage: (msg: string) => boolean;
}

export function registerFeedbackRoutes(app: Express, deps: FeedbackRoutesDeps): void {
  const { repo, adminAuth, stockService, isRateLimitedMessage } = deps;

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
        authedUser.name?.trim() || authedUser.email?.split('@')[0] || null;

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
}
