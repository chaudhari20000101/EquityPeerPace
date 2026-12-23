import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Download, Flame, StickyNote } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { computePeerForwardValuation } from '../utils/guidance.ts';
import {
  generatePeerMatrixCsv,
  getPeerMatrixCsvFilename,
  triggerCsvDownload,
} from '../utils/peerMatrixCsvExport.ts';
import { computePeerMatrixHeatmap } from '../utils/peerMatrixHeatmap.ts';
import {
  hasThesisContent,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../utils/researchThesis.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { PeerMatrixTabs } from './peerMatrix/PeerMatrixTabs.tsx';
import { ValuationPercentileStrip } from './peerMatrix/ValuationPercentileStrip.tsx';
import { PeerMatrixTabPanels } from './peerMatrix/PeerMatrixTabPanels.tsx';

export type PeerMatrixTab =
  | 'metrics'
  | 'scatter'
  | 'scenarios'
  | 'relative'
  | 'cash_wc'
  | 'thesis'
  | 'correlation';

interface PeerComparisonMatrixProps {
  peers: CompanyPeerData[];
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  guidanceByTicker?: Record<string, ManagementGuidance>;
  focalTicker: string | null;
  reportingLagDays?: number;
  onFocusPeer: (ticker: string) => void;
  thesisNotes: ThesisNotesMap;
  notesSyncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onUpdateThesisNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearThesisNote: (ticker: string) => void;
  requestedTab?: { tab: PeerMatrixTab; nonce: number } | null;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const TAB_DESCRIPTIONS: Record<PeerMatrixTab, string> = {
  metrics:
    'Click any company row or radar legend item to highlight it across charts, financial statements, and fundamental radar',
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

export function PeerComparisonMatrix({
  peers,
  credibilityByTicker,
  guidanceByTicker = {},
  focalTicker,
  reportingLagDays = 45,
  onFocusPeer,
  thesisNotes,
  notesSyncStatus,
  onUpdateThesisNote,
  onClearThesisNote,
  requestedTab = null,
  isCollapsed = false,
  onToggleCollapse,
}: PeerComparisonMatrixProps) {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<PeerMatrixTab>('metrics');
  const [recentlyExported, setRecentlyExported] = useState(false);
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!requestedTab) return;
    setActiveTab(requestedTab.tab);
  }, [requestedTab]);

  const canShowHeatmap = peers.length >= 2;
  const isHeatmapActive = heatmapEnabled && canShowHeatmap;

  const forwardValuationByTicker = useMemo(() => {
    const map: Record<string, ReturnType<typeof computePeerForwardValuation>> = {};
    for (const peer of peers) {
      map[peer.ticker] = computePeerForwardValuation(
        peer,
        guidanceByTicker[peer.ticker] ?? null,
      );
    }
    return map;
  }, [peers, guidanceByTicker]);

  const basketScoresByTicker = useMemo(
    () =>
      canShowHeatmap
        ? computePeerMatrixHeatmap(peers, credibilityByTicker, guidanceByTicker)
        : null,
    [canShowHeatmap, peers, credibilityByTicker, guidanceByTicker],
  );
  const heatmapByTicker = isHeatmapActive ? basketScoresByTicker : null;

  const activeNoteCount = useMemo(
    () =>
      peers.reduce((count, peer) => {
        const note = thesisNotes[peer.ticker];
        return note && hasThesisContent(note) ? count + 1 : count;
      }, 0),
    [peers, thesisNotes],
  );

  const handleOpenNotesForTicker = useCallback(
    (ticker: string) => {
      onFocusPeer(ticker);
      setActiveTab('thesis');
    },
    [onFocusPeer],
  );

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleExportCsv = () => {
    if (peers.length === 0) return;
    const csvText = generatePeerMatrixCsv(peers, credibilityByTicker, { guidanceByTicker });
    const filename = getPeerMatrixCsvFilename(peers.map((p) => p.ticker));
    triggerCsvDownload(csvText, filename);

    setRecentlyExported(true);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setRecentlyExported(false);
      resetTimerRef.current = null;
    }, 2200);
  };

  return (
    <section
      id="comparison"
      aria-label="Side-by-side peer comparison matrix"
      className="space-y-3 scroll-mt-28"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              data-testid="collapse-section-comparison-btn"
              aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Expand Peer Matrix section' : 'Collapse Peer Matrix section'}
              className="mt-0.5 p-1.5 sm:p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
                ? `Collapsed · ${peers.length} ${peers.length === 1 ? 'company' : 'companies'} compared`
                : TAB_DESCRIPTIONS[activeTab]}
            </p>
          </div>
        </div>

        {!isCollapsed && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            {activeTab !== 'thesis' && (
              <button
                type="button"
                onClick={() => setActiveTab('thesis')}
                data-testid="peer-matrix-quick-notes-btn"
                title="Open stock notes, conviction tracker, and research memos"
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
                onClick={() => setHeatmapEnabled((prev) => !prev)}
                disabled={!canShowHeatmap}
                aria-pressed={isHeatmapActive}
                data-testid="toggle-peer-matrix-heatmap-btn"
                title={
                  canShowHeatmap
                    ? 'Color-code metric cells by percentile rank across the selected basket'
                    : 'Select at least 2 peers to enable percentile heatmap'
                }
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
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
              onClick={handleExportCsv}
              disabled={peers.length === 0}
              data-testid="export-peer-matrix-csv-btn"
              title="Download full financial metrics grid for all active peers as CSV"
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              {recentlyExported ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Exported CSV ({peers.length})</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span>Export CSV ({peers.length})</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {!isCollapsed && (
        <>
          <ValuationPercentileStrip
            peers={peers}
            focalTicker={focalTicker}
            allScoresByTicker={basketScoresByTicker}
            forwardValuationByTicker={forwardValuationByTicker}
            onSelectTab={setActiveTab}
          />

          <PeerMatrixTabs
            activeTab={activeTab}
            activeNoteCount={activeNoteCount}
            onSelectTab={setActiveTab}
          />

          <PeerMatrixTabPanels
            activeTab={activeTab}
            peers={peers}
            credibilityByTicker={credibilityByTicker}
            guidanceByTicker={guidanceByTicker}
            forwardValuationByTicker={forwardValuationByTicker}
            heatmapByTicker={heatmapByTicker}
            isHeatmapActive={isHeatmapActive}
            focalTicker={focalTicker}
            reportingLagDays={reportingLagDays}
            isDark={isDark}
            thesisNotes={thesisNotes}
            notesSyncStatus={notesSyncStatus}
            onFocusPeer={onFocusPeer}
            onOpenNotesForTicker={handleOpenNotesForTicker}
            onUpdateThesisNote={onUpdateThesisNote}
            onClearThesisNote={onClearThesisNote}
          />
        </>
      )}
    </section>
  );
}
