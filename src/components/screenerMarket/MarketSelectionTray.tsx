import { AlertCircle, BookmarkPlus, Play, X } from 'lucide-react';
import type { SelectedPeerChip } from './marketExplorerUtils.ts';

interface MarketSelectionTrayProps {
  selectedPeers: SelectedPeerChip[];
  listName: string;
  notes: string;
  trayError: string | null;
  onRemoveTicker: (ticker: string) => void;
  onClearSelection: () => void;
  onListNameChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  onSave: (openStudyAfterSave: boolean) => void;
}

export function MarketSelectionTray({
  selectedPeers,
  listName,
  notes,
  trayError,
  onRemoveTicker,
  onClearSelection,
  onListNameChange,
  onNotesChange,
  onSave,
}: MarketSelectionTrayProps) {
  return (
    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 space-y-2 shrink-0">
      <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-h-24 overflow-y-auto">
        <span
          className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
          data-testid="market-tray-count"
        >
          Selected Peers ({selectedPeers.length}):
        </span>
        {selectedPeers.length === 0 ? (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Click rows across one or more industries to build your peer list.
          </span>
        ) : (
          selectedPeers.map((chip) => (
            <span
              key={chip.ticker}
              className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 text-[11px] font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100"
            >
              <span>{chip.ticker}</span>
              <button
                type="button"
                onClick={() => onRemoveTicker(chip.ticker)}
                aria-label={`Remove ${chip.ticker} from selection`}
                className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))
        )}
        {selectedPeers.length > 0 && (
          <button
            type="button"
            onClick={onClearSelection}
            className="inline-flex items-center min-h-[36px] sm:min-h-0 text-[11px] font-medium text-slate-500 hover:text-red-700 dark:hover:text-red-400 px-2 sm:px-1.5 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            Clear
          </button>
        )}
      </div>

      {trayError && (
        <div className="text-xs text-red-700 dark:text-red-300 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{trayError}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={listName}
          onChange={(e) => onListNameChange(e.target.value)}
          placeholder="Peer list name (e.g. 2/3 Wheelers Core)"
          data-testid="market-list-name-input"
          className="h-9 sm:h-8 flex-1 min-w-[180px] px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <input
          type="text"
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="Optional study thesis / notes"
          className="h-9 sm:h-8 flex-1 min-w-[160px] px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={selectedPeers.length === 0}
            onClick={() => onSave(false)}
            data-testid="market-save-list-only-btn"
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save List Only</span>
          </button>
          <button
            type="button"
            disabled={selectedPeers.length === 0}
            onClick={() => onSave(true)}
            data-testid="market-save-and-open-btn"
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save &amp; Open Study</span>
          </button>
        </div>
      </div>
    </div>
  );
}
