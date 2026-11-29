import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  DownloadCloud,
  Inbox,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  FeedbackAdminStatus,
  FeedbackCategory,
  FeedbackInboxItem,
  RoadmapStatus,
} from '../types/financial.ts';
import {
  FEEDBACK_ADMIN_STATUSES,
  FEEDBACK_ADMIN_STATUS_LABELS,
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
  ROADMAP_STATUSES,
  ROADMAP_STATUS_LABELS,
} from '../utils/feedback.ts';

interface AdminAccessModalProps {
  open: boolean;
  adminStatus: AdminAuthStatus;
  adminToken: string | null;
  reason?: string | null;
  initialTab?: 'session' | 'inbox';
  onClose: () => void;
  onAuthenticated: (token: string, nextStatus: AdminAuthStatus) => void;
  onLogout: () => void;
  onInboxCountsChange?: (counts: {
    unreadInboxCount: number;
    pendingStockRequestCount: number;
  }) => void;
  onStockFetchedFromInbox?: (peer: CompanyPeerData) => void;
}

function formatInboxTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getCategoryBadgeStyle(category: FeedbackCategory): string {
  switch (category) {
    case 'bug_report':
      return 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-900';
    case 'stock_request':
      return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'feature_request':
      return 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    case 'guidance_correction':
      return 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
    case 'general_message':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

export function AdminAccessModal({
  open,
  adminStatus,
  adminToken,
  reason,
  initialTab = 'session',
  onClose,
  onAuthenticated,
  onLogout,
  onInboxCountsChange,
  onStockFetchedFromInbox,
}: AdminAccessModalProps) {
  const { user, isSigningIn, signInWithGoogle, signOutUser, getFreshIdToken } = useAuth();
  const [activeTab, setActiveTab] = useState<'session' | 'inbox'>(initialTab);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Admin Inbox State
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
    setActiveTab(adminStatus.authenticated ? initialTab : 'session');
    setInboxNotice(null);
    setInboxError(null);
    setConfirmDeleteId(null);
  }, [open, initialTab, adminStatus.authenticated]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const resolveToken = useCallback(async (): Promise<string | null> => {
    if (adminStatus.authMethod === 'firebase_google' && user) {
      const fresh = await getFreshIdToken();
      if (fresh) return fresh;
    }
    return adminToken;
  }, [adminStatus.authMethod, adminToken, user, getFreshIdToken]);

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

  if (!open) return null;

  const isBootstrap = adminStatus.mode === 'needs_bootstrap' && !adminStatus.authenticated;
  const driverLabel =
    adminStatus.driver === 'turso' ? 'Turso Cloud (libSQL)' : 'Local SQLite (libSQL)';
  const isGoogleAdmin = adminStatus.authenticated && adminStatus.authMethod === 'firebase_google';
  const unreadCount = adminStatus.unreadInboxCount ?? 0;

  const handleGoogleAdminSignIn = async () => {
    setError(null);
    const signedInUser = await signInWithGoogle();
    if (!signedInUser) return;
    try {
      const idToken = await signedInUser.getIdToken(true);
      const res = await fetch('/api/admin/status', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const nextStatus = (await res.json()) as AdminAuthStatus;
        if (nextStatus.authenticated) {
          onAuthenticated(idToken, nextStatus);
          return;
        }
      }
      setError(
        `Signed in as ${signedInUser.email || 'Google user'}, which is a standard member account. Only the workspace owner Google account or Admin password can trigger upstream refetches.`,
      );
    } catch {
      setError('Signed in, but could not verify Admin privileges with the server.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isBootstrap) {
      if (passcode.trim().length < 6) {
        setError('Admin password must be at least 6 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!passcode.trim()) {
      setError('Enter the admin password.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isBootstrap ? '/api/admin/bootstrap' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const payload = (await res.json()) as {
        token?: string;
        adminStatus?: AdminAuthStatus;
        error?: string;
      };
      if (!res.ok || !payload.token) {
        throw new Error(payload.error || `Authentication failed (HTTP ${res.status}).`);
      }

      const nextStatus: AdminAuthStatus = payload.adminStatus ?? {
        ...adminStatus,
        authenticated: true,
        authMethod: 'passcode',
        mode: isBootstrap ? 'claimed' : adminStatus.mode,
      };
      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(payload.token, nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify admin access.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatchInboxItem = async (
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

      setInboxItems((prev) =>
        prev.map((row) => (row.id === id ? payload.item! : row)),
      );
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
  };

  const handleFetchRequestedStock = async (item: FeedbackInboxItem) => {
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
        setInboxItems((prev) =>
          prev.map((row) => (row.id === item.id ? payload.item! : row)),
        );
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
  };

  const handleDeleteInboxItem = async (id: string) => {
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
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-access-modal-title"
      data-testid="admin-access-modal"
    >
      <div
        className={`w-full ${
          adminStatus.authenticated && activeTab === 'inbox' ? 'max-w-3xl max-h-[88vh]' : 'max-w-md'
        } flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl overflow-hidden transition-all`}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                adminStatus.authenticated
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                  : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
              }`}
            >
              {adminStatus.authenticated ? (
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              ) : (
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="admin-access-modal-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                {adminStatus.authenticated
                  ? 'Admin Console'
                  : isBootstrap
                    ? 'Unlock or Claim Admin Access'
                    : 'Unlock Admin Refetch Controls'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Shared database cache · upstream fetches &amp; inbox are Admin-only
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin access dialog"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Authenticated Tab Switcher */}
        {adminStatus.authenticated && (
          <div
            className="px-5 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 bg-slate-50/70 dark:bg-slate-950/40 shrink-0"
            role="tablist"
            aria-label="Admin console sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'session'}
              data-testid="admin-tab-session"
              onClick={() => setActiveTab('session')}
              className={`inline-flex items-center gap-1.5 pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'session'
                  ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Session &amp; DB</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inbox'}
              data-testid="admin-tab-inbox"
              onClick={() => setActiveTab('inbox')}
              className={`inline-flex items-center gap-1.5 pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'inbox'
                  ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Admin Inbox</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                  {unreadCount} new
                </span>
              )}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {adminStatus.authenticated && activeTab === 'inbox' ? (
            <div className="space-y-4" data-testid="admin-inbox-panel">
              {/* Filter & Refresh Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter inbox by category"
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as FeedbackCategory | 'all')
                    }
                    data-testid="admin-inbox-category-filter"
                    className="h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">All Categories</option>
                    {FEEDBACK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {FEEDBACK_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter inbox by status"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as FeedbackAdminStatus | 'all')
                    }
                    data-testid="admin-inbox-status-filter"
                    className="h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">All Statuses</option>
                    {FEEDBACK_ADMIN_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {FEEDBACK_ADMIN_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => void loadInbox()}
                  disabled={inboxLoading}
                  data-testid="admin-inbox-refresh-btn"
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${inboxLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              </div>

              {inboxNotice && (
                <div
                  role="status"
                  className="flex items-center gap-2 p-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{inboxNotice}</span>
                </div>
              )}

              {inboxError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{inboxError}</span>
                </div>
              )}

              {inboxLoading && inboxItems.length === 0 ? (
                <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Loading Admin Inbox…</span>
                </div>
              ) : inboxItems.length === 0 ? (
                <div className="p-8 text-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                  <Inbox className="w-6 h-6 mx-auto mb-2 text-slate-400" aria-hidden="true" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    No messages matching this filter
                  </p>
                  <p className="text-[11px] mt-1">
                    Bug reports, feature requests, stock fetch requests, and user messages appear
                    here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3" data-testid="admin-inbox-list">
                  {inboxItems.map((item) => {
                    const isBusy = busyItemId === item.id;
                    return (
                      <div
                        key={item.id}
                        data-testid={`admin-inbox-item-${item.id}`}
                        className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/80 space-y-2.5"
                      >
                        {/* Top row: Category + Ticker + Status dropdown */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${getCategoryBadgeStyle(
                                item.category,
                              )}`}
                            >
                              {FEEDBACK_CATEGORY_LABELS[item.category]}
                            </span>
                            {item.requestedTicker && (
                              <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950">
                                {item.requestedTicker}
                              </span>
                            )}
                            {item.requestCount > 1 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                ×{item.requestCount} users
                              </span>
                            )}
                            {item.category === 'feature_request' && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                                ▲ {item.upvoteCount} upvotes
                              </span>
                            )}
                            <span className="text-[10px] text-slate-400">
                              {formatInboxTimestamp(item.createdAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Admin status for ${item.title}`}
                              value={item.adminStatus}
                              disabled={isBusy}
                              data-testid={`admin-inbox-status-select-${item.id}`}
                              onChange={(e) =>
                                void handlePatchInboxItem(item.id, {
                                  adminStatus: e.target.value as FeedbackAdminStatus,
                                })
                              }
                              className="h-7 px-2 text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100"
                            >
                              {FEEDBACK_ADMIN_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {FEEDBACK_ADMIN_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>

                            {confirmDeleteId === item.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteInboxItem(item.id)}
                                  className="h-7 px-2 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="h-7 px-1.5 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label="Delete inbox item"
                                className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Title & Message */}
                        <div className="space-y-1">
                          <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                            {item.description}
                          </p>
                        </div>

                        {/* Sender Meta & Diagnostics */}
                        {(item.authorName || item.contactEmail || item.diagnostics) && (
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                            {item.authorName && (
                              <span>
                                From: <strong className="text-slate-700 dark:text-slate-200">{item.authorName}</strong>
                              </span>
                            )}
                            {item.contactEmail && (
                              <span className="inline-flex items-center gap-1 font-mono text-slate-700 dark:text-slate-200">
                                <Mail className="w-3 h-3 text-slate-400" aria-hidden="true" />
                                {item.contactEmail}
                              </span>
                            )}
                            {item.diagnostics && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                Context:{' '}
                                {item.diagnostics.activeTickers?.join(', ') || 'Launcher'}
                                {item.diagnostics.focalTicker
                                  ? ` (Focal ${item.diagnostics.focalTicker})`
                                  : ''}
                                {item.diagnostics.theme ? ` · ${item.diagnostics.theme}` : ''}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Feature Request Roadmap Controls */}
                        {item.category === 'feature_request' && (
                          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                              <span>Roadmap Stage:</span>
                              <select
                                value={item.roadmapStatus}
                                disabled={isBusy}
                                data-testid={`admin-inbox-roadmap-select-${item.id}`}
                                onChange={(e) =>
                                  void handlePatchInboxItem(item.id, {
                                    roadmapStatus: e.target.value as RoadmapStatus,
                                  })
                                }
                                className="h-7 px-2 text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100"
                              >
                                {ROADMAP_STATUSES.map((rs) => (
                                  <option key={rs} value={rs}>
                                    {ROADMAP_STATUS_LABELS[rs]}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.isPublicRoadmap}
                                disabled={isBusy}
                                onChange={(e) =>
                                  void handlePatchInboxItem(item.id, {
                                    isPublicRoadmap: e.target.checked,
                                  })
                                }
                                className="rounded border-slate-300 dark:border-slate-600 text-blue-700"
                              />
                              <span>Visible on Public Roadmap</span>
                            </label>
                          </div>
                        )}

                        {/* Admin Note / Reply + Stock Fetch Action */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={noteDrafts[item.id] ?? ''}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Write Admin note / public roadmap response…"
                            maxLength={500}
                            data-testid={`admin-inbox-note-input-${item.id}`}
                            className="flex-1 min-w-[200px] h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            data-testid={`admin-inbox-save-note-${item.id}`}
                            onClick={() =>
                              void handlePatchInboxItem(item.id, {
                                adminReplyNote: noteDrafts[item.id] ?? '',
                              })
                            }
                            className="h-8 px-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer"
                          >
                            Save Note
                          </button>

                          {item.category === 'stock_request' &&
                            item.requestedTicker &&
                            item.adminStatus !== 'resolved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                data-testid={`admin-inbox-fetch-stock-${item.id}`}
                                onClick={() => void handleFetchRequestedStock(item)}
                                className="inline-flex items-center gap-1.5 h-8 px-3 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>Fetch {item.requestedTicker} &amp; Resolve</span>
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Shared DB Summary */}
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                    <Database className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <span>{driverLabel}</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Drizzle ORM + Firestore
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                  <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {adminStatus.cachedStockCount}
                    </div>
                    <div className="text-[10px] text-slate-500">Stocks</div>
                  </div>
                  <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {adminStatus.guidanceCount}
                    </div>
                    <div className="text-[10px] text-slate-500">Guidance</div>
                  </div>
                  <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {adminStatus.savedListCount}
                    </div>
                    <div className="text-[10px] text-slate-500">Local Lists</div>
                  </div>
                  <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {adminStatus.marketCacheCount}
                    </div>
                    <div className="text-[10px] text-slate-500">Market</div>
                  </div>
                </div>
              </div>

              {reason && !adminStatus.authenticated && (
                <div className="flex items-start gap-2 p-2.5 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200">
                  <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                  <span>{reason}</span>
                </div>
              )}

              {adminStatus.authenticated ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2 p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-semibold">
                        {isGoogleAdmin
                          ? `Unlocked via Google Owner Account (${adminStatus.adminEmail || user?.email || 'Verified Admin'})`
                          : 'Admin refetch controls are unlocked via Admin Password.'}
                      </p>
                      <p className="text-[11px] opacity-90">
                        You can fetch uncached stocks, refetch Fundamentals, Prices, or AI Guidance
                        separately, refresh Screener Market pages, and manage the Admin Inbox.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {isGoogleAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          void signOutUser();
                          onLogout();
                          onClose();
                        }}
                        data-testid="admin-google-signout-btn"
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-950/70 rounded-md cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sign Out of Google</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onLogout();
                          onClose();
                        }}
                        data-testid="admin-lock-session-btn"
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-950/70 rounded-md cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Lock Admin Session</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-9 px-4 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-950 rounded-md cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Primary Option: Google Owner Sign-In */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => void handleGoogleAdminSignIn()}
                      disabled={isSigningIn}
                      data-testid="admin-google-signin-btn"
                      className="w-full inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isSigningIn ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700 dark:text-blue-400" aria-hidden="true" />
                      ) : (
                        <LogIn className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                      )}
                      <span>
                        {user
                          ? 'Switch Google Account (Owner Admin)'
                          : 'Sign in with Google (Owner Admin)'}
                      </span>
                    </button>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                      Signing in with the workspace owner Google account unlocks Admin automatically.
                    </p>
                  </div>

                  <div className="relative flex items-center">
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                    <span className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Or use Admin Password
                    </span>
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-3">
                    {isBootstrap && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        Alternatively, set a one-time local admin password below if you also want
                        passcode-based Admin access without Google sign-in.
                      </p>
                    )}

                    <div>
                      <label
                        htmlFor="admin-passcode-input"
                        className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        {isBootstrap ? 'Create Admin Password (min 6 characters)' : 'Admin Password'}
                      </label>
                      <input
                        id="admin-passcode-input"
                        type="password"
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        required
                        minLength={isBootstrap ? 6 : 1}
                        data-testid="admin-passcode-input"
                        placeholder={isBootstrap ? 'Choose a strong password…' : 'Enter admin password…'}
                        className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    {isBootstrap && (
                      <div>
                        <label
                          htmlFor="admin-passcode-confirm"
                          className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Confirm Admin Password
                        </label>
                        <input
                          id="admin-passcode-confirm"
                          type="password"
                          value={confirmPasscode}
                          onChange={(e) => setConfirmPasscode(e.target.value)}
                          required
                          minLength={6}
                          data-testid="admin-passcode-confirm-input"
                          placeholder="Re-enter admin password…"
                          className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    )}

                    {error && (
                      <div
                        role="alert"
                        className="flex items-start gap-1.5 p-2.5 rounded bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{error}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onClose}
                        className="h-9 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        data-testid="admin-submit-btn"
                        className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {submitting
                            ? 'Verifying…'
                            : isBootstrap
                              ? 'Claim & Unlock Admin'
                              : 'Unlock Admin'}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
