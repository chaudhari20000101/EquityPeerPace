import { memo } from 'react';
import { AlertCircle, CheckCircle2, Inbox, Loader2, RefreshCw } from 'lucide-react';
import type {
  FeedbackAdminStatus,
  FeedbackCategory,
  FeedbackInboxItem,
  RoadmapStatus,
} from '../../types/financial.ts';
import {
  FEEDBACK_ADMIN_STATUSES,
  FEEDBACK_ADMIN_STATUS_LABELS,
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
} from '../../utils/feedback.ts';
import { AdminInboxItemCard } from './AdminInboxItemCard.tsx';

interface AdminInboxTabProps {
  items: FeedbackInboxItem[];
  loading: boolean;
  error: string | null;
  notice: string | null;
  categoryFilter: FeedbackCategory | 'all';
  onChangeCategoryFilter: (cat: FeedbackCategory | 'all') => void;
  statusFilter: FeedbackAdminStatus | 'all';
  onChangeStatusFilter: (status: FeedbackAdminStatus | 'all') => void;
  noteDrafts: Record<string, string>;
  onChangeNoteDraft: (id: string, value: string) => void;
  busyItemId: string | null;
  confirmDeleteId: string | null;
  onSetConfirmDeleteId: (id: string | null) => void;
  onRefresh: () => void;
  onPatchItem: (
    id: string,
    patch: {
      adminStatus?: FeedbackAdminStatus;
      roadmapStatus?: RoadmapStatus;
      isPublicRoadmap?: boolean;
      adminReplyNote?: string | null;
    },
  ) => void;
  onFetchRequestedStock: (item: FeedbackInboxItem) => void;
  onDeleteItem: (id: string) => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900';

export const AdminInboxTab = memo(function AdminInboxTab({
  items,
  loading,
  error,
  notice,
  categoryFilter,
  onChangeCategoryFilter,
  statusFilter,
  onChangeStatusFilter,
  noteDrafts,
  onChangeNoteDraft,
  busyItemId,
  confirmDeleteId,
  onSetConfirmDeleteId,
  onRefresh,
  onPatchItem,
  onFetchRequestedStock,
  onDeleteItem,
}: AdminInboxTabProps) {
  return (
    <div className="space-y-4" data-testid="admin-inbox-panel">
      {/* Filter & Refresh Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter inbox by category"
            value={categoryFilter}
            onChange={(e) => onChangeCategoryFilter(e.target.value as FeedbackCategory | 'all')}
            data-testid="admin-inbox-category-filter"
            className={`min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 ${FOCUS_RING}`}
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
            onChange={(e) => onChangeStatusFilter(e.target.value as FeedbackAdminStatus | 'all')}
            data-testid="admin-inbox-status-filter"
            className={`min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-100 ${FOCUS_RING}`}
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
          onClick={onRefresh}
          disabled={loading}
          data-testid="admin-inbox-refresh-btn"
          className={`inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer ${FOCUS_RING}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 p-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Loading Admin Inbox…</span>
        </div>
      ) : items.length === 0 ? (
        <div className="p-8 text-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400">
          <Inbox className="w-6 h-6 mx-auto mb-2 text-slate-400" aria-hidden="true" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            No messages matching this filter
          </p>
          <p className="text-[11px] mt-1">
            Bug reports, feature requests, stock fetch requests, and user messages appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="admin-inbox-list">
          {items.map((item) => (
            <AdminInboxItemCard
              key={item.id}
              item={item}
              noteDraft={noteDrafts[item.id] ?? ''}
              isBusy={busyItemId === item.id}
              isConfirmingDelete={confirmDeleteId === item.id}
              onChangeNoteDraft={onChangeNoteDraft}
              onSetConfirmDeleteId={onSetConfirmDeleteId}
              onPatchItem={onPatchItem}
              onFetchRequestedStock={onFetchRequestedStock}
              onDeleteItem={onDeleteItem}
            />
          ))}
        </div>
      )}
    </div>
  );
});
