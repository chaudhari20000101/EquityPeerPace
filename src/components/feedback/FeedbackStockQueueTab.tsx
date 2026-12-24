import { memo, type FormEvent } from 'react';
import { Clock, Compass, Loader2, Lock, LogIn, Plus } from 'lucide-react';
import type { PublicStockRequestItem } from '../../types/financial.ts';
import { formatFeedbackShortDate } from './feedbackModalUtils.ts';

interface FeedbackStockQueueTabProps {
  stockRequests: PublicStockRequestItem[];
  loading: boolean;
  error: string | null;
  quickNotice: string | null;
  quickTickerInput: string;
  onChangeQuickTickerInput: (value: string) => void;
  quickTickerNote: string;
  onChangeQuickTickerNote: (value: string) => void;
  quickSubmitting: boolean;
  isLoggedIn: boolean;
  isSigningIn: boolean;
  onSignInWithGoogle: () => void;
  onSubmitQuickRequest: (e: FormEvent) => void;
  onLoadInStudy: (ticker: string) => void;
}

export const FeedbackStockQueueTab = memo(function FeedbackStockQueueTab({
  stockRequests,
  loading,
  error,
  quickNotice,
  quickTickerInput,
  onChangeQuickTickerInput,
  quickTickerNote,
  onChangeQuickTickerNote,
  quickSubmitting,
  isLoggedIn,
  isSigningIn,
  onSignInWithGoogle,
  onSubmitQuickRequest,
  onLoadInStudy,
}: FeedbackStockQueueTabProps) {
  return (
    <div className="space-y-4">
      {/* Quick Inline Stock Request Bar */}
      <form
        onSubmit={onSubmitQuickRequest}
        className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <Compass className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <span>Request Missing NSE / BSE Stock for Admin Fetch</span>
          </div>
          {!isLoggedIn && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-800 dark:text-blue-300">
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>Login required to submit requests</span>
            </span>
          )}
        </div>
        {!isLoggedIn && (
          <div
            data-testid="stock-queue-login-prompt"
            className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-[11px]"
          >
            <span>
              Guests can browse the queue and open cached stocks below. Sign in with Google
              to request a new stock fetch.
            </span>
            <button
              type="button"
              onClick={onSignInWithGoogle}
              disabled={isSigningIn}
              data-testid="stock-queue-login-btn"
              className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              <LogIn className="w-3 h-3" aria-hidden="true" />
              <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          </div>
        )}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            aria-label="Stock ticker to request"
            value={quickTickerInput}
            onChange={(e) => onChangeQuickTickerInput(e.target.value.toUpperCase())}
            placeholder="Ticker (e.g. DMART)"
            required
            disabled={!isLoggedIn}
            data-testid="quick-stock-request-ticker"
            className="sm:w-40 h-9 sm:h-8 px-2.5 text-xs font-mono uppercase bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60"
          />
          <input
            type="text"
            aria-label="Optional stock request note"
            value={quickTickerNote}
            onChange={(e) => onChangeQuickTickerNote(e.target.value)}
            placeholder="Optional note (e.g. Retail peer comparison)"
            maxLength={240}
            disabled={!isLoggedIn}
            className="flex-1 h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!isLoggedIn || quickSubmitting || !quickTickerInput.trim()}
            data-testid="quick-stock-request-submit"
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            {quickSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : !isLoggedIn ? (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{!isLoggedIn ? 'Sign in to Request' : 'Request Fetch'}</span>
          </button>
        </div>
        {quickNotice && (
          <p role="status" aria-live="polite" className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            {quickNotice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-[11px] font-medium text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
      </form>

      {loading && stockRequests.length === 0 ? (
        <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Loading stock request queue…</span>
        </div>
      ) : stockRequests.length === 0 ? (
        <div className="p-8 text-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 space-y-1.5">
          <Clock className="w-6 h-6 mx-auto text-slate-400" aria-hidden="true" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            No pending stock requests right now
          </p>
          <p className="text-[11px]">
            If an uncached stock fails for non-admin visitors, request its ticker above so
            Admin can fetch and cache it once for everyone.
          </p>
        </div>
      ) : (
        <div className="space-y-2" data-testid="stock-request-queue-list">
          {stockRequests.map((reqItem) => (
            <div
              key={reqItem.id}
              data-testid={`stock-queue-item-${reqItem.ticker}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                    {reqItem.ticker}
                  </span>
                  {reqItem.companyName && (
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                      · {reqItem.companyName}
                    </span>
                  )}
                  {reqItem.requestCount > 1 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      ×{reqItem.requestCount} requests
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                      reqItem.status === 'fetched'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : reqItem.status === 'declined'
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    {reqItem.status === 'fetched'
                      ? 'Fetched & Cached'
                      : reqItem.status === 'declined'
                        ? 'Declined'
                        : 'Pending Admin Fetch'}
                  </span>
                </div>
                {reqItem.note && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-pre-line">
                    {reqItem.note}
                  </p>
                )}
                {reqItem.adminReplyNote && (
                  <p className="text-[11px] text-blue-700 dark:text-blue-400">
                    <strong>Admin:</strong> {reqItem.adminReplyNote}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] text-slate-400">
                  {formatFeedbackShortDate(reqItem.updatedAt)}
                </span>
                {reqItem.isCachedInDb && (
                  <button
                    type="button"
                    onClick={() => onLoadInStudy(reqItem.ticker)}
                    className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
                  >
                    Load in Study
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
