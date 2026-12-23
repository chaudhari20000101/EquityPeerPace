import { memo } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  DownloadCloud,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  Trash2,
} from 'lucide-react';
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
  ROADMAP_STATUSES,
  ROADMAP_STATUS_LABELS,
} from '../../utils/feedback.ts';
import { formatInboxTimestamp, getInboxCategoryBadgeStyle } from './adminModalUtils.ts';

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
            onChange={(e) => onChangeStatusFilter(e.target.value as FeedbackAdminStatus | 'all')}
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
          onClick={onRefresh}
          disabled={loading}
          data-testid="admin-inbox-refresh-btn"
          className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer"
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
          {items.map((item) => {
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
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${getInboxCategoryBadgeStyle(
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
                        onPatchItem(item.id, {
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
                          onClick={() => onDeleteItem(item.id)}
                          className="h-7 px-2 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetConfirmDeleteId(null)}
                          className="h-7 px-1.5 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSetConfirmDeleteId(item.id)}
                        aria-label={`Delete inbox item ${item.title}`}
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
                        From:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {item.authorName}
                        </strong>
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
                        Context: {item.diagnostics.activeTickers?.join(', ') || 'Launcher'}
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
                          onPatchItem(item.id, {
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
                          onPatchItem(item.id, {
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
                    aria-label={`Admin reply note for ${item.title}`}
                    value={noteDrafts[item.id] ?? ''}
                    onChange={(e) => onChangeNoteDraft(item.id, e.target.value)}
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
                      onPatchItem(item.id, {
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
                        onClick={() => onFetchRequestedStock(item)}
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
  );
});
