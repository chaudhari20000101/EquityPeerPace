import type { Express, Request, Response } from 'express';
import {
  normalizeVoterKey,
  stripFeedbackItemForPublicRoadmap,
  stripFeedbackItemForStockQueue,
  validateFeedbackSubmission,
} from '../../src/utils/feedback.ts';
import type { AdminAuthService } from '../adminAuth.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import type { SharedStockService } from '../stockService.ts';
import { registerFeedbackAdminRoutes } from './feedbackAdminRoutes.ts';

export interface FeedbackRoutesDeps {
  repo: WorkspaceRepository;
  adminAuth: AdminAuthService;
  stockService: SharedStockService;
  isRateLimitedMessage: (msg: string) => boolean;
}

export function registerFeedbackRoutes(app: Express, deps: FeedbackRoutesDeps): void {
  const { repo, adminAuth } = deps;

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

  registerFeedbackAdminRoutes(app, deps);
}
