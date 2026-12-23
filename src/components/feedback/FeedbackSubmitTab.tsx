import type { FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  Lock,
  Send,
} from 'lucide-react';
import type { CompanyPeerData, FeedbackCategory } from '../../types/financial.ts';
import { FeedbackSubmitHeader } from './FeedbackSubmitHeader.tsx';

interface FeedbackSubmitTabProps {
  isLoggedIn: boolean;
  isSigningIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  onSignInWithGoogle: () => void;
  onOpenAdminLogin?: () => void;
  category: FeedbackCategory;
  onSelectCategory: (cat: FeedbackCategory) => void;
  requestedTicker: string;
  onChangeRequestedTicker: (value: string) => void;
  alreadyCachedRequestedPeer: CompanyPeerData | null;
  onOpenCachedPeer: (ticker: string) => void;
  title: string;
  onChangeTitle: (value: string) => void;
  description: string;
  onChangeDescription: (value: string) => void;
  contactEmail: string;
  onChangeContactEmail: (value: string) => void;
  includeDiagnostics: boolean;
  onToggleIncludeDiagnostics: (checked: boolean) => void;
  activeTickers: string[];
  isDark: boolean;
  submitting: boolean;
  submitError: string | null;
  submitSuccess: { message: string; category: FeedbackCategory } | null;
  onGoToRoadmap: () => void;
  onGoToStockQueue: () => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export function FeedbackSubmitTab({
  isLoggedIn,
  isSigningIn,
  authError,
  clearAuthError,
  onSignInWithGoogle,
  onOpenAdminLogin,
  category,
  onSelectCategory,
  requestedTicker,
  onChangeRequestedTicker,
  alreadyCachedRequestedPeer,
  onOpenCachedPeer,
  title,
  onChangeTitle,
  description,
  onChangeDescription,
  contactEmail,
  onChangeContactEmail,
  includeDiagnostics,
  onToggleIncludeDiagnostics,
  activeTickers,
  isDark,
  submitting,
  submitError,
  submitSuccess,
  onGoToRoadmap,
  onGoToStockQueue,
  onSubmit,
  onClose,
}: FeedbackSubmitTabProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FeedbackSubmitHeader
        isLoggedIn={isLoggedIn}
        isSigningIn={isSigningIn}
        authError={authError}
        clearAuthError={clearAuthError}
        onSignInWithGoogle={onSignInWithGoogle}
        onOpenAdminLogin={onOpenAdminLogin}
        category={category}
        onSelectCategory={onSelectCategory}
      />

      {(category === 'stock_request' || category === 'guidance_correction') && (
        <div>
          <label
            htmlFor="feedback-ticker-input"
            className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            NSE / BSE Ticker Symbol {category === 'stock_request' ? '*' : '(Optional)'}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="feedback-ticker-input"
              type="text"
              value={requestedTicker}
              onChange={(e) => onChangeRequestedTicker(e.target.value.toUpperCase())}
              required={category === 'stock_request'}
              placeholder="e.g. DMART, TATAMOTORS, BAJFINANCE"
              data-testid="feedback-ticker-input"
              className="w-full sm:w-64 h-9 px-3 text-xs font-mono uppercase bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {alreadyCachedRequestedPeer && (
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-[11px]">
                <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <strong>{alreadyCachedRequestedPeer.ticker}</strong> is already cached in DB!
                </span>
                <button
                  type="button"
                  onClick={() => onOpenCachedPeer(alreadyCachedRequestedPeer.ticker)}
                  className="font-semibold underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  Open Now
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div>
        <label
          htmlFor="feedback-title-input"
          className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
        >
          Subject {category === 'stock_request' ? '(Optional — auto-filled if blank)' : '*'}
        </label>
        <input
          id="feedback-title-input"
          type="text"
          value={title}
          onChange={(e) => onChangeTitle(e.target.value)}
          required={category !== 'stock_request'}
          maxLength={120}
          data-testid="feedback-title-input"
          placeholder={
            category === 'bug_report'
              ? 'Short summary (e.g. Correlation label overlaps on mobile)'
              : category === 'feature_request'
                ? 'Short feature title (e.g. Export Peer Matrix to Excel)'
                : category === 'stock_request'
                  ? 'Optional summary (e.g. Add DMART for retail comparison)'
                  : category === 'guidance_correction'
                    ? 'Which metric or quarter needs correction?'
                    : 'Subject of your message to Admin'
          }
          className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      <div>
        <label
          htmlFor="feedback-description-input"
          className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
        >
          Details {category === 'stock_request' ? '(Optional)' : '*'}
        </label>
        <textarea
          id="feedback-description-input"
          value={description}
          onChange={(e) => onChangeDescription(e.target.value)}
          required={category !== 'stock_request'}
          rows={4}
          maxLength={2000}
          data-testid="feedback-description-input"
          placeholder={
            category === 'bug_report'
              ? 'Steps to reproduce, what you expected, and what happened instead…'
              : category === 'feature_request'
                ? 'Describe the workflow or chart capability that would save you research time…'
                : category === 'stock_request'
                  ? 'Optional: which peer study you want this stock for, or Screener.in URL note…'
                  : category === 'guidance_correction'
                    ? 'Share the concall/PPT quarter, expected range, or source link…'
                    : 'Write your message or question for the site Admin…'
          }
          className="w-full p-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="feedback-email-input"
            className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Reply Email (Optional · Admin-only)
          </label>
          <input
            id="feedback-email-input"
            type="email"
            value={contactEmail}
            onChange={(e) => onChangeContactEmail(e.target.value)}
            maxLength={160}
            data-testid="feedback-email-input"
            placeholder="you@example.com (if you want a reply)"
            className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-col justify-end">
          <label className="inline-flex items-start gap-2 p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDiagnostics}
              onChange={(e) => onToggleIncludeDiagnostics(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
              Attach workspace context for Admin debugging
              <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {activeTickers.length > 0
                  ? `Basket: ${activeTickers.slice(0, 4).join(', ')}${activeTickers.length > 4 ? '…' : ''}`
                  : 'Launcher view'}{' '}
                · {isDark ? 'Dark' : 'Light'}
              </span>
            </span>
          </label>
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2 p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      {submitSuccess && (
        <div
          role="status"
          aria-live="polite"
          data-testid="feedback-submit-success"
          className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>{submitSuccess.message}</span>
          </div>
          {submitSuccess.category === 'feature_request' && (
            <button
              type="button"
              onClick={onGoToRoadmap}
              className="text-xs font-semibold underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              View in Roadmap →
            </button>
          )}
          {submitSuccess.category === 'stock_request' && (
            <button
              type="button"
              onClick={onGoToStockQueue}
              className="text-xs font-semibold underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              View Queue →
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="h-9 px-3.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Close
        </button>
        <button
          type="submit"
          disabled={submitting || !isLoggedIn}
          data-testid="feedback-submit-btn"
          title={
            !isLoggedIn
              ? 'Sign in with Google above to submit requests or messages'
              : undefined
          }
          className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
        >
          {submitting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : !isLoggedIn ? (
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>
            {submitting ? 'Sending…' : !isLoggedIn ? 'Sign in to Submit' : 'Submit'}
          </span>
        </button>
      </div>
    </form>
  );
}
