import { memo } from 'react';
import { DownloadCloud, Loader2, Mail, Trash2 } from 'lucide-react';
import type {
  FeedbackAdminStatus,
  FeedbackInboxItem,
  RoadmapStatus,
} from '../../types/financial.ts';
import {
  FEEDBACK_ADMIN_STATUSES,
  FEEDBACK_ADMIN_STATUS_LABELS,
  FEEDBACK_CATEGORY_LABELS,
  ROADMAP_STATUSES,
  ROADMAP_STATUS_LABELS,
} from '../../utils/feedback.ts';
import { formatInboxTimestamp, getInboxCategoryBadgeStyle } from './adminModalUtils.ts';

interface AdminInboxItemCardProps {
  item: FeedbackInboxItem;
  noteDraft: string;
  isBusy: boolean;
  isConfirmingDelete: boolean;
  onChangeNoteDraft: (id: string, value: string) => void;
  onSetConfirmDeleteId: (id: string | null) => void;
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

export const AdminInboxItemCard = memo(function AdminInboxItemCard({
  item,
  noteDraft,
  isBusy,
  isConfirmingDelete,
  onChangeNoteDraft,
  onSetConfirmDeleteId,
  onPatchItem,
  onFetchRequestedStock,
  onDeleteItem,
}: AdminInboxItemCardProps) {
  return (
    <div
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
            className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2 text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 ${FOCUS_RING}`}
          >
            {FEEDBACK_ADMIN_STATUSES.map((st) => (
              <option key={st} value={st}>
                {FEEDBACK_ADMIN_STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          {isConfirmingDelete ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onDeleteItem(item.id)}
                className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 sm:px-2 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer ${FOCUS_RING}`}
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => onSetConfirmDeleteId(null)}
                className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2 sm:px-1.5 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded cursor-pointer ${FOCUS_RING}`}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSetConfirmDeleteId(item.id)}
              aria-label={`Delete inbox item ${item.title}`}
              className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded cursor-pointer ${FOCUS_RING}`}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Title & Message */}
      <div className="space-y-1">
        <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">{item.title}</h3>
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
              <strong className="text-slate-700 dark:text-slate-200">{item.authorName}</strong>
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
              {item.diagnostics.focalTicker ? ` (Focal ${item.diagnostics.focalTicker})` : ''}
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
              className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2 text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 ${FOCUS_RING}`}
            >
              {ROADMAP_STATUSES.map((rs) => (
                <option key={rs} value={rs}>
                  {ROADMAP_STATUS_LABELS[rs]}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={item.isPublicRoadmap}
              disabled={isBusy}
              onChange={(e) =>
                onPatchItem(item.id, {
                  isPublicRoadmap: e.target.checked,
                })
              }
              className={`w-4 h-4 sm:w-3.5 sm:h-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 ${FOCUS_RING}`}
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
          value={noteDraft}
          onChange={(e) => onChangeNoteDraft(item.id, e.target.value)}
          placeholder="Write Admin note / public roadmap response…"
          maxLength={500}
          data-testid={`admin-inbox-note-input-${item.id}`}
          className={`flex-1 min-w-[200px] min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 ${FOCUS_RING}`}
        />
        <button
          type="button"
          disabled={isBusy}
          data-testid={`admin-inbox-save-note-${item.id}`}
          onClick={() =>
            onPatchItem(item.id, {
              adminReplyNote: noteDraft,
            })
          }
          className={`min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer ${FOCUS_RING}`}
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
              className={`inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-3 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded cursor-pointer ${FOCUS_RING}`}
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
});
