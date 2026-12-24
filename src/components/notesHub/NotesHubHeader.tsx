import { memo } from 'react';
import {
  ArrowLeft,
  Check,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import { hasThesisContent, type ThesisNotesMap } from '../../utils/researchThesis.ts';

interface NotesHubHeaderProps {
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  activePeerCount: number;
  visibleRowCount: number;
  csvExported: boolean;
  showAddPicker: boolean;
  addStockQuery: string;
  stockPickerMatches: CompanyPeerData[];
  notes: ThesisNotesMap;
  onBackHome: () => void;
  onBackToStudy: () => void;
  onToggleAddPicker: () => void;
  onCloseAddPicker: () => void;
  onAddStockQueryChange: (value: string) => void;
  onPickStock: (ticker: string) => void;
  onExportCsv: () => void;
  onOpenFilteredStudy: () => void;
}

export const NotesHubHeader = memo(function NotesHubHeader({
  syncStatus,
  activePeerCount,
  visibleRowCount,
  csvExported,
  showAddPicker,
  addStockQuery,
  stockPickerMatches,
  notes,
  onBackHome,
  onBackToStudy,
  onToggleAddPicker,
  onCloseAddPicker,
  onAddStockQueryChange,
  onPickStock,
  onExportCsv,
  onOpenFilteredStudy,
}: NotesHubHeaderProps) {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Home</span>
            </button>
            {activePeerCount > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  /
                </span>
                <button
                  type="button"
                  onClick={onBackToStudy}
                  className="inline-flex items-center min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Back to Active Study ({activePeerCount})
                </button>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Notes &amp; Buy-Zone Hub
            </h1>
            <span
              data-testid="notes-hub-sync-status"
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
                syncStatus === 'synced'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : syncStatus === 'syncing'
                    ? 'text-blue-700 dark:text-blue-400'
                    : syncStatus === 'error'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {syncStatus === 'syncing' ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : syncStatus === 'error' ? (
                <CloudOff className="w-3 h-3" aria-hidden="true" />
              ) : syncStatus === 'synced' ? (
                <Cloud className="w-3 h-3" aria-hidden="true" />
              ) : (
                <HardDrive className="w-3 h-3" aria-hidden="true" />
              )}
              <span>
                {syncStatus === 'syncing'
                  ? 'Syncing…'
                  : syncStatus === 'synced'
                    ? 'Cloud synced'
                    : syncStatus === 'error'
                      ? 'Sync error'
                      : 'Saved locally'}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track conviction, buy zones, exit targets, and research memos across every stock you annotate—regardless of peer list.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            data-testid="notes-hub-add-stock-btn"
            aria-expanded={showAddPicker}
            onClick={onToggleAddPicker}
            className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Stock Note</span>
          </button>
          <button
            type="button"
            data-testid="notes-hub-open-visible-btn"
            disabled={visibleRowCount === 0}
            onClick={onOpenFilteredStudy}
            title="Compare up to 16 currently filtered stocks side-by-side in Peer Study"
            className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <ExternalLink className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <span>Study Filtered ({Math.min(visibleRowCount, 16)})</span>
          </button>
          <button
            type="button"
            data-testid="notes-hub-export-csv-btn"
            disabled={visibleRowCount === 0}
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {csvExported ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Exported</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Export CSV</span>
              </>
            )}
          </button>
        </div>
      </div>

      {showAddPicker && (
        <div
          data-testid="notes-hub-stock-picker"
          className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-md p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Start or edit a note for any cached stock
            </span>
            <button
              type="button"
              onClick={onCloseAddPicker}
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              aria-label="Close stock picker"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={addStockQuery}
              onChange={(e) => onAddStockQueryChange(e.target.value)}
              data-testid="notes-hub-picker-input"
              aria-label="Search ticker or company name to add note"
              placeholder="Search ticker or company name (e.g., TCS, HDFCBANK, DIVISLAB)..."
              autoFocus
              className="w-full h-9 sm:h-8 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {stockPickerMatches.length === 0 ? (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                No matching cached stocks found.
              </span>
            ) : (
              stockPickerMatches.map((peer) => {
                const existing = notes[peer.ticker] && hasThesisContent(notes[peer.ticker]);
                return (
                  <button
                    key={peer.ticker}
                    type="button"
                    onClick={() => onPickStock(peer.ticker)}
                    className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-medium rounded border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      existing
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="font-mono font-semibold">{peer.ticker}</span>
                    <span className="text-slate-500 dark:text-slate-400 truncate max-w-[120px]">
                      {peer.companyName}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </>
  );
});
