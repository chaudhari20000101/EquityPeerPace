import {
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { FeedbackCategory } from '../../types/financial.ts';
import { FEEDBACK_CATEGORIES, FEEDBACK_CATEGORY_LABELS } from '../../utils/feedback.ts';
import { getFeedbackCategoryIcon } from './feedbackModalUtils.ts';

interface FeedbackSubmitHeaderProps {
  isLoggedIn: boolean;
  isSigningIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  onSignInWithGoogle: () => void;
  onOpenAdminLogin?: () => void;
  category: FeedbackCategory;
  onSelectCategory: (cat: FeedbackCategory) => void;
}

export function FeedbackSubmitHeader({
  isLoggedIn,
  isSigningIn,
  authError,
  clearAuthError,
  onSignInWithGoogle,
  onOpenAdminLogin,
  category,
  onSelectCategory,
}: FeedbackSubmitHeaderProps) {
  return (
    <>
      {!isLoggedIn && (
        <div
          role="status"
          data-testid="feedback-login-required"
          className="p-3.5 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50/90 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <div className="space-y-1 flex-1 min-w-0">
              <p className="font-semibold text-xs">
                Sign in required to request new stocks or message Admin
              </p>
              <p className="text-[11px] text-blue-900/90 dark:text-blue-200/90 leading-relaxed">
                Browsing already-fetched stocks, charts, peer matrices, and public boards is
                open to Guests. Sign in with Google before sending a fetch request, bug
                report, feature idea, or Admin message.
              </p>
              {authError && (
                <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-amber-800 dark:text-amber-200 font-medium">
                  <span>{authError}</span>
                  <button
                    type="button"
                    onClick={clearAuthError}
                    className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-0 underline shrink-0 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            <button
              type="button"
              onClick={onSignInWithGoogle}
              disabled={isSigningIn}
              data-testid="feedback-google-signin-btn"
              className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              {isSigningIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
            {onOpenAdminLogin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                data-testid="feedback-admin-login-btn"
                className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-medium text-blue-900 dark:text-blue-200 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Or unlock Admin</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <span
          id="feedback-category-label"
          className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          What would you like to send?
        </span>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-labelledby="feedback-category-label"
        >
          {FEEDBACK_CATEGORIES.map((cat) => {
            const Icon = getFeedbackCategoryIcon(cat);
            const selected = category === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={selected}
                data-testid={`feedback-cat-${cat}`}
                onClick={() => onSelectCategory(cat)}
                className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3 rounded-md border text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  selected
                    ? 'bg-blue-700 dark:bg-blue-600 border-blue-700 dark:border-blue-600 text-white'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{FEEDBACK_CATEGORY_LABELS[cat]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-2.5 rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
        {category === 'feature_request' ? (
          <>
            <Sparkles className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
            <span>
              Feature ideas appear on the public <strong>Feature Roadmap</strong> so other
              investors can upvote them. Emails and diagnostics always remain private.
            </span>
          </>
        ) : category === 'stock_request' ? (
          <>
            <TrendingUp className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
            <span>
              Requested tickers join the public <strong>Stock Request Queue</strong> so
              Admin can fetch &amp; cache them into the shared database for everyone.
            </span>
          </>
        ) : (
          <>
            <MessageSquare className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            <span>
              Sent privately to the <strong>Admin Inbox</strong> only (never shown publicly).
            </span>
          </>
        )}
      </div>
    </>
  );
}
