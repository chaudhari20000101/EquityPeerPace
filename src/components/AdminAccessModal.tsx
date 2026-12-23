import { useEffect, useState, type FormEvent } from 'react';
import { Database, Inbox, KeyRound, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useAdminInbox } from '../hooks/useAdminInbox.ts';
import type { AdminAuthStatus, CompanyPeerData } from '../types/financial.ts';
import { AdminInboxTab } from './admin/AdminInboxTab.tsx';
import { AdminSessionTab } from './admin/AdminSessionTab.tsx';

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

  useEffect(() => {
    if (!open) return;
    setActiveTab(adminStatus.authenticated ? initialTab : 'session');
  }, [open, initialTab, adminStatus.authenticated]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const inbox = useAdminInbox({
    open,
    activeTab,
    adminStatus,
    adminToken,
    hasUser: Boolean(user),
    getFreshIdToken,
    onInboxCountsChange,
    onStockFetchedFromInbox,
  });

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

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setActiveTab((prev) => (prev === 'session' ? 'inbox' : 'session'));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-access-modal-title"
      data-testid="admin-access-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${
          adminStatus.authenticated && activeTab === 'inbox' ? 'max-w-3xl max-h-[88vh]' : 'max-w-md'
        } flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl overflow-hidden transition-all`}
      >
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
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {adminStatus.authenticated && (
          <div
            className="px-5 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 bg-slate-50/70 dark:bg-slate-950/40 shrink-0"
            role="tablist"
            aria-label="Admin console sections"
            onKeyDown={handleTabKeyDown}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'session'}
              data-testid="admin-tab-session"
              onClick={() => setActiveTab('session')}
              className={`inline-flex items-center gap-1.5 pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-t ${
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
              className={`inline-flex items-center gap-1.5 pb-2.5 px-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-t ${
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

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {adminStatus.authenticated && activeTab === 'inbox' ? (
            <AdminInboxTab
              items={inbox.inboxItems}
              loading={inbox.inboxLoading}
              error={inbox.inboxError}
              notice={inbox.inboxNotice}
              categoryFilter={inbox.categoryFilter}
              onChangeCategoryFilter={inbox.setCategoryFilter}
              statusFilter={inbox.statusFilter}
              onChangeStatusFilter={inbox.setStatusFilter}
              noteDrafts={inbox.noteDrafts}
              onChangeNoteDraft={inbox.handleNoteDraftChange}
              busyItemId={inbox.busyItemId}
              confirmDeleteId={inbox.confirmDeleteId}
              onSetConfirmDeleteId={inbox.setConfirmDeleteId}
              onRefresh={() => void inbox.loadInbox()}
              onPatchItem={(id, patch) => void inbox.handlePatchInboxItem(id, patch)}
              onFetchRequestedStock={(item) => void inbox.handleFetchRequestedStock(item)}
              onDeleteItem={(id) => void inbox.handleDeleteInboxItem(id)}
            />
          ) : (
            <AdminSessionTab
              adminStatus={adminStatus}
              driverLabel={driverLabel}
              isBootstrap={isBootstrap}
              isGoogleAdmin={isGoogleAdmin}
              userEmail={user?.email}
              hasUser={Boolean(user)}
              isSigningIn={isSigningIn}
              reason={reason}
              passcode={passcode}
              onChangePasscode={setPasscode}
              confirmPasscode={confirmPasscode}
              onChangeConfirmPasscode={setConfirmPasscode}
              submitting={submitting}
              error={error}
              onGoogleAdminSignIn={() => void handleGoogleAdminSignIn()}
              onSubmitPasscode={(e) => void handleSubmit(e)}
              onSignOutGoogle={() => {
                void signOutUser();
                onLogout();
                onClose();
              }}
              onLockSession={() => {
                onLogout();
                onClose();
              }}
              onClose={onClose}
            />
          )}
        </div>
      </div>
    </div>
  );
}
