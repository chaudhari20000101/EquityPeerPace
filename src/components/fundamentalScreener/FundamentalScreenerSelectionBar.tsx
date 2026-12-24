import type { FormEvent } from 'react';
import { BookmarkPlus, Check, ExternalLink, X } from 'lucide-react';

interface FundamentalScreenerSelectionBarProps {
  selectedList: string[];
  showSaveForm: boolean;
  basketName: string;
  canSavePeerList: boolean;
  savedNotice: { name: string; tickers: string[] } | null;
  onBasketNameChange: (value: string) => void;
  onOpenSelected: (tickers: string[]) => void;
  onToggleSaveForm: () => void;
  onCancelSaveForm: () => void;
  onConfirmSave: (e: FormEvent) => void;
  onClearSelection: () => void;
  onDismissSavedNotice: () => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900';

export function FundamentalScreenerSelectionBar({
  selectedList,
  showSaveForm,
  basketName,
  canSavePeerList,
  savedNotice,
  onBasketNameChange,
  onOpenSelected,
  onToggleSaveForm,
  onCancelSaveForm,
  onConfirmSave,
  onClearSelection,
  onDismissSavedNotice,
}: FundamentalScreenerSelectionBarProps) {
  return (
    <>
      {selectedList.length > 0 && (
        <div
          data-testid="fund-screener-selection-bar"
          className="bg-blue-50/90 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-md px-3.5 py-2.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-blue-950 dark:text-blue-100 font-mono tabular-nums">
              {selectedList.length} selected
              <span className="font-sans font-normal text-blue-800/80 dark:text-blue-300 ml-2 hidden sm:inline">
                {selectedList.slice(0, 5).join(', ')}
                {selectedList.length > 5 ? ` +${selectedList.length - 5} more` : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="fund-screener-open-selected-btn"
                onClick={() => onOpenSelected(selectedList)}
                className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer whitespace-nowrap ${FOCUS_RING}`}
              >
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                <span>Open Study ({selectedList.length})</span>
              </button>
              {canSavePeerList && (
                <button
                  type="button"
                  data-testid="fund-screener-save-basket-btn"
                  onClick={onToggleSaveForm}
                  className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded cursor-pointer whitespace-nowrap ${FOCUS_RING}`}
                >
                  <BookmarkPlus
                    className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <span>Save as Peer List</span>
                </button>
              )}
              <button
                type="button"
                data-testid="fund-screener-clear-selected-btn"
                onClick={onClearSelection}
                className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded cursor-pointer whitespace-nowrap ${FOCUS_RING}`}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          {showSaveForm && canSavePeerList && (
            <form
              onSubmit={onConfirmSave}
              className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-blue-200/80 dark:border-blue-800/80"
            >
              <input
                type="text"
                value={basketName}
                onChange={(e) => onBasketNameChange(e.target.value)}
                data-testid="fund-screener-basket-name"
                aria-label="Custom peer list name"
                placeholder="Peer list name..."
                maxLength={140}
                autoFocus
                className={`flex-1 min-w-0 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-blue-300 dark:border-blue-700 rounded ${FOCUS_RING}`}
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="submit"
                  disabled={!basketName.trim()}
                  data-testid="fund-screener-basket-confirm"
                  className={`inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded cursor-pointer whitespace-nowrap ${FOCUS_RING}`}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={onCancelSaveForm}
                  className={`min-h-[38px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded cursor-pointer ${FOCUS_RING}`}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="fund-screener-saved-banner"
          className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200"
        >
          <span>
            Saved peer list <strong>“{savedNotice.name}”</strong> ({savedNotice.tickers.length}{' '}
            {savedNotice.tickers.length === 1 ? 'stock' : 'stocks'}).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenSelected(savedNotice.tickers)}
              className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer ${FOCUS_RING}`}
            >
              Open Study
            </button>
            <button
              type="button"
              onClick={onDismissSavedNotice}
              aria-label="Dismiss saved notice"
              className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 hover:opacity-75 rounded cursor-pointer ${FOCUS_RING}`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
