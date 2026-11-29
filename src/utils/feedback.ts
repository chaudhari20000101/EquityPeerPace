import type {
  FeedbackAdminStatus,
  FeedbackCategory,
  FeedbackDiagnostics,
  FeedbackInboxItem,
  PublicRoadmapItem,
  PublicStockQueueStatus,
  PublicStockRequestItem,
  RoadmapStatus,
} from '../types/financial.ts';

export const FEEDBACK_CATEGORIES: readonly FeedbackCategory[] = [
  'bug_report',
  'feature_request',
  'stock_request',
  'guidance_correction',
  'general_message',
] as const;

export const FEEDBACK_ADMIN_STATUSES: readonly FeedbackAdminStatus[] = [
  'new',
  'reviewed',
  'in_progress',
  'resolved',
  'archived',
] as const;

export const ROADMAP_STATUSES: readonly RoadmapStatus[] = [
  'under_review',
  'planned',
  'in_progress',
  'shipped',
] as const;

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug_report: 'Bug Report',
  feature_request: 'Feature Request',
  stock_request: 'Stock Fetch Request',
  guidance_correction: 'Guidance Issue',
  general_message: 'Message Admin',
};

export const FEEDBACK_ADMIN_STATUS_LABELS: Record<FeedbackAdminStatus, string> = {
  new: 'New',
  reviewed: 'Reviewed',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  archived: 'Archived',
};

export const ROADMAP_STATUS_LABELS: Record<RoadmapStatus, string> = {
  under_review: 'Under Review',
  planned: 'Planned',
  in_progress: 'In Progress',
  shipped: 'Shipped',
};

const ROADMAP_PRIORITY_ORDER: Record<RoadmapStatus, number> = {
  in_progress: 0,
  planned: 1,
  under_review: 2,
  shipped: 3,
};

const VOTER_STORAGE_KEY = 'equitypeerpace_voter_id_v1';

export function isValidFeedbackCategory(value: unknown): value is FeedbackCategory {
  return typeof value === 'string' && FEEDBACK_CATEGORIES.includes(value as FeedbackCategory);
}

export function isValidFeedbackAdminStatus(value: unknown): value is FeedbackAdminStatus {
  return (
    typeof value === 'string' && FEEDBACK_ADMIN_STATUSES.includes(value as FeedbackAdminStatus)
  );
}

export function isValidRoadmapStatus(value: unknown): value is RoadmapStatus {
  return typeof value === 'string' && ROADMAP_STATUSES.includes(value as RoadmapStatus);
}

export function normalizeFeedbackTicker(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, '');
  if (!trimmed) return null;
  if (!/^[A-Z0-9&-]{1,20}$/.test(trimmed)) return null;
  return trimmed;
}

export function normalizeVoterKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_:-]{8,80}$/.test(trimmed)) return null;
  return trimmed;
}

export function sanitizeFeedbackDiagnostics(raw: unknown): FeedbackDiagnostics | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const activeTickers = Array.isArray(obj.activeTickers)
    ? obj.activeTickers
        .map((t) => normalizeFeedbackTicker(t))
        .filter((t): t is string => Boolean(t))
        .slice(0, 15)
    : undefined;

  const focalTicker = normalizeFeedbackTicker(obj.focalTicker) ?? null;
  const theme = obj.theme === 'dark' ? 'dark' : obj.theme === 'light' ? 'light' : undefined;
  const activeSection =
    typeof obj.activeSection === 'string' && obj.activeSection.trim()
      ? obj.activeSection.trim().slice(0, 48)
      : undefined;
  const peerCount =
    typeof obj.peerCount === 'number' && Number.isFinite(obj.peerCount)
      ? Math.max(0, Math.min(15, Math.round(obj.peerCount)))
      : undefined;

  if (!activeTickers?.length && !focalTicker && !theme && !activeSection && peerCount === undefined) {
    return null;
  }

  return {
    ...(activeTickers && activeTickers.length > 0 ? { activeTickers } : {}),
    ...(focalTicker ? { focalTicker } : {}),
    ...(theme ? { theme } : {}),
    ...(activeSection ? { activeSection } : {}),
    ...(peerCount !== undefined ? { peerCount } : {}),
  };
}

export interface ValidatedFeedbackSubmission {
  category: FeedbackCategory;
  title: string;
  description: string;
  requestedTicker: string | null;
  contactEmail: string | null;
  diagnostics: FeedbackDiagnostics | null;
}

export function validateFeedbackSubmission(input: unknown):
  | { ok: true; value: ValidatedFeedbackSubmission }
  | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Invalid feedback payload.' };
  }
  const body = input as Record<string, unknown>;

  if (!isValidFeedbackCategory(body.category)) {
    return { ok: false, error: 'Select a valid feedback category.' };
  }

  const category = body.category;
  const rawTicker = typeof body.requestedTicker === 'string' ? body.requestedTicker.trim() : '';
  const requestedTicker = rawTicker ? normalizeFeedbackTicker(rawTicker) : null;

  if ((category === 'stock_request' || (category === 'guidance_correction' && rawTicker)) && !requestedTicker) {
    return {
      ok: false,
      error: 'Enter a valid NSE/BSE ticker symbol (letters, numbers, & or -, max 20 characters).',
    };
  }

  let title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ') : '';
  if (!title && category === 'stock_request' && requestedTicker) {
    title = `Fetch stock data: ${requestedTicker}`;
  }

  if (title.length < 3 || title.length > 120) {
    return { ok: false, error: 'Subject must be between 3 and 120 characters.' };
  }

  let description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!description && category === 'stock_request' && requestedTicker) {
    description = `Requested Admin fetch for ${requestedTicker} fundamentals and weekly price history.`;
  }

  if (description.length < 5 || description.length > 2000) {
    return { ok: false, error: 'Details must be between 5 and 2000 characters.' };
  }

  const rawEmail = typeof body.contactEmail === 'string' ? body.contactEmail.trim() : '';
  let contactEmail: string | null = null;
  if (rawEmail.length > 0) {
    if (rawEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return { ok: false, error: 'Enter a valid email address or leave it blank.' };
    }
    contactEmail = rawEmail.toLowerCase();
  }

  const diagnostics = sanitizeFeedbackDiagnostics(body.diagnostics);

  return {
    ok: true,
    value: {
      category,
      title,
      description,
      requestedTicker,
      contactEmail,
      diagnostics,
    },
  };
}

/**
 * Strips all private PII fields (contactEmail, authorUid, diagnostics) before sending
 * public feature requests to the unauthenticated /api/roadmap endpoint.
 */
export function stripFeedbackItemForPublicRoadmap(
  item: FeedbackInboxItem,
  hasUpvoted: boolean,
): PublicRoadmapItem {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    roadmapStatus: item.roadmapStatus,
    upvoteCount: Math.max(0, item.upvoteCount),
    hasUpvoted,
    adminReplyNote: item.adminReplyNote,
    authorLabel: item.authorName?.trim() || 'Community Member',
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

/**
 * Strips all private PII fields before exposing public stock fetch queue status.
 */
export function stripFeedbackItemForStockQueue(
  item: FeedbackInboxItem,
  cachedStock?: { companyName?: string | null } | null,
): PublicStockRequestItem {
  const isCachedInDb = Boolean(cachedStock);
  let status: PublicStockQueueStatus = 'pending';
  if (item.adminStatus === 'archived') {
    status = 'declined';
  } else if (item.adminStatus === 'resolved' || isCachedInDb) {
    status = 'fetched';
  }

  return {
    id: item.id,
    ticker: item.requestedTicker || item.title.slice(0, 20),
    title: item.title,
    note: item.description,
    status,
    requestCount: Math.max(1, item.requestCount || 1),
    isCachedInDb,
    companyName: cachedStock?.companyName ?? null,
    adminReplyNote: item.adminReplyNote,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export function sortPublicRoadmapItems(
  items: PublicRoadmapItem[],
  sortBy: 'top' | 'newest' = 'top',
): PublicRoadmapItem[] {
  return [...items].sort((a, b) => {
    if (sortBy === 'newest') {
      return b.createdAt.localeCompare(a.createdAt);
    }
    // Keep shipped items after active items unless ties break by upvotes
    const rankA = a.roadmapStatus === 'shipped' ? 1 : 0;
    const rankB = b.roadmapStatus === 'shipped' ? 1 : 0;
    if (rankA !== rankB) return rankA - rankB;
    if (b.upvoteCount !== a.upvoteCount) return b.upvoteCount - a.upvoteCount;
    const prioDiff = ROADMAP_PRIORITY_ORDER[a.roadmapStatus] - ROADMAP_PRIORITY_ORDER[b.roadmapStatus];
    if (prioDiff !== 0) return prioDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function getOrCreateClientVoterKey(): string {
  if (typeof window === 'undefined') return 'server_anon_voter';
  try {
    const existing = window.localStorage.getItem(VOTER_STORAGE_KEY);
    const valid = normalizeVoterKey(existing);
    if (valid) return valid;

    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `anon_${crypto.randomUUID().replace(/-/g, '')}`
        : `anon_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(VOTER_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `anon_mem_${Math.random().toString(36).slice(2, 14)}`;
  }
}
