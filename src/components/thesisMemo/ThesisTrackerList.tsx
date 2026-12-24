import { memo } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import {
  formatCurrencyInr,
  formatPercent,
  getPeerColor,
} from '../../utils/formatters.ts';
import {
  computePriceDistancePct,
  createEmptyThesisNote,
  getConvictionTone,
  hasThesisContent,
  type ResearchStance,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../../utils/researchThesis.ts';
import { ThesisTrackerHeader } from './ThesisTrackerHeader.tsx';

export type ThesisTrackerFilter = 'all' | 'notes' | 'buy_zone' | 'high';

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

interface ThesisTrackerListProps {
  peersCount: number;
  filteredPeers: Array<{ peer: CompanyPeerData; idx: number }>;
  notes: ThesisNotesMap;
  selectedTicker: string;
  isDark: boolean;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  csvExported: boolean;
  exportingPdfTicker: string | null;
  trackerFilter: ThesisTrackerFilter;
  trackerSearch: string;
  filterCounts: { withNotes: number; inBuyZone: number; highConviction: number };
  onSearchChange: (value: string) => void;
  onFilterChange: (filter: ThesisTrackerFilter) => void;
  onResetFilters: () => void;
  onExportCsv: () => void;
  onSelectPeer: (ticker: string) => void;
  onDownloadMemoPdf: (peer: CompanyPeerData) => void;
}

export const ThesisTrackerList = memo(function ThesisTrackerList({
  peersCount,
  filteredPeers,
  notes,
  selectedTicker,
  isDark,
  syncStatus,
  csvExported,
  exportingPdfTicker,
  trackerFilter,
  trackerSearch,
  filterCounts,
  onSearchChange,
  onFilterChange,
  onResetFilters,
  onExportCsv,
  onSelectPeer,
  onDownloadMemoPdf,
}: ThesisTrackerListProps) {
  return (
    <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
      <ThesisTrackerHeader
        peersCount={peersCount}
        syncStatus={syncStatus}
        csvExported={csvExported}
        trackerFilter={trackerFilter}
        trackerSearch={trackerSearch}
        filterCounts={filterCounts}
        onSearchChange={onSearchChange}
        onFilterChange={onFilterChange}
        onExportCsv={onExportCsv}
      />

      <div className="overflow-x-auto screener-scroll">
        <table className="w-full text-xs border-collapse">
          <caption className="sr-only">
            Basket conviction tracker showing stance, buy zones, exit targets, and research memos
          </caption>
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
                    onClick={onResetFilters}
                    className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-0 text-blue-700 dark:text-blue-400 font-semibold hover:underline rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                const isSelected = peer.ticker === selectedTicker;
                const inBuyZone =
                  cmp !== null && note.targetBuyPrice !== null && cmp <= note.targetBuyPrice;
                const preview = formatNotePreview(note);

                return (
                  <tr
                    key={peer.ticker}
                    tabIndex={0}
                    aria-selected={isSelected}
                    onClick={() => onSelectPeer(peer.ticker)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPeer(peer.ticker);
                      }
                    }}
                    className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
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
                          aria-hidden="true"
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
                          onDownloadMemoPdf(peer);
                        }}
                        disabled={exportingPdfTicker === peer.ticker}
                        aria-label={`Export ${peer.ticker} Research Memo PDF`}
                        title={`Export ${peer.ticker} Research Memo PDF`}
                        className="inline-flex items-center gap-1 h-9 sm:h-6 px-2.5 sm:px-2 text-[10px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-60 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        {exportingPdfTicker === peer.ticker ? (
                          <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileText className="w-3 h-3" aria-hidden="true" />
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
  );
});
