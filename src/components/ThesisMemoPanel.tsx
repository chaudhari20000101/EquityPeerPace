import { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Download,
  FileText,
  HardDrive,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  formatCurrencyInr,
  formatPercent,
  getPeerColor,
} from '../utils/formatters.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import { computePeerScenarioRow } from '../utils/valuationScenarios.ts';
import {
  computePriceDistancePct,
  CONVICTION_OPTIONS,
  createEmptyThesisNote,
  generateThesisBasketCsv,
  getConvictionTone,
  hasThesisContent,
  STANCE_OPTIONS,
  type ConvictionLevel,
  type ResearchStance,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../utils/researchThesis.ts';
import { useTheme } from '../context/ThemeContext.tsx';

export { getConvictionTone };

type TrackerFilter = 'all' | 'notes' | 'buy_zone' | 'high';

interface ThesisMemoPanelProps {
  peers: CompanyPeerData[];
  notes: ThesisNotesMap;
  onUpdateNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearNote: (ticker: string) => void;
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
  syncStatus?: 'local' | 'syncing' | 'synced' | 'error';
}

function getStanceTone(stance: ResearchStance): string {
  if (stance === 'Bullish') return 'text-emerald-700 dark:text-emerald-400';
  if (stance === 'Bearish') return 'text-red-700 dark:text-red-400';
  return 'text-slate-600 dark:text-slate-400';
}

function formatNotePreview(note: StockThesisNote): string | null {
  const raw = note.thesis.trim() || note.catalysts.trim() || note.risks.trim();
  if (!raw) return null;
  const oneLine = raw.replace(/\s+/g, ' ');
  return oneLine.length > 52 ? `${oneLine.slice(0, 52)}…` : oneLine;
}

export function ThesisMemoPanel({
  peers,
  notes,
  onUpdateNote,
  onClearNote,
  guidanceByTicker,
  credibilityByTicker,
  focalTicker,
  onFocusPeer,
  syncStatus = 'local',
}: ThesisMemoPanelProps) {
  const { isDark } = useTheme();
  const [csvExported, setCsvExported] = useState(false);
  const [exportingPdfTicker, setExportingPdfTicker] = useState<string | null>(null);
  const [trackerFilter, setTrackerFilter] = useState<TrackerFilter>('all');
  const [trackerSearch, setTrackerSearch] = useState('');
  const [confirmClearTicker, setConfirmClearTicker] = useState<string | null>(null);

  const selectedPeer =
    peers.find((p) => p.ticker === focalTicker) ?? peers[0] ?? null;

  const selectedNote = selectedPeer
    ? notes[selectedPeer.ticker] ?? createEmptyThesisNote(selectedPeer.ticker)
    : null;

  const selectedScenario = useMemo(() => {
    if (!selectedPeer) return null;
    return computePeerScenarioRow({
      peer: selectedPeer,
      peerIndex: Math.max(
        0,
        peers.findIndex((p) => p.ticker === selectedPeer.ticker),
      ),
      guidance: guidanceByTicker[selectedPeer.ticker] ?? null,
      mode: 'pe',
    });
  }, [selectedPeer, peers, guidanceByTicker]);

  const filterCounts = useMemo(() => {
    let withNotes = 0;
    let inBuyZone = 0;
    let highConviction = 0;
    for (const peer of peers) {
      const note = notes[peer.ticker];
      if (!note) continue;
      if (hasThesisContent(note)) withNotes++;
      if (note.conviction === 'High') highConviction++;
      const cmp = peer.latestPrice ?? peer.screener.topRatios.currentPrice;
      if (cmp !== null && note.targetBuyPrice !== null && cmp <= note.targetBuyPrice) {
        inBuyZone++;
      }
    }
    return { withNotes, inBuyZone, highConviction };
  }, [peers, notes]);

  const filteredPeers = useMemo(() => {
    const q = trackerSearch.trim().toLowerCase();
    return peers
      .map((peer, idx) => ({ peer, idx }))
      .filter(({ peer }) => {
        const note = notes[peer.ticker] ?? createEmptyThesisNote(peer.ticker);
        const cmp = peer.latestPrice ?? peer.screener.topRatios.currentPrice;
        if (trackerFilter === 'notes' && !hasThesisContent(note)) return false;
        if (trackerFilter === 'high' && note.conviction !== 'High') return false;
        if (
          trackerFilter === 'buy_zone' &&
          !(cmp !== null && note.targetBuyPrice !== null && cmp <= note.targetBuyPrice)
        ) {
          return false;
        }
        if (q) {
          const hay = [
            peer.ticker,
            peer.companyName,
            note.thesis,
            note.catalysts,
            note.risks,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [peers, notes, trackerFilter, trackerSearch]);

  const handleExportBasketCsv = () => {
    if (peers.length === 0) return;
    const csv = generateThesisBasketCsv(peers, notes, credibilityByTicker);
    const slug = peers
      .slice(0, 4)
      .map((p) => p.ticker.toLowerCase())
      .join('-');
    triggerCsvDownload(csv, `equitypeerpace-thesis-${slug || 'basket'}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  };

  const handleDownloadMemoPdf = async (peer: CompanyPeerData) => {
    if (exportingPdfTicker) return;
    setExportingPdfTicker(peer.ticker);
    try {
      const { exportStockResearchMemoPdf } = await import('../utils/researchThesisPdf.ts');
      const note = notes[peer.ticker] ?? createEmptyThesisNote(peer.ticker);
      exportStockResearchMemoPdf({
        peer,
        note,
        guidance: guidanceByTicker[peer.ticker] ?? null,
        credibility: credibilityByTicker[peer.ticker] ?? null,
      });
    } finally {
      setExportingPdfTicker(null);
    }
  };

  if (!selectedPeer || !selectedNote) return null;

  const selectedCmp =
    selectedPeer.latestPrice ?? selectedPeer.screener.topRatios.currentPrice;
  const selectedBuyDist = computePriceDistancePct(
    selectedNote.targetBuyPrice,
    selectedCmp,
  );
  const selectedExitDist = computePriceDistancePct(
    selectedNote.targetExitPrice,
    selectedCmp,
  );
  const selectedCred = credibilityByTicker[selectedPeer.ticker] ?? null;

  const renderSyncBadge = () => (
    <span
      data-testid="thesis-sync-status"
      className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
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
  );

  const filterOptions: Array<{ key: TrackerFilter; label: string; count: number }> = [
    { key: 'all', label: 'All', count: peers.length },
    { key: 'notes', label: 'With notes', count: filterCounts.withNotes },
    { key: 'buy_zone', label: 'Buy zone', count: filterCounts.inBuyZone },
    { key: 'high', label: 'High conv.', count: filterCounts.highConviction },
  ];

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
      data-testid="thesis-memo-panel"
    >
      {/* Left: Basket Conviction Tracker Table */}
      <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Basket Conviction Tracker
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                <span>Click any stock to edit notes &amp; price zones</span>
                <span aria-hidden="true">·</span>
                {renderSyncBadge()}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportBasketCsv}
              data-testid="export-thesis-csv-btn"
              className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap shrink-0"
            >
              {csvExported ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>CSV</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>CSV</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={trackerSearch}
                onChange={(e) => setTrackerSearch(e.target.value)}
                data-testid="thesis-tracker-search"
                placeholder="Filter ticker or note text..."
                className="w-full h-7 pl-8 pr-7 text-[11px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {trackerSearch && (
                <button
                  type="button"
                  onClick={() => setTrackerSearch('')}
                  aria-label="Clear note filter"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
              {filterOptions.map((opt) => {
                const active = trackerFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setTrackerFilter(opt.key)}
                    aria-pressed={active}
                    data-testid={`thesis-filter-${opt.key}`}
                    className={`h-7 px-2 text-[10px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                    <span className="ml-1 font-mono opacity-75">{opt.count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto screener-scroll">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <th scope="col" className="py-2.5 pl-4 pr-2 text-left font-semibold whitespace-nowrap">
                  Stock
                </th>
                <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                  Conviction
                </th>
                <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                  Stance
                </th>
                <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                  CMP / Buy Zone
                </th>
                <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                  Exit Target
                </th>
                <th scope="col" className="py-2.5 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                  Memo
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPeers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    No stocks match the current filter.{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setTrackerFilter('all');
                        setTrackerSearch('');
                      }}
                      className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                    >
                      Show all
                    </button>
                  </td>
                </tr>
              ) : (
                filteredPeers.map(({ peer, idx }) => {
                  const note = notes[peer.ticker] ?? createEmptyThesisNote(peer.ticker);
                  const cmp = peer.latestPrice ?? peer.screener.topRatios.currentPrice;
                  const buyDist = computePriceDistancePct(note.targetBuyPrice, cmp);
                  const exitDist = computePriceDistancePct(note.targetExitPrice, cmp);
                  const isSelected = peer.ticker === selectedPeer.ticker;
                  const inBuyZone =
                    cmp !== null &&
                    note.targetBuyPrice !== null &&
                    cmp <= note.targetBuyPrice;
                  const preview = formatNotePreview(note);

                  return (
                    <tr
                      key={peer.ticker}
                      onClick={() => {
                        setConfirmClearTicker(null);
                        onFocusPeer(peer.ticker);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/55 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td
                        className={`py-2.5 pl-4 pr-2 ${
                          isSelected
                            ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5'
                            : ''
                        }`}
                      >
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: getPeerColor(idx, isDark) }}
                          />
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {peer.ticker}
                          </span>
                        </div>
                        {preview ? (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[165px]">
                            {preview}
                          </div>
                        ) : note.updatedAt ? (
                          <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                            {note.updatedAt.slice(0, 10)}
                          </div>
                        ) : null}
                      </td>

                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {note.conviction !== 'None' ? (
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded border ${getConvictionTone(
                              note.conviction,
                            )}`}
                          >
                            {note.conviction}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
                        )}
                      </td>

                      <td
                        className={`py-2.5 px-2 whitespace-nowrap text-[11px] font-semibold ${getStanceTone(
                          note.stance,
                        )}`}
                      >
                        {hasThesisContent(note) ? note.stance : '—'}
                      </td>

                      <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-slate-900 dark:text-slate-100 font-semibold">
                          {formatCurrencyInr(cmp, 0)}
                        </div>
                        <div
                          className={`text-[10px] ${
                            inBuyZone
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {note.targetBuyPrice !== null
                            ? `Buy ₹${note.targetBuyPrice.toLocaleString('en-IN')}${
                                buyDist !== null ? ` (${formatPercent(buyDist, 1, true)})` : ''
                              }`
                            : 'No buy zone'}
                        </div>
                      </td>

                      <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                        {note.targetExitPrice !== null ? (
                          <>
                            <div className="text-slate-900 dark:text-slate-100 font-semibold">
                              ₹{note.targetExitPrice.toLocaleString('en-IN')}
                            </div>
                            {exitDist !== null && (
                              <div
                                className={`text-[10px] font-semibold ${
                                  exitDist >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-700 dark:text-red-400'
                                }`}
                              >
                                {formatPercent(exitDist, 1, true)}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        )}
                      </td>

                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDownloadMemoPdf(peer);
                          }}
                          disabled={exportingPdfTicker === peer.ticker}
                          title={`Export ${peer.ticker} Research Memo PDF`}
                          className="inline-flex items-center gap-1 h-6 px-2 text-[10px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 rounded cursor-pointer"
                        >
                          {exportingPdfTicker === peer.ticker ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FileText className="w-3 h-3" />
                          )}
                          <span>PDF</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: Structured Research Memo Editor */}
      <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-slate-100">
              {selectedPeer.ticker} · Research Memo
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {selectedPeer.companyName} · CMP {formatCurrencyInr(selectedCmp, 1)}
              {selectedCred?.hitRatePct != null
                ? ` · Guidance Hit Rate ${selectedCred.hitRatePct}%`
                : ''}
              {selectedNote.updatedAt
                ? ` · Updated ${selectedNote.updatedAt.slice(0, 10)}`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {hasThesisContent(selectedNote) &&
              (confirmClearTicker === selectedPeer.ticker ? (
                <div className="inline-flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded px-1.5 h-7">
                  <span className="text-[10px] font-semibold text-red-700 dark:text-red-300">
                    Clear?
                  </span>
                  <button
                    type="button"
                    data-testid="confirm-clear-thesis-btn"
                    onClick={() => {
                      onClearNote(selectedPeer.ticker);
                      setConfirmClearTicker(null);
                    }}
                    className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearTicker(null)}
                    className="px-1 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="clear-thesis-btn"
                  onClick={() => setConfirmClearTicker(selectedPeer.ticker)}
                  title={`Clear thesis note for ${selectedPeer.ticker}`}
                  className="inline-flex items-center gap-1 h-7 px-2 text-xs font-medium text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              ))}
            <button
              type="button"
              data-testid="export-memo-pdf-btn"
              disabled={exportingPdfTicker === selectedPeer.ticker}
              onClick={() => void handleDownloadMemoPdf(selectedPeer)}
              className="inline-flex items-center gap-1.5 h-7 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-70 rounded cursor-pointer whitespace-nowrap"
            >
              {exportingPdfTicker === selectedPeer.ticker ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>Export Memo PDF</span>
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Quick Context Strip from Scenarios — click Bear / Bull to populate targets */}
          {selectedScenario && (
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
              <span className="font-sans font-semibold text-slate-600 dark:text-slate-300">
                P/E Scenarios ({selectedScenario.horizonLabel}):
              </span>
              <button
                type="button"
                title="Use Bear price as Buy Zone target"
                onClick={() =>
                  onUpdateNote(selectedPeer.ticker, {
                    targetBuyPrice: Math.round(selectedScenario.bear.impliedPrice),
                  })
                }
                className="text-red-700 dark:text-red-400 hover:underline cursor-pointer"
              >
                Bear ₹{selectedScenario.bear.impliedPrice}
              </button>
              <button
                type="button"
                title="Use Base price as Exit Target"
                onClick={() =>
                  onUpdateNote(selectedPeer.ticker, {
                    targetExitPrice: Math.round(selectedScenario.base.impliedPrice),
                  })
                }
                className="font-bold text-slate-900 dark:text-slate-100 hover:underline cursor-pointer"
              >
                Base ₹{selectedScenario.base.impliedPrice}
              </button>
              <button
                type="button"
                title="Use Bull price as Exit Target"
                onClick={() =>
                  onUpdateNote(selectedPeer.ticker, {
                    targetExitPrice: Math.round(selectedScenario.bull.impliedPrice),
                  })
                }
                className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Bull ₹{selectedScenario.bull.impliedPrice}
              </button>
            </div>
          )}

          {/* Conviction / Stance / Price Zones */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label
                htmlFor="thesis-conviction-select"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
              >
                Conviction
              </label>
              <select
                id="thesis-conviction-select"
                data-testid="thesis-conviction-select"
                value={selectedNote.conviction}
                onChange={(e) =>
                  onUpdateNote(selectedPeer.ticker, {
                    conviction: e.target.value as ConvictionLevel,
                  })
                }
                className="w-full h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CONVICTION_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="thesis-stance-select"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
              >
                Stance
              </label>
              <select
                id="thesis-stance-select"
                data-testid="thesis-stance-select"
                value={selectedNote.stance}
                onChange={(e) =>
                  onUpdateNote(selectedPeer.ticker, {
                    stance: e.target.value as ResearchStance,
                  })
                }
                className="w-full h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {STANCE_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="thesis-buy-input"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
              >
                Buy Zone (₹)
              </label>
              <input
                id="thesis-buy-input"
                type="number"
                min="0"
                step="1"
                value={selectedNote.targetBuyPrice ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  onUpdateNote(selectedPeer.ticker, {
                    targetBuyPrice: val === '' ? null : Number(val),
                  });
                }}
                placeholder="Target"
                className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {selectedBuyDist !== null && (
                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatPercent(selectedBuyDist, 1, true)} vs CMP
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="thesis-exit-input"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
              >
                Exit Target (₹)
              </label>
              <input
                id="thesis-exit-input"
                type="number"
                min="0"
                step="1"
                value={selectedNote.targetExitPrice ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  onUpdateNote(selectedPeer.ticker, {
                    targetExitPrice: val === '' ? null : Number(val),
                  });
                }}
                placeholder="Target"
                className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {selectedExitDist !== null && (
                <div
                  className={`text-[10px] font-mono mt-0.5 ${
                    selectedExitDist >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {formatPercent(selectedExitDist, 1, true)} vs CMP
                </div>
              )}
            </div>
          </div>

          {/* Core Thesis */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="thesis-core-textarea"
                className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Core Investment Thesis
              </label>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                Auto-saves as you type
              </span>
            </div>
            <textarea
              id="thesis-core-textarea"
              data-testid="thesis-core-textarea"
              rows={4}
              value={selectedNote.thesis}
              onChange={(e) =>
                onUpdateNote(selectedPeer.ticker, { thesis: e.target.value })
              }
              placeholder="Why own this business vs peers? Moat, reinvestment runway, valuation asymmetry..."
              className="w-full p-2.5 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="thesis-catalysts-textarea"
                className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1"
              >
                Key Catalysts
              </label>
              <textarea
                id="thesis-catalysts-textarea"
                rows={3}
                value={selectedNote.catalysts}
                onChange={(e) =>
                  onUpdateNote(selectedPeer.ticker, { catalysts: e.target.value })
                }
                placeholder="New plant commissioning, margin expansion, regulatory tailwinds..."
                className="w-full p-2.5 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label
                htmlFor="thesis-risks-textarea"
                className="block text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400 mb-1"
              >
                Key Risks &amp; Monitorables
              </label>
              <textarea
                id="thesis-risks-textarea"
                rows={3}
                value={selectedNote.risks}
                onChange={(e) =>
                  onUpdateNote(selectedPeer.ticker, { risks: e.target.value })
                }
                placeholder="Working capital stretch, customer concentration, guidance misses..."
                className="w-full p-2.5 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
