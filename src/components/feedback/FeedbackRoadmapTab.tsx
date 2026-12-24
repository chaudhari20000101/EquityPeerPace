import { memo, useMemo } from 'react';
import { ArrowBigUp, Lightbulb, Loader2, Lock, LogIn, Plus } from 'lucide-react';
import type { PublicRoadmapItem, RoadmapStatus } from '../../types/financial.ts';
import { ROADMAP_STATUSES, ROADMAP_STATUS_LABELS } from '../../utils/feedback.ts';
import {
  formatFeedbackShortDate,
  getRoadmapStatusBadgeClass,
} from './feedbackModalUtils.ts';

interface FeedbackRoadmapTabProps {
  items: PublicRoadmapItem[];
  filteredItems: PublicRoadmapItem[];
  loading: boolean;
  error: string | null;
  loginPrompt: string | null;
  isLoggedIn: boolean;
  isSigningIn: boolean;
  statusFilter: RoadmapStatus | 'all';
  onChangeStatusFilter: (status: RoadmapStatus | 'all') => void;
  sortMode: 'top' | 'newest';
  onChangeSortMode: (mode: 'top' | 'newest') => void;
  onToggleUpvote: (item: PublicRoadmapItem) => void;
  onSignInWithGoogle: () => void;
  onSuggestFeature: () => void;
}

export const FeedbackRoadmapTab = memo(function FeedbackRoadmapTab({
  items,
  filteredItems,
  loading,
  error,
  loginPrompt,
  isLoggedIn,
  isSigningIn,
  statusFilter,
  onChangeStatusFilter,
  sortMode,
  onChangeSortMode,
  onToggleUpvote,
  onSignInWithGoogle,
  onSuggestFeature,
}: FeedbackRoadmapTabProps) {
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const status of ROADMAP_STATUSES) counts[status] = 0;
    for (const item of items) {
      counts[item.roadmapStatus] = (counts[item.roadmapStatus] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  return (
    <div className="space-y-4">
      {/* Filter & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter roadmap by status">
          <button
            type="button"
            aria-pressed={statusFilter === 'all'}
            onClick={() => onChangeStatusFilter('all')}
            className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              statusFilter === 'all'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 border-slate-900 dark:border-slate-100'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            All ({items.length})
          </button>
          {ROADMAP_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => onChangeStatusFilter(status)}
              className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                statusFilter === status
                  ? 'bg-blue-700 dark:bg-blue-600 text-white border-blue-700 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {ROADMAP_STATUS_LABELS[status]} ({statusCounts[status] ?? 0})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Sort roadmap items"
            value={sortMode}
            onChange={(e) => onChangeSortMode(e.target.value === 'newest' ? 'newest' : 'top')}
            className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <option value="top">Most Upvoted</option>
            <option value="newest">Newest First</option>
          </select>
          <button
            type="button"
            onClick={onSuggestFeature}
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Suggest Feature</span>
          </button>
        </div>
      </div>

      {loginPrompt && !isLoggedIn && (
        <div
          role="status"
          aria-live="polite"
          data-testid="roadmap-login-prompt"
          className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200"
        >
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <span>{loginPrompt}</span>
          </div>
          <button
            type="button"
            onClick={onSignInWithGoogle}
            disabled={isSigningIn}
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <LogIn className="w-3 h-3" aria-hidden="true" />
            <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Loading feature roadmap…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
        >
          {error}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="p-8 text-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 space-y-2">
          <Lightbulb className="w-6 h-6 mx-auto text-slate-400" aria-hidden="true" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            No feature requests in this stage yet
          </p>
          <p className="text-[11px]">
            Be the first to suggest a chart, metric, or workflow improvement.
          </p>
          <button
            type="button"
            onClick={onSuggestFeature}
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Suggest Feature</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5" data-testid="roadmap-list">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              data-testid={`roadmap-item-${item.id}`}
              className="flex items-start gap-3 p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70"
            >
              <button
                type="button"
                onClick={() => onToggleUpvote(item)}
                aria-pressed={item.hasUpvoted}
                aria-label={`${item.hasUpvoted ? 'Remove upvote from' : 'Upvote'} ${item.title} (${item.upvoteCount} votes)`}
                data-testid={`roadmap-upvote-${item.id}`}
                className={`w-12 min-h-[44px] py-1.5 rounded-md border flex flex-col items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  item.hasUpvoted
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
                title={item.hasUpvoted ? 'Remove your upvote' : 'Upvote this feature request'}
              >
                <ArrowBigUp
                  className={`w-4 h-4 ${item.hasUpvoted ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
                <span className="font-mono text-xs font-bold tabular-nums">
                  {item.upvoteCount}
                </span>
              </button>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${getRoadmapStatusBadgeClass(
                      item.roadmapStatus,
                    )}`}
                  >
                    {ROADMAP_STATUS_LABELS[item.roadmapStatus]}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {item.description}
                </p>
                {item.adminReplyNote && (
                  <div className="p-2 rounded bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/70 text-[11px] text-blue-900 dark:text-blue-200">
                    <span className="font-semibold">Admin Note:</span>{' '}
                    {item.adminReplyNote}
                  </div>
                )}
                <div className="text-[10px] text-slate-400 dark:text-slate-500">
                  Suggested by {item.authorLabel} · {formatFeedbackShortDate(item.createdAt)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
