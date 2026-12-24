import type { FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Send,
} from 'lucide-react';
import type { CompanyPeerData, FeedbackCategory } from '../../types/financial.ts';
import { FeedbackSubmitHeader } from './FeedbackSubmitHeader.tsx';
import { FeedbackSubmitFields } from './FeedbackSubmitFields.tsx';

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

      <FeedbackSubmitFields
        category={category}
        requestedTicker={requestedTicker}
        onChangeRequestedTicker={onChangeRequestedTicker}
        alreadyCachedRequestedPeer={alreadyCachedRequestedPeer}
        onOpenCachedPeer={onOpenCachedPeer}
        title={title}
        onChangeTitle={onChangeTitle}
        description={description}
        onChangeDescription={onChangeDescription}
        contactEmail={contactEmail}
        onChangeContactEmail={onChangeContactEmail}
        includeDiagnostics={includeDiagnostics}
        onToggleIncludeDiagnostics={onToggleIncludeDiagnostics}
        activeTickers={activeTickers}
        isDark={isDark}
      />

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
              className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-0 text-xs font-semibold underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              View in Roadmap →
            </button>
          )}
          {submitSuccess.category === 'stock_request' && (
            <button
              type="button"
              onClick={onGoToStockQueue}
              className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-0 text-xs font-semibold underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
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
