import crypto from 'node:crypto';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type {
  FeedbackAdminStatus,
  FeedbackInboxItem,
  PublicRoadmapItem,
  PublicStockRequestItem,
  RoadmapStatus,
} from '../../../src/types/financial.ts';
import {
  sortPublicRoadmapItems,
  stripFeedbackItemForPublicRoadmap,
  stripFeedbackItemForStockQueue,
  type ValidatedFeedbackSubmission,
} from '../../../src/utils/feedback.ts';
import type { AppDatabase } from '../index.ts';
import { featureUpvotes, feedbackItems, stocks } from '../schema.ts';
import { rowToFeedbackInboxItem } from './rowMappers.ts';

export async function createFeedbackItem(
  db: AppDatabase,
  submission: ValidatedFeedbackSubmission,
  options?: {
    authorName?: string | null;
    authorUid?: string | null;
    voterKey?: string | null;
  },
): Promise<{ item: FeedbackInboxItem; mergedExistingRequest: boolean }> {
  const nowIso = new Date().toISOString();

  if (submission.category === 'stock_request' && submission.requestedTicker) {
    const existingRows = await db
      .select()
      .from(feedbackItems)
      .where(
        and(
          eq(feedbackItems.category, 'stock_request'),
          eq(feedbackItems.requestedTicker, submission.requestedTicker),
          inArray(feedbackItems.adminStatus, ['new', 'reviewed', 'in_progress']),
        ),
      )
      .limit(1);

    if (existingRows[0]) {
      const existing = existingRows[0];
      const nextCount = (existing.requestCount ?? 1) + 1;
      const customNote =
        submission.description &&
        !submission.description.startsWith('Requested Admin fetch for ') &&
        !existing.description.includes(submission.description)
          ? `${existing.description}\n• ${submission.description}`.slice(0, 2000)
          : existing.description;

      await db
        .update(feedbackItems)
        .set({
          requestCount: nextCount,
          description: customNote,
          contactEmail: existing.contactEmail || submission.contactEmail || null,
          updatedAt: nowIso,
        })
        .where(eq(feedbackItems.id, existing.id));

      const updatedRows = await db
        .select()
        .from(feedbackItems)
        .where(eq(feedbackItems.id, existing.id))
        .limit(1);
      return {
        item: rowToFeedbackInboxItem(updatedRows[0] ?? existing),
        mergedExistingRequest: true,
      };
    }
  }

  const id = `fb_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const isFeature = submission.category === 'feature_request';
  const initialVoter = isFeature && options?.voterKey ? options.voterKey : null;

  const record = {
    id,
    category: submission.category,
    title: submission.title,
    description: submission.description,
    requestedTicker: submission.requestedTicker,
    contactEmail: submission.contactEmail,
    authorName: options?.authorName ? options.authorName.trim().slice(0, 80) : null,
    authorUid: options?.authorUid ? options.authorUid.trim().slice(0, 128) : null,
    diagnosticsJson: submission.diagnostics ? JSON.stringify(submission.diagnostics) : null,
    adminStatus: 'new' as FeedbackAdminStatus,
    roadmapStatus: 'under_review' as RoadmapStatus,
    isPublicRoadmap: isFeature ? 1 : 0,
    adminReplyNote: null,
    upvoteCount: initialVoter ? 1 : 0,
    requestCount: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.insert(feedbackItems).values(record);

  if (initialVoter) {
    await db
      .insert(featureUpvotes)
      .values({
        id: `${id}:${initialVoter}`,
        itemId: id,
        voterKey: initialVoter,
        createdAt: nowIso,
      })
      .onConflictDoNothing({ target: featureUpvotes.id });
  }

  const inserted = await db
    .select()
    .from(feedbackItems)
    .where(eq(feedbackItems.id, id))
    .limit(1);

  return {
    item: rowToFeedbackInboxItem(inserted[0]),
    mergedExistingRequest: false,
  };
}

export async function getPublicRoadmapItems(
  db: AppDatabase,
  voterKey?: string | null,
  sortBy: 'top' | 'newest' = 'top',
): Promise<PublicRoadmapItem[]> {
  const rows = await db
    .select()
    .from(feedbackItems)
    .where(
      and(eq(feedbackItems.category, 'feature_request'), eq(feedbackItems.isPublicRoadmap, 1)),
    )
    .orderBy(desc(feedbackItems.createdAt));

  const votedIds = new Set<string>();
  if (voterKey) {
    const voteRows = await db
      .select({ itemId: featureUpvotes.itemId })
      .from(featureUpvotes)
      .where(eq(featureUpvotes.voterKey, voterKey));
    for (const v of voteRows) votedIds.add(v.itemId);
  }

  const mapped = rows
    .map(rowToFeedbackInboxItem)
    .filter((item) => item.adminStatus !== 'archived')
    .map((item) => stripFeedbackItemForPublicRoadmap(item, votedIds.has(item.id)));

  return sortPublicRoadmapItems(mapped, sortBy);
}

export async function toggleFeatureUpvote(
  db: AppDatabase,
  itemId: string,
  voterKey: string,
): Promise<{ item: PublicRoadmapItem; upvoted: boolean } | null> {
  const targetRows = await db
    .select()
    .from(feedbackItems)
    .where(
      and(
        eq(feedbackItems.id, itemId),
        eq(feedbackItems.category, 'feature_request'),
        eq(feedbackItems.isPublicRoadmap, 1),
      ),
    )
    .limit(1);

  if (!targetRows[0]) return null;

  const voteId = `${itemId}:${voterKey}`;
  const existingVote = await db
    .select({ id: featureUpvotes.id })
    .from(featureUpvotes)
    .where(eq(featureUpvotes.id, voteId))
    .limit(1);

  const nowIso = new Date().toISOString();
  let upvoted = false;
  if (existingVote[0]) {
    await db.delete(featureUpvotes).where(eq(featureUpvotes.id, voteId));
    upvoted = false;
  } else {
    await db
      .insert(featureUpvotes)
      .values({ id: voteId, itemId, voterKey, createdAt: nowIso })
      .onConflictDoNothing({ target: featureUpvotes.id });
    upvoted = true;
  }

  const remainingVotes = await db
    .select({ id: featureUpvotes.id })
    .from(featureUpvotes)
    .where(eq(featureUpvotes.itemId, itemId));

  const upvoteCount = remainingVotes.length;
  await db
    .update(feedbackItems)
    .set({ upvoteCount, updatedAt: nowIso })
    .where(eq(feedbackItems.id, itemId));

  const refreshed = await db
    .select()
    .from(feedbackItems)
    .where(eq(feedbackItems.id, itemId))
    .limit(1);

  const item = stripFeedbackItemForPublicRoadmap(
    rowToFeedbackInboxItem(refreshed[0] ?? targetRows[0]),
    upvoted,
  );
  return { item: { ...item, upvoteCount }, upvoted };
}

export async function getPublicStockRequestQueue(
  db: AppDatabase,
): Promise<PublicStockRequestItem[]> {
  const [requestRows, cachedStockRows] = await Promise.all([
    db
      .select()
      .from(feedbackItems)
      .where(eq(feedbackItems.category, 'stock_request'))
      .orderBy(desc(feedbackItems.updatedAt)),
    db.select({ ticker: stocks.ticker, companyName: stocks.companyName }).from(stocks),
  ]);

  const cachedByTicker = new Map<string, { companyName: string }>();
  for (const row of cachedStockRows) {
    cachedByTicker.set(row.ticker.toUpperCase(), { companyName: row.companyName });
  }

  return requestRows.map((row) => {
    const item = rowToFeedbackInboxItem(row);
    const cached = item.requestedTicker
      ? cachedByTicker.get(item.requestedTicker.toUpperCase()) ?? null
      : null;
    return stripFeedbackItemForStockQueue(item, cached);
  });
}

export {
  deleteAdminInboxItem,
  getAdminInboxCounts,
  getAdminInboxItemById,
  getAdminInboxItems,
  resolveStockRequestsForTicker,
  updateAdminInboxItem,
} from './feedbackAdminRepo.ts';
