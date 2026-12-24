import type { FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Unlock,
} from 'lucide-react';
import type { AdminAuthStatus } from '../../types/financial.ts';

interface AdminSessionTabProps {
  adminStatus: AdminAuthStatus;
  driverLabel: string;
  isBootstrap: boolean;
  isGoogleAdmin: boolean;
  userEmail?: string | null;
  hasUser: boolean;
  isSigningIn: boolean;
  reason?: string | null;
  passcode: string;
  onChangePasscode: (val: string) => void;
  confirmPasscode: string;
  onChangeConfirmPasscode: (val: string) => void;
  submitting: boolean;
  error: string | null;
  onGoogleAdminSignIn: () => void;
  onSubmitPasscode: (e: FormEvent) => void;
  onSignOutGoogle: () => void;
  onLockSession: () => void;
  onClose: () => void;
}

export function AdminSessionTab({
  adminStatus,
  driverLabel,
  isBootstrap,
  isGoogleAdmin,
  userEmail,
  hasUser,
  isSigningIn,
  reason,
  passcode,
  onChangePasscode,
  confirmPasscode,
  onChangeConfirmPasscode,
  submitting,
  error,
  onGoogleAdminSignIn,
  onSubmitPasscode,
  onSignOutGoogle,
  onLockSession,
  onClose,
}: AdminSessionTabProps) {
  return (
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
                  ? `Unlocked via Google Owner Account (${adminStatus.adminEmail || userEmail || 'Verified Admin'})`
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
                onClick={onSignOutGoogle}
                data-testid="admin-google-signout-btn"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-950/70 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out of Google</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onLockSession}
                data-testid="admin-lock-session-btn"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 hover:bg-red-100 dark:hover:bg-red-950/70 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lock Admin Session</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-950 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              onClick={onGoogleAdminSignIn}
              disabled={isSigningIn}
              data-testid="admin-google-signin-btn"
              className="w-full inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {isSigningIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700 dark:text-blue-400" aria-hidden="true" />
              ) : (
                <LogIn className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              )}
              <span>
                {hasUser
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

          <form onSubmit={onSubmitPasscode} className="space-y-3">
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
                onChange={(e) => onChangePasscode(e.target.value)}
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
                  onChange={(e) => onChangeConfirmPasscode(e.target.value)}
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
                className="h-9 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="admin-submit-btn"
                className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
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
  );
}
