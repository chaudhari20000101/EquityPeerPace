import type {
  FeedbackCategory,
  PublicRoadmapItem,
  PublicStockRequestItem,
} from '../types/financial.ts';

export async function postFeedbackSubmission(
  headers: Record<string, string>,
  body: {
    category: FeedbackCategory;
    title: string;
    description: string;
    requestedTicker?: string;
    contactEmail?: string;
    diagnostics?: {
      activeTickers: string[];
      focalTicker: string | null;
      theme: 'dark' | 'light';
      peerCount: number;
    };
  },
): Promise<{
  mergedExistingRequest?: boolean;
  roadmapItem?: PublicRoadmapItem;
  stockRequestItem?: PublicStockRequestItem;
}> {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const payload = (await res.json()) as {
    ok?: boolean;
    error?: string;
    mergedExistingRequest?: boolean;
    roadmapItem?: PublicRoadmapItem;
    stockRequestItem?: PublicStockRequestItem;
  };
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error || `Failed to submit feedback (HTTP ${res.status}).`);
  }
  return payload;
}

export async function postRoadmapUpvote(
  headers: Record<string, string>,
  itemId: string,
): Promise<{ item: PublicRoadmapItem }> {
  const res = await fetch(`/api/roadmap/${encodeURIComponent(itemId)}/upvote`, {
    method: 'POST',
    headers,
  });
  const payload = (await res.json()) as {
    item?: PublicRoadmapItem;
    error?: string;
    requiresLogin?: boolean;
  };
  if (res.status === 401 || payload.requiresLogin) {
    const err = new Error(payload.error || 'Please sign in with Google to upvote feature requests.');
    (err as { requiresLogin?: boolean }).requiresLogin = true;
    throw err;
  }
  if (!res.ok || !payload.item) {
    throw new Error(payload.error || 'Failed to save vote.');
  }
  return { item: payload.item };
}

export function formatFeedbackSuccessMessage(
  category: FeedbackCategory,
  mergedExistingRequest?: boolean,
): string {
  if (category === 'feature_request') {
    return 'Feature request published to the public Upvoting Roadmap & sent to Admin!';
  }
  if (category === 'stock_request') {
    return mergedExistingRequest
      ? 'Another user already requested this ticker — your vote incremented its queue demand count!'
      : 'Stock fetch request added to the queue for Admin review.';
  }
  return 'Sent privately to the Admin Inbox. Thank you for helping improve EquityPeerPace!';
}
