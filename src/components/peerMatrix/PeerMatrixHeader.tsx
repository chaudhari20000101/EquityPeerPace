import { Check, ChevronDown, ChevronRight, Download, Flame, StickyNote } from 'lucide-react';
import type { PeerMatrixTab } from '../PeerComparisonMatrix.tsx';

export const PEER_MATRIX_TAB_DESCRIPTIONS: Record<PeerMatrixTab, string> = {
  metrics:
    'Click any company row or radar legend item to highlight it across charts, financial statements, and fundamental radar',
  radar_matrix:
    'Compare Valuation, Return on Capital, Margin Trends, and Guidance Reliability side-by-side across every active peer',
  scatter:
    'Compare valuation multiples against historical or guided growth across peer median quadrants',
  scenarios:
    'Stress-test Bear, Base, and Bull target prices from guidance or custom growth & multiple assumptions',
  relative:
    'Track historical P/E, EV/EBITDA, P/B, and MCap/Sales ratio between any two stocks with ±1σ bands',
  cash_wc:
    'Compare CFO/EBITDA, CFO/PAT, FCF conversion, and working capital cycle efficiency across peers',
  thesis:
    'Track conviction, buy/exit zones, catalysts, risks, and export one-page research memos',
  correlation:
    'Inspect pairwise weekly price performance correlations across the active peer basket with D3 cluster ordering',
};

interface PeerMatrixHeaderProps {
  peerCount: number;
  activeTab: PeerMatrixTab;
  activeNoteCount: number;
  canShowHeatmap: boolean;
  isHeatmapActive: boolean;
  recentlyExported: boolean;
  isCollapsed: boolean;
  onToggleCollapse?: () => void;
  onOpenThesisTab: () => void;
  onToggleHeatmap: () => void;
  onExportCsv: () => void;
}

export function PeerMatrixHeader({
  peerCount,
  activeTab,
  activeNoteCount,
  canShowHeatmap,
  isHeatmapActive,
  recentlyExported,
  isCollapsed,
  onToggleCollapse,
  onOpenThesisTab,
  onToggleHeatmap,
  onExportCsv,
}: PeerMatrixHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div className="flex items-start gap-2 min-w-0">
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            data-testid="collapse-section-comparison-btn"
            aria-expanded={!isCollapsed}
            title={isCollapsed ? 'Expand Peer Matrix section' : 'Collapse Peer Matrix section'}
            className="mt-0.5 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            {isCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Side-by-Side Peer Matrix
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isCollapsed
              ? `Collapsed · ${peerCount} ${peerCount === 1 ? 'company' : 'companies'} compared`
              : PEER_MATRIX_TAB_DESCRIPTIONS[activeTab]}
          </p>
        </div>
      </div>

      {!isCollapsed && (
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {activeTab !== 'thesis' && (
            <button
              type="button"
              onClick={onOpenThesisTab}
              data-testid="peer-matrix-quick-notes-btn"
              title="Open stock notes, conviction tracker, and research memos"
              className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <StickyNote
                className={`w-3.5 h-3.5 ${
                  activeNoteCount > 0
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>Notes{activeNoteCount > 0 ? ` (${activeNoteCount})` : ''}</span>
            </button>
          )}
          {activeTab === 'metrics' && (
            <button
              type="button"
              onClick={onToggleHeatmap}
              disabled={!canShowHeatmap}
              aria-pressed={isHeatmapActive}
              data-testid="toggle-peer-matrix-heatmap-btn"
              title={
                canShowHeatmap
                  ? 'Color-code metric cells by percentile rank across the selected basket'
                  : 'Select at least 2 peers to enable percentile heatmap'
              }
              className={`inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                isHeatmapActive
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700 hover:bg-blue-100/80 dark:hover:bg-blue-950/80'
                  : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              <Flame
                className={`w-3.5 h-3.5 ${
                  isHeatmapActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>Heatmap</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExportCsv}
            disabled={peerCount === 0}
            data-testid="export-peer-matrix-csv-btn"
            title="Download full financial metrics grid for all active peers as CSV"
            className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            {recentlyExported ? (
              <>
                <Check
                  className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>Exported CSV ({peerCount})</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>Export CSV ({peerCount})</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
