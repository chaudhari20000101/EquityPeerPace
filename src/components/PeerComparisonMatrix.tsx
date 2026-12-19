import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Download, Flame, Loader2, StickyNote } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  GuidanceRevisionDirection,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
  getPeerColor,
} from '../utils/formatters.ts';
import { computePeerForwardValuation } from '../utils/guidance.ts';
import { getLatestTtmBaseline } from '../utils/valuation.ts';
import {
  generatePeerMatrixCsv,
  getPeerMatrixCsvFilename,
  triggerCsvDownload,
} from '../utils/peerMatrixCsvExport.ts';
import {
  computePeerMatrixHeatmap,
  formatHeatmapTooltip,
  formatOrdinalPercentile,
  getHeatmapCellStyle,
  HEATMAP_LEGEND_STEPS,
} from '../utils/peerMatrixHeatmap.ts';
import { PeerRadarChart } from './PeerRadarChart.tsx';
import {
  getConvictionTone,
  hasThesisContent,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../utils/researchThesis.ts';

const PriceCorrelationMatrix = lazy(() =>
  import('./PriceCorrelationMatrix.tsx').then((m) => ({ default: m.PriceCorrelationMatrix })),
);
const ValuationGrowthScatter = lazy(() =>
  import('./ValuationGrowthScatter.tsx').then((m) => ({ default: m.ValuationGrowthScatter })),
);
const ScenarioValuationTable = lazy(() =>
  import('./ScenarioValuationTable.tsx').then((m) => ({ default: m.ScenarioValuationTable })),
);
const RelativeValuationChart = lazy(() =>
  import('./RelativeValuationChart.tsx').then((m) => ({ default: m.RelativeValuationChart })),
);
const CashConversionPanel = lazy(() =>
  import('./CashConversionPanel.tsx').then((m) => ({ default: m.CashConversionPanel })),
);
const ThesisMemoPanel = lazy(() =>
  import('./ThesisMemoPanel.tsx').then((m) => ({ default: m.ThesisMemoPanel })),
);

function PeerMatrixTabFallback() {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-12 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>Loading view…</span>
    </div>
  );
}
import { useTheme } from '../context/ThemeContext.tsx';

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

function renderDirectionSymbol(dir: GuidanceRevisionDirection | null): {
  symbol: string;
  className: string;
} | null {
  if (dir === 'raised') return { symbol: '↑', className: 'text-emerald-700 dark:text-emerald-400' };
  if (dir === 'lowered') return { symbol: '↓', className: 'text-red-700 dark:text-red-400' };
  if (dir === 'reiterated') return { symbol: '→', className: 'text-slate-500 dark:text-slate-400' };
  if (dir === 'narrowed' || dir === 'widened')
    return { symbol: '↔', className: 'text-blue-700 dark:text-blue-400' };
  return null;
}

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

  const heatmapByTicker = useMemo(
    () =>
      isHeatmapActive
        ? computePeerMatrixHeatmap(peers, credibilityByTicker, guidanceByTicker)
        : null,
    [isHeatmapActive, peers, credibilityByTicker, guidanceByTicker]
  );

  const activeNoteCount = useMemo(
    () =>
      peers.reduce((count, peer) => {
        const note = thesisNotes[peer.ticker];
        return note && hasThesisContent(note) ? count + 1 : count;
      }, 0),
    [peers, thesisNotes],
  );

  const handleOpenNotesForTicker = (ticker: string) => {
    onFocusPeer(ticker);
    setActiveTab('thesis');
  };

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
              className="mt-0.5 p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0"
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
                : activeTab === 'metrics'
                  ? 'Click any company row or radar legend item to highlight it across charts, financial statements, and fundamental radar'
                  : activeTab === 'scatter'
                    ? 'Compare valuation multiples against historical or guided growth across peer median quadrants'
                    : activeTab === 'scenarios'
                      ? 'Stress-test Bear, Base, and Bull target prices from guidance or custom growth & multiple assumptions'
                      : activeTab === 'relative'
                        ? 'Track historical P/E, EV/EBITDA, P/B, and MCap/Sales ratio between any two stocks with ±1σ bands'
                        : activeTab === 'cash_wc'
                          ? 'Compare CFO/EBITDA, CFO/PAT, FCF conversion, and working capital cycle efficiency across peers'
                          : activeTab === 'thesis'
                            ? 'Track conviction, buy/exit zones, catalysts, risks, and export one-page research memos'
                            : 'Inspect pairwise weekly price performance correlations across the active peer basket with D3 cluster ordering'}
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

      {/* Section View Tabs: Metrics & Radar | Valuation vs Growth | Bull / Base / Bear | Correlation Matrix */}
      <div
        role="tablist"
        aria-label="Peer comparison matrix views"
        className="flex items-center gap-5 overflow-x-auto border-b border-slate-200 dark:border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'metrics'}
          aria-controls="peer-matrix-panel-metrics"
          id="peer-matrix-tab-metrics"
          data-testid="peer-matrix-tab-metrics"
          onClick={() => setActiveTab('metrics')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'metrics'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Metrics &amp; Radar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'scatter'}
          aria-controls="peer-matrix-panel-scatter"
          id="peer-matrix-tab-scatter"
          data-testid="peer-matrix-tab-scatter"
          onClick={() => setActiveTab('scatter')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'scatter'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Valuation vs Growth
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'scenarios'}
          aria-controls="peer-matrix-panel-scenarios"
          id="peer-matrix-tab-scenarios"
          data-testid="peer-matrix-tab-scenarios"
          onClick={() => setActiveTab('scenarios')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'scenarios'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Bull / Base / Bear
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'relative'}
          aria-controls="peer-matrix-panel-relative"
          id="peer-matrix-tab-relative"
          data-testid="peer-matrix-tab-relative"
          onClick={() => setActiveTab('relative')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'relative'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Relative Ratio
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'cash_wc'}
          aria-controls="peer-matrix-panel-cash-wc"
          id="peer-matrix-tab-cash-wc"
          data-testid="peer-matrix-tab-cash-wc"
          onClick={() => setActiveTab('cash_wc')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'cash_wc'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Cash &amp; WC
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'thesis'}
          aria-controls="peer-matrix-panel-thesis"
          id="peer-matrix-tab-thesis"
          data-testid="peer-matrix-tab-thesis"
          onClick={() => setActiveTab('thesis')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'thesis'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Thesis &amp; Memo
          {activeNoteCount > 0 && (
            <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-mono leading-none rounded bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              {activeNoteCount}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'correlation'}
          aria-controls="peer-matrix-panel-correlation"
          id="peer-matrix-tab-correlation"
          data-testid="peer-matrix-tab-correlation"
          onClick={() => setActiveTab('correlation')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'correlation'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Correlation Matrix
        </button>
      </div>

      {activeTab === 'metrics' ? (
      <div
        id="peer-matrix-panel-metrics"
        role="tabpanel"
        aria-labelledby="peer-matrix-tab-metrics"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        data-testid="peer-matrix-split"
      >
        <div
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden flex flex-col"
          data-heatmap-active={isHeatmapActive ? 'true' : 'false'}
        >
          <div className="overflow-x-auto screener-scroll flex-1">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th scope="col" className="py-3 pl-4 pr-2.5 text-left font-semibold whitespace-nowrap">
                    Company
                  </th>
                  <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                    Mkt Cap
                  </th>
                  <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                    CMP (₹)
                  </th>
                  <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                    P/E
                  </th>
                  <th
                    scope="col"
                    title="Trailing EV/EBITDA = (Market Cap + Borrowings) ÷ TTM EBITDA"
                    className="py-3 px-2 text-right font-semibold whitespace-nowrap"
                  >
                    EV/EBITDA
                  </th>
                  <th
                    scope="col"
                    title="Forward P/E derived from management-guided FY+1E earnings"
                    className="py-3 px-2 text-right font-semibold whitespace-nowrap"
                  >
                    Fwd P/E
                  </th>
                  <th
                    scope="col"
                    title="Forward EV/EBITDA derived from guided FY+1E EBITDA (non-bank peers)"
                    className="py-3 px-2 text-right font-semibold whitespace-nowrap"
                  >
                    Fwd EV/EBITDA
                  </th>
                  <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                    TTM Sales
                  </th>
                  <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                    TTM OPM
                  </th>
                  <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                    TTM PAT
                  </th>
                  <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                    ROCE / ROE
                  </th>
                  <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                    Guided Sales
                  </th>
                  <th scope="col" className="py-3 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                    Credibility
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {peers.map((peer, idx) => {
                  const baseline = getLatestTtmBaseline(peer);
                  const cred = credibilityByTicker[peer.ticker];
                  const fwd = forwardValuationByTicker[peer.ticker];
                  const r = peer.screener.topRatios;
                  const isFocal = focalTicker === peer.ticker;
                  const hm = heatmapByTicker?.[peer.ticker] ?? null;

                  const mktCapStyle = hm ? getHeatmapCellStyle(hm.marketCapCr) : null;
                  const peStyle = hm ? getHeatmapCellStyle(hm.stockPE) : null;
                  const trailingEvStyle = hm ? getHeatmapCellStyle(hm.trailingEvEbitda) : null;
                  const fwdPeStyle = hm ? getHeatmapCellStyle(hm.forwardPE) : null;
                  const fwdEvStyle = hm ? getHeatmapCellStyle(hm.forwardEvEbitda) : null;
                  const salesStyle = hm ? getHeatmapCellStyle(hm.ttmSales) : null;
                  const opmStyle = hm ? getHeatmapCellStyle(hm.ttmOpmPct) : null;
                  const patStyle = hm ? getHeatmapCellStyle(hm.ttmPat) : null;
                  const roceRoeStyle = hm ? getHeatmapCellStyle(hm.roceRoeCombined) : null;
                  const guidedSalesStyle = hm ? getHeatmapCellStyle(hm.guidedSalesMid) : null;
                  const credibilityStyle = hm ? getHeatmapCellStyle(hm.credibilityHitRate) : null;

                  let roceRoeTitle: string | undefined;
                  if (hm && hm.roceRoeCombined != null) {
                    const parts: string[] = [];
                    if (hm.rocePct != null) parts.push(`ROCE: ${formatOrdinalPercentile(hm.rocePct)} pct`);
                    if (hm.roePct != null) parts.push(`ROE: ${formatOrdinalPercentile(hm.roePct)} pct`);
                    roceRoeTitle = parts.join(' · ');
                  }

                  const fwdPeRangeText = fwd?.forwardPe
                    ? `${fwd.horizonLabel ?? 'Fwd'}: ${formatMultiple(fwd.forwardPe.low, 1)}–${formatMultiple(fwd.forwardPe.high, 1)}`
                    : undefined;
                  const fwdPeTooltip =
                    hm && hm.forwardPE != null
                      ? [formatHeatmapTooltip('Forward P/E', hm.forwardPE, 'lower'), fwdPeRangeText]
                          .filter(Boolean)
                          .join(' · ')
                      : fwdPeRangeText;

                  const fwdEvRangeText = fwd?.forwardEvEbitda
                    ? `${fwd.horizonLabel ?? 'Fwd'}: ${formatMultiple(fwd.forwardEvEbitda.low, 1)}–${formatMultiple(fwd.forwardEvEbitda.high, 1)}`
                    : undefined;
                  const fwdEvTooltip =
                    hm && hm.forwardEvEbitda != null
                      ? [
                          formatHeatmapTooltip('Forward EV/EBITDA', hm.forwardEvEbitda, 'lower'),
                          fwdEvRangeText,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : fwdEvRangeText;

                  const salesRange = cred?.latestSalesGrowthRange ?? null;
                  const salesArrow = renderDirectionSymbol(cred?.latestSalesDirection ?? null);
                  let guidedSalesText = '—';
                  if (salesRange) {
                    guidedSalesText =
                      Math.abs(salesRange.high - salesRange.low) > 0.05
                        ? `${formatPercent(salesRange.low, 1, true)} – ${formatPercent(salesRange.high, 1, true)}`
                        : formatPercent(salesRange.mid, 1, true);
                  }

                  const metCount = (cred?.beatCount ?? 0) + (cred?.inRangeCount ?? 0);
                  const styleColor =
                    cred?.managementStyle === 'Conservative'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : cred?.managementStyle === 'Accurate'
                        ? 'text-blue-700 dark:text-blue-400'
                        : cred?.managementStyle === 'Aggressive'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-400';

                  return (
                    <tr
                      key={peer.ticker}
                      className={`transition-colors ${
                        isFocal
                          ? 'bg-blue-50/50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td
                        className={`py-2.5 pl-4 pr-2.5 whitespace-nowrap ${
                          isFocal
                            ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5'
                            : ''
                        }`}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onFocusPeer(peer.ticker)}
                            className="inline-flex items-center gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:underline"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: getPeerColor(idx, isDark) }}
                              aria-hidden="true"
                            />
                            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {peer.ticker}
                            </span>
                            {thesisNotes[peer.ticker]?.conviction &&
                              thesisNotes[peer.ticker].conviction !== 'None' && (
                                <span
                                  title={`Conviction: ${thesisNotes[peer.ticker].conviction} (${thesisNotes[peer.ticker].stance})`}
                                  className={`px-1 py-0.5 text-[9px] font-semibold leading-none rounded border ${getConvictionTone(
                                    thesisNotes[peer.ticker].conviction,
                                  )}`}
                                >
                                  {thesisNotes[peer.ticker].conviction === 'Watchlist'
                                    ? 'W'
                                    : thesisNotes[peer.ticker].conviction[0]}
                                </span>
                              )}
                            <span className="text-slate-500 dark:text-slate-400 truncate max-w-[100px]">
                              {peer.companyName}
                            </span>
                          </button>
                          <button
                            type="button"
                            data-testid={`open-note-btn-${peer.ticker}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenNotesForTicker(peer.ticker);
                            }}
                            title={
                              thesisNotes[peer.ticker] && hasThesisContent(thesisNotes[peer.ticker])
                                ? `View or edit notes for ${peer.ticker}`
                                : `Add note for ${peer.ticker}`
                            }
                            aria-label={`Open notes for ${peer.ticker}`}
                            className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                              thesisNotes[peer.ticker] && hasThesisContent(thesisNotes[peer.ticker])
                                ? 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60'
                                : 'text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <StickyNote className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                      <td
                        data-heatmap-tier={mktCapStyle?.tier}
                        title={hm ? formatHeatmapTooltip('Market Cap', hm.marketCapCr) : undefined}
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          mktCapStyle
                            ? mktCapStyle.className
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatCrores(r.marketCapCr, 0)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrencyInr(peer.latestPrice ?? r.currentPrice, 1)}
                      </td>
                      <td
                        data-heatmap-tier={peStyle?.tier}
                        title={hm ? formatHeatmapTooltip('P/E', hm.stockPE, 'lower') : undefined}
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          peStyle ? peStyle.className : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatMultiple(r.stockPE, 1)}
                      </td>
                      <td
                        data-heatmap-tier={trailingEvStyle?.tier}
                        data-testid={`peer-matrix-ev-ebitda-${peer.ticker}`}
                        title={
                          hm && hm.trailingEvEbitda != null
                            ? formatHeatmapTooltip('EV/EBITDA', hm.trailingEvEbitda, 'lower')
                            : undefined
                        }
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          trailingEvStyle
                            ? trailingEvStyle.className
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatMultiple(fwd?.trailingEvEbitda ?? null, 1)}
                      </td>
                      <td
                        data-heatmap-tier={fwdPeStyle?.tier}
                        data-testid={`peer-matrix-fwd-pe-${peer.ticker}`}
                        title={fwdPeTooltip}
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          fwdPeStyle ? fwdPeStyle.className : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {fwd?.forwardPe ? (
                          <span>
                            {formatMultiple(fwd.forwardPe.mid, 1)}
                            {fwd.horizonLabel && (
                              <span
                                className={`ml-1 text-[10px] font-sans ${
                                  fwdPeStyle ? 'opacity-80' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {fwd.horizonLabel}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        )}
                      </td>
                      <td
                        data-heatmap-tier={fwdEvStyle?.tier}
                        data-testid={`peer-matrix-fwd-ev-ebitda-${peer.ticker}`}
                        title={fwdEvTooltip}
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          fwdEvStyle ? fwdEvStyle.className : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {fwd?.forwardEvEbitda ? (
                          <span>
                            {formatMultiple(fwd.forwardEvEbitda.mid, 1)}
                            {fwd.horizonLabel && (
                              <span
                                className={`ml-1 text-[10px] font-sans ${
                                  fwdEvStyle ? 'opacity-80' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {fwd.horizonLabel}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        )}
                      </td>
                      <td
                        data-heatmap-tier={salesStyle?.tier}
                        title={hm ? formatHeatmapTooltip('TTM Sales', hm.ttmSales) : undefined}
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          salesStyle ? salesStyle.className : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatCrores(baseline.sales, 0)}
                      </td>
                      <td
                        data-heatmap-tier={opmStyle?.tier}
                        title={hm ? formatHeatmapTooltip('TTM OPM', hm.ttmOpmPct) : undefined}
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          opmStyle ? opmStyle.className : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatPercent(baseline.opmPct, 1)}
                      </td>
                      <td
                        data-heatmap-tier={patStyle?.tier}
                        title={hm ? formatHeatmapTooltip('TTM PAT', hm.ttmPat) : undefined}
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          patStyle ? patStyle.className : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatCrores(baseline.netProfit, 0)}
                      </td>
                      <td
                        data-heatmap-tier={roceRoeStyle?.tier}
                        title={roceRoeTitle}
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          roceRoeStyle
                            ? roceRoeStyle.className
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {r.rocePct != null ? `${r.rocePct.toFixed(0)}%` : '—'} /{' '}
                        {r.roePct != null ? `${r.roePct.toFixed(0)}%` : '—'}
                      </td>
                      <td
                        data-heatmap-tier={guidedSalesStyle?.tier}
                        title={
                          hm ? formatHeatmapTooltip('Guided Sales', hm.guidedSalesMid) : undefined
                        }
                        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          guidedSalesStyle
                            ? guidedSalesStyle.className
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <span>{guidedSalesText}</span>
                        {salesArrow && salesRange && (
                          <span className={`ml-1 font-bold ${salesArrow.className}`}>
                            {salesArrow.symbol}
                          </span>
                        )}
                      </td>
                      <td
                        data-heatmap-tier={credibilityStyle?.tier}
                        title={
                          hm
                            ? formatHeatmapTooltip('Guidance Credibility', hm.credibilityHitRate)
                            : undefined
                        }
                        className={`py-2.5 pl-2 pr-4 text-right whitespace-nowrap transition-colors ${
                          credibilityStyle ? credibilityStyle.className : ''
                        }`}
                      >
                        {cred && cred.evaluatedCount > 0 ? (
                          <span
                            className={`font-medium ${
                              credibilityStyle ? '' : styleColor
                            }`}
                          >
                            <span className="font-mono tabular-nums">
                              {metCount}/{cred.evaluatedCount}
                            </span>
                            {' · '}
                            {cred.managementStyle}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 font-mono">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {isHeatmapActive && (
            <div
              data-testid="peer-matrix-heatmap-legend"
              className="px-4 py-2 bg-slate-50/90 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Percentile rank:
                </span>
                <div className="inline-flex items-center gap-1.5">
                  {HEATMAP_LEGEND_STEPS.map((step) => (
                    <span
                      key={step.tier}
                      title={`${step.shortLabel}: ${step.rangeLabel} percentile`}
                      className="inline-flex items-center gap-1"
                    >
                      <span
                        className={`w-3 h-3 rounded-xs border ${step.swatchClassName}`}
                        aria-hidden="true"
                      />
                      <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400">
                        {step.shortLabel}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                P/E &amp; EV/EBITDA multiples inverted (lower = greener) · CMP unshaded
              </span>
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <PeerRadarChart
            peers={peers}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
          />
        </div>
      </div>
      ) : activeTab === 'scatter' ? (
        <div
          id="peer-matrix-panel-scatter"
          role="tabpanel"
          aria-labelledby="peer-matrix-tab-scatter"
        >
          <Suspense fallback={<PeerMatrixTabFallback />}>
            <ValuationGrowthScatter
              peers={peers}
              guidanceByTicker={guidanceByTicker}
              credibilityByTicker={credibilityByTicker}
              focalTicker={focalTicker}
              onFocusPeer={onFocusPeer}
            />
          </Suspense>
        </div>
      ) : activeTab === 'scenarios' ? (
        <div
          id="peer-matrix-panel-scenarios"
          role="tabpanel"
          aria-labelledby="peer-matrix-tab-scenarios"
        >
          <Suspense fallback={<PeerMatrixTabFallback />}>
            <ScenarioValuationTable
              peers={peers}
              guidanceByTicker={guidanceByTicker}
              focalTicker={focalTicker}
              onFocusPeer={onFocusPeer}
            />
          </Suspense>
        </div>
      ) : activeTab === 'relative' ? (
        <div
          id="peer-matrix-panel-relative"
          role="tabpanel"
          aria-labelledby="peer-matrix-tab-relative"
        >
          <Suspense fallback={<PeerMatrixTabFallback />}>
            <RelativeValuationChart
              peers={peers}
              focalTicker={focalTicker}
              reportingLagDays={reportingLagDays}
            />
          </Suspense>
        </div>
      ) : activeTab === 'cash_wc' ? (
        <div
          id="peer-matrix-panel-cash-wc"
          role="tabpanel"
          aria-labelledby="peer-matrix-tab-cash-wc"
        >
          <Suspense fallback={<PeerMatrixTabFallback />}>
            <CashConversionPanel
              peers={peers}
              focalTicker={focalTicker}
              onFocusPeer={onFocusPeer}
            />
          </Suspense>
        </div>
      ) : activeTab === 'thesis' ? (
        <div
          id="peer-matrix-panel-thesis"
          role="tabpanel"
          aria-labelledby="peer-matrix-tab-thesis"
        >
          <Suspense fallback={<PeerMatrixTabFallback />}>
            <ThesisMemoPanel
              peers={peers}
              notes={thesisNotes}
              onUpdateNote={onUpdateThesisNote}
              onClearNote={onClearThesisNote}
              guidanceByTicker={guidanceByTicker}
              credibilityByTicker={credibilityByTicker}
              focalTicker={focalTicker}
              onFocusPeer={onFocusPeer}
              syncStatus={notesSyncStatus}
            />
          </Suspense>
        </div>
      ) : (
        <div
          id="peer-matrix-panel-correlation"
          role="tabpanel"
          aria-labelledby="peer-matrix-tab-correlation"
        >
          <Suspense fallback={<PeerMatrixTabFallback />}>
            <PriceCorrelationMatrix
              peers={peers}
              focalTicker={focalTicker}
              onFocusPeer={onFocusPeer}
            />
          </Suspense>
        </div>
      )}
        </>
      )}
    </section>
  );
}
