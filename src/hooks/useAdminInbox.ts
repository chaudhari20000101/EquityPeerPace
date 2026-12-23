import { useCallback, useEffect, useState } from 'react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  FeedbackAdminStatus,
  FeedbackCategory,
  FeedbackInboxItem,
  RoadmapStatus,
} from '../types/financial.ts';

interface UseAdminInboxOptions {
  open: boolean;
  activeTab: 'session' | 'inbox';
  adminStatus: AdminAuthStatus;
  adminToken: string | null;
  hasUser: boolean;
  getFreshIdToken: () => Promise<string | null>;
  onInboxCountsChange?: (counts: {
    unreadInboxCount: number;
    pendingStockRequestCount: number;
  }) => void;
  onStockFetchedFromInbox?: (peer: CompanyPeerData) => void;
}

export function useAdminInbox({
  open,
  activeTab,
  adminStatus,
  adminToken,
  hasUser,
  getFreshIdToken,
  onInboxCountsChange,
  onStockFetchedFromInbox,
}: UseAdminInboxOptions) {
  const [inboxItems, setInboxItems] = useState<FeedbackInboxItem[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [inboxNotice, setInboxNotice] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<FeedbackCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<FeedbackAdminStatus | 'all'>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setInboxNotice(null);
    setInboxError(null);
    setConfirmDeleteId(null);
  }, [open]);

  const resolveToken = useCallback(async (): Promise<string | null> => {
    if (adminStatus.authMethod === 'firebase_google' && hasUser) {
      const fresh = await getFreshIdToken();
      if (fresh) return fresh;
    }
    return adminToken;
  }, [adminStatus.authMethod, adminToken, hasUser, getFreshIdToken]);

  const loadInbox = useCallback(async () => {
    if (!adminStatus.authenticated) return;
    const token = await resolveToken();
    if (!token) return;

    setInboxLoading(true);
    setInboxError(null);
    try {
      const params = new URLSearchParams();
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const query = params.toString();

      const res = await fetch(`/api/admin/inbox${query ? `?${query}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = (await res.json()) as {
        items?: FeedbackInboxItem[];
        counts?: { unreadInboxCount: number; pendingStockRequestCount: number };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || `Unable to load Admin Inbox (HTTP ${res.status}).`);
      }

      const items = Array.isArray(payload.items) ? payload.items : [];
      setInboxItems(items);
      setNoteDrafts((prev) => {
        const next = { ...prev };
        for (const item of items) {
          if (next[item.id] === undefined) {
            next[item.id] = item.adminReplyNote || '';
          }
        }
        return next;
      });
      if (payload.counts) {
        onInboxCountsChange?.(payload.counts);
      }
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : 'Unable to load Admin Inbox.');
    } finally {
      setInboxLoading(false);
    }
  }, [adminStatus.authenticated, resolveToken, categoryFilter, statusFilter, onInboxCountsChange]);

  useEffect(() => {
    if (!open || !adminStatus.authenticated || activeTab !== 'inbox') return;
    void loadInbox();
  }, [open, adminStatus.authenticated, activeTab, loadInbox]);

  const handleNoteDraftChange = useCallback((id: string, value: string) => {
    setNoteDrafts((prev) => ({ ...prev, [id]: value }));
  }, []);

  const handlePatchInboxItem = useCallback(
    async (
      id: string,
      patch: {
        adminStatus?: FeedbackAdminStatus;
        roadmapStatus?: RoadmapStatus;
        isPublicRoadmap?: boolean;
        adminReplyNote?: string | null;
      },
    ) => {
      const token = await resolveToken();
      if (!token) return;
      setBusyItemId(id);
      setInboxError(null);
      setInboxNotice(null);

      try {
        const res = await fetch(`/api/admin/inbox/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(patch),
        });
        const payload = (await res.json()) as {
          item?: FeedbackInboxItem;
          counts?: { unreadInboxCount: number; pendingStockRequestCount: number };
          error?: string;
        };
        if (!res.ok || !payload.item) {
          throw new Error(payload.error || 'Unable to update inbox item.');
        }

        setInboxItems((prev) => prev.map((row) => (row.id === id ? payload.item! : row)));
        setNoteDrafts((prev) => ({
          ...prev,
          [id]: payload.item!.adminReplyNote || '',
        }));
        if (payload.counts) {
          onInboxCountsChange?.(payload.counts);
        }
        setInboxNotice('Inbox item updated.');
      } catch (err) {
        setInboxError(err instanceof Error ? err.message : 'Unable to update inbox item.');
      } finally {
        setBusyItemId(null);
      }
    },
    [resolveToken, onInboxCountsChange],
  );

  const handleFetchRequestedStock = useCallback(
    async (item: FeedbackInboxItem) => {
      const token = await resolveToken();
      if (!token || !item.requestedTicker) return;

      setBusyItemId(item.id);
      setInboxError(null);
      setInboxNotice(null);

      try {
        const res = await fetch(`/api/admin/inbox/${encodeURIComponent(item.id)}/fetch-stock`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ ticker: item.requestedTicker }),
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          peer?: CompanyPeerData;
          item?: FeedbackInboxItem;
          counts?: { unreadInboxCount: number; pendingStockRequestCount: number };
          warning?: string;
          error?: string;
        };
        if (!res.ok || !payload.ok || !payload.peer) {
          throw new Error(payload.error || `Failed to fetch ${item.requestedTicker}.`);
        }

        onStockFetchedFromInbox?.(payload.peer);
        if (payload.item) {
          setInboxItems((prev) => prev.map((row) => (row.id === item.id ? payload.item! : row)));
          setNoteDrafts((prev) => ({
            ...prev,
            [item.id]: payload.item!.adminReplyNote || '',
          }));
        }
        if (payload.counts) {
          onInboxCountsChange?.(payload.counts);
        }
        setInboxNotice(
          payload.warning
            ? `Fetched ${payload.peer.ticker} into shared DB (${payload.warning}).`
            : `Fetched ${payload.peer.ticker} (${payload.peer.companyName}) into shared DB and resolved queue request.`,
        );
      } catch (err) {
        setInboxError(err instanceof Error ? err.message : 'Unable to fetch requested stock.');
      } finally {
        setBusyItemId(null);
      }
    },
    [resolveToken, onStockFetchedFromInbox, onInboxCountsChange],
  );

  const handleDeleteInboxItem = useCallback(
    async (id: string) => {
      const token = await resolveToken();
      if (!token) return;
      setBusyItemId(id);
      setInboxError(null);
      setInboxNotice(null);

      try {
        const res = await fetch(`/api/admin/inbox/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = (await res.json()) as {
          ok?: boolean;
          counts?: { unreadInboxCount: number; pendingStockRequestCount: number };
          error?: string;
        };
        if (!res.ok || !payload.ok) {
          throw new Error(payload.error || 'Unable to delete inbox item.');
        }
        setInboxItems((prev) => prev.filter((row) => row.id !== id));
        setConfirmDeleteId(null);
        if (payload.counts) {
          onInboxCountsChange?.(payload.counts);
        }
        setInboxNotice('Inbox item deleted.');
      } catch (err) {
        setInboxError(err instanceof Error ? err.message : 'Unable to delete inbox item.');
      } finally {
        setBusyItemId(null);
      }
    },
    [resolveToken, onInboxCountsChange],
  );

  return {
    inboxItems,
    inboxLoading,
    inboxError,
    inboxNotice,
    categoryFilter,
    setCategoryFilter,
    statusFilter,
    setStatusFilter,
    noteDrafts,
    busyItemId,
    confirmDeleteId,
    setConfirmDeleteId,
    loadInbox,
    handleNoteDraftChange,
    handlePatchInboxItem,
    handleFetchRequestedStock,
    handleDeleteInboxItem,
  };
}
