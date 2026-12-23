import { and, desc, eq, inArray } from 'drizzle-orm';
import type {
  FeedbackAdminStatus,
  FeedbackCategory,
  FeedbackInboxItem,
  RoadmapStatus,
} from '../../../src/types/financial.ts';
import type { AppDatabase } from '../index.ts';
import { featureUpvotes, feedbackItems } from '../schema.ts';
import { rowToFeedbackInboxItem } from './rowMappers.ts';

export async function getAdminInboxItems(
  db: AppDatabase,
  filters?: {
    category?: FeedbackCategory;
    adminStatus?: FeedbackAdminStatus;
  },
): Promise<FeedbackInboxItem[]> {
  const conditions = [];
  if (filters?.category) {
    conditions.push(eq(feedbackItems.category, filters.category));
  }
  if (filters?.adminStatus) {
    conditions.push(eq(feedbackItems.adminStatus, filters.adminStatus));
  }

  const rows =
    conditions.length > 0
      ? await db
          .select()
          .from(feedbackItems)
          .where(conditions.length === 1 ? conditions[0] : and(...conditions))
          .orderBy(desc(feedbackItems.createdAt))
      : await db
          .select()
          .from(feedbackItems)
          .orderBy(desc(feedbackItems.createdAt));

  return rows.map(rowToFeedbackInboxItem);
}

export async function getAdminInboxItemById(
  db: AppDatabase,
  id: string,
): Promise<FeedbackInboxItem | null> {
  const rows = await db
    .select()
    .from(feedbackItems)
    .where(eq(feedbackItems.id, id))
    .limit(1);
  return rows[0] ? rowToFeedbackInboxItem(rows[0]) : null;
}

export async function getAdminInboxCounts(db: AppDatabase): Promise<{
  unreadInboxCount: number;
  pendingStockRequestCount: number;
}> {
  const rows = await db
    .select({
      category: feedbackItems.category,
      adminStatus: feedbackItems.adminStatus,
    })
    .from(feedbackItems);

  let unreadInboxCount = 0;
  let pendingStockRequestCount = 0;
  for (const row of rows) {
    if (row.adminStatus === 'new') unreadInboxCount++;
    if (
      row.category === 'stock_request' &&
      (row.adminStatus === 'new' ||
        row.adminStatus === 'reviewed' ||
        row.adminStatus === 'in_progress')
    ) {
      pendingStockRequestCount++;
    }
  }
  return { unreadInboxCount, pendingStockRequestCount };
}

export async function updateAdminInboxItem(
  db: AppDatabase,
  id: string,
  patch: {
    adminStatus?: FeedbackAdminStatus;
    roadmapStatus?: RoadmapStatus;
    isPublicRoadmap?: boolean;
    adminReplyNote?: string | null;
  },
): Promise<FeedbackInboxItem | null> {
  const existing = await getAdminInboxItemById(db, id);
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  const nextAdminStatus = patch.adminStatus ?? existing.adminStatus;
  const nextRoadmapStatus = patch.roadmapStatus ?? existing.roadmapStatus;
  const nextIsPublic =
    patch.isPublicRoadmap !== undefined
      ? patch.isPublicRoadmap
        ? 1
        : 0
      : existing.isPublicRoadmap
        ? 1
        : 0;
  const nextNote =
    patch.adminReplyNote !== undefined
      ? patch.adminReplyNote?.trim().slice(0, 1000) || null
      : existing.adminReplyNote;

  await db
    .update(feedbackItems)
    .set({
      adminStatus: nextAdminStatus,
      roadmapStatus: nextRoadmapStatus,
      isPublicRoadmap: nextIsPublic,
      adminReplyNote: nextNote,
      updatedAt: nowIso,
    })
    .where(eq(feedbackItems.id, id));

  return getAdminInboxItemById(db, id);
}

export async function resolveStockRequestsForTicker(
  db: AppDatabase,
  ticker: string,
  adminReplyNote?: string,
): Promise<number> {
  const cleanTicker = ticker.toUpperCase();
  const pendingRows = await db
    .select({ id: feedbackItems.id })
    .from(feedbackItems)
    .where(
      and(
        eq(feedbackItems.category, 'stock_request'),
        eq(feedbackItems.requestedTicker, cleanTicker),
        inArray(feedbackItems.adminStatus, ['new', 'reviewed', 'in_progress']),
      ),
    );
  if (pendingRows.length === 0) return 0;

  const nowIso = new Date().toISOString();
  await db
    .update(feedbackItems)
    .set({
      adminStatus: 'resolved',
      ...(adminReplyNote ? { adminReplyNote: adminReplyNote.slice(0, 1000) } : {}),
      updatedAt: nowIso,
    })
    .where(
      and(
        eq(feedbackItems.category, 'stock_request'),
        eq(feedbackItems.requestedTicker, cleanTicker),
        inArray(feedbackItems.adminStatus, ['new', 'reviewed', 'in_progress']),
      ),
    );
  return pendingRows.length;
}

export async function deleteAdminInboxItem(
  db: AppDatabase,
  id: string,
): Promise<boolean> {
  const existing = await db
    .select({ id: feedbackItems.id })
    .from(feedbackItems)
    .where(eq(feedbackItems.id, id))
    .limit(1);
  if (!existing[0]) return false;

  await db.delete(featureUpvotes).where(eq(featureUpvotes.itemId, id));
  await db.delete(feedbackItems).where(eq(feedbackItems.id, id));
  return true;
}
