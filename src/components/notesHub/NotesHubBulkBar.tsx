import { useState, type FormEvent } from 'react';
import { ExternalLink, Tag, Trash2, X } from 'lucide-react';
import {
  CONVICTION_OPTIONS,
  STANCE_OPTIONS,
  type ConvictionLevel,
  type ResearchStance,
} from '../../utils/researchThesis.ts';

interface NotesHubBulkBarProps {
  selectedCount: number;
  removableTags: string[];
  feedbackMessage: string | null;
  onBulkAddTag: (tag: string) => void;
  onBulkRemoveTag: (tag: string) => void;
  onBulkSetConviction: (conviction: ConvictionLevel) => void;
  onBulkSetStance: (stance: ResearchStance) => void;
  onOpenSelectedStudy: () => void;
  onBulkClearNotes: () => void;
  onClearSelection: () => void;
}

export function NotesHubBulkBar({
  selectedCount,
  removableTags,
  feedbackMessage,
  onBulkAddTag,
  onBulkRemoveTag,
  onBulkSetConviction,
  onBulkSetStance,
  onOpenSelectedStudy,
  onBulkClearNotes,
  onClearSelection,
}: NotesHubBulkBarProps) {
  const [tagDraft, setTagDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  if (selectedCount === 0 && !feedbackMessage) return null;

  if (selectedCount === 0 && feedbackMessage) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="notes-hub-bulk-feedback"
        className="px-3.5 py-2 text-xs font-medium rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
      >
        {feedbackMessage}
      </div>
    );
  }

  const handleTagSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = tagDraft.trim();
    if (!cleaned) return;
    onBulkAddTag(cleaned);
    setTagDraft('');
  };

  return (
    <div
      role="region"
      aria-label="Bulk actions for selected stock notes"
      data-testid="notes-hub-bulk-bar"
      className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-md px-3.5 py-2.5 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            data-testid="notes-hub-bulk-count"
            className="font-mono tabular-nums text-xs font-bold text-blue-800 dark:text-blue-200"
          >
            {selectedCount} selected
          </span>
          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              onClearSelection();
            }}
            className="inline-flex items-center gap-0.5 min-h-[36px] sm:min-h-0 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-3 h-3" aria-hidden="true" />
            <span>Deselect</span>
          </button>
          {feedbackMessage && (
            <span
              role="status"
              aria-live="polite"
              data-testid="notes-hub-bulk-feedback"
              className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
            >
              · {feedbackMessage}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSelectedStudy}
            data-testid="notes-hub-bulk-study-btn"
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-blue-700 dark:text-blue-200 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 hover:bg-blue-100/60 dark:hover:bg-blue-900/50 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
            <span>Study ({Math.min(selectedCount, 16)})</span>
          </button>

          {confirmClear ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onBulkClearNotes();
                  setConfirmClear(false);
                }}
                data-testid="notes-hub-bulk-clear-confirm"
                className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                Confirm clear ({selectedCount})
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              data-testid="notes-hub-bulk-clear-btn"
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/50 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>Clear ({selectedCount})</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-blue-200/70 dark:border-blue-800/70">
        <form onSubmit={handleTagSubmit} className="inline-flex items-center gap-1">
          <div className="relative">
            <Tag
              className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              maxLength={24}
              placeholder="Add tag to selected..."
              aria-label="Tag to add to selected notes"
              data-testid="notes-hub-bulk-tag-input"
              className="w-40 sm:w-44 min-h-[36px] sm:min-h-0 h-9 sm:h-7 pl-6 pr-2 text-[11px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={!tagDraft.trim()}
            data-testid="notes-hub-bulk-add-tag-btn"
            className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            Add Tag
          </button>
        </form>

        {removableTags.length > 0 && (
          <select
            value=""
            aria-label="Remove tag from selected notes"
            data-testid="notes-hub-bulk-remove-tag"
            onChange={(e) => {
              if (e.target.value) onBulkRemoveTag(e.target.value);
            }}
            className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 pl-2 pr-6 text-[11px] font-medium bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <option value="">Remove tag</option>
            {removableTags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        )}

        <select
          value=""
          aria-label="Set conviction for selected notes"
          data-testid="notes-hub-bulk-conviction"
          onChange={(e) => {
            if (e.target.value) onBulkSetConviction(e.target.value as ConvictionLevel);
          }}
          className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 pl-2 pr-6 text-[11px] font-medium bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="">Set conviction</option>
          {CONVICTION_OPTIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value=""
          aria-label="Set stance for selected notes"
          data-testid="notes-hub-bulk-stance"
          onChange={(e) => {
            if (e.target.value) onBulkSetStance(e.target.value as ResearchStance);
          }}
          className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 pl-2 pr-6 text-[11px] font-medium bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="">Set stance</option>
          {STANCE_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
