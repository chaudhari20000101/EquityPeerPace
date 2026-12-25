import { memo, type KeyboardEvent } from 'react';
import { ExternalLink } from 'lucide-react';
import { formatCurrencyInr, formatPercent } from '../../utils/formatters.ts';
import {
  CONVICTION_OPTIONS,
  getConvictionTone,
  normalizeThesisTags,
  STANCE_OPTIONS,
  type ConvictionLevel,
  type ResearchStance,
  type StockThesisNote,
} from '../../utils/researchThesis.ts';
import type { NotesHubRow } from '../../utils/globalNotesHub.ts';
import { formatNotesPreview, getStanceTone } from './notesHubHelpers.ts';
import { NotesHubMobileCards } from './NotesHubMobileCards.tsx';

interface NotesHubRowsListProps {
  visibleRows: NotesHubRow[];
  activeTicker: string | null;
  selectedTickers: ReadonlySet<string>;
  allVisibleSelected: boolean;
  onToggleRowSelect: (ticker: string) => void;
  onToggleSelectAllVisible: () => void;
  onSelectRow: (ticker: string) => void;
  onUpdateNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onResetFilters: () => void;
}

export const NotesHubRowsList = memo(function NotesHubRowsList({
  visibleRows,
  activeTicker,
  selectedTickers,
  allVisibleSelected,
  onToggleRowSelect,
  onToggleSelectAllVisible,
  onSelectRow,
  onUpdateNote,
  onOpenTickerInStudy,
  onResetFilters,
}: NotesHubRowsListProps) {
  const handleRowKeyDown = (e: KeyboardEvent<HTMLElement>, ticker: string) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectRow(ticker);
    }
  };

  return (
    <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
      {visibleRows.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          No noted stocks match your current filter.{' '}
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-0 text-blue-700 dark:text-blue-400 font-semibold hover:underline rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          <NotesHubMobileCards
            visibleRows={visibleRows}
            activeTicker={activeTicker}
            selectedTickers={selectedTickers}
            onToggleRowSelect={onToggleRowSelect}
            onSelectRow={onSelectRow}
            onRowKeyDown={handleRowKeyDown}
          />

          <div className="hidden md:block overflow-x-auto screener-scroll">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th scope="col" className="py-2.5 pl-3 pr-1 w-8 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      data-testid="notes-hub-select-all"
                      aria-label="Select all visible noted stocks"
                      onChange={onToggleSelectAllVisible}
                      className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600 cursor-pointer"
                    />
                  </th>
                  <th scope="col" className="py-2.5 pl-2 pr-2 text-left font-semibold whitespace-nowrap">
                    Stock &amp; Tags
                  </th>
                  <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                    Conviction / Stance
                  </th>
                  <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                    CMP
                  </th>
                  <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                    Buy Zone
                  </th>
                  <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                    Exit Target
                  </th>
                  <th scope="col" className="py-2.5 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                    Open
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleRows.map((row) => {
                  const isSelected = row.ticker === activeTicker;
                  const tags = normalizeThesisTags(row.note.tags);
                  return (
                    <tr
                      key={row.ticker}
                      tabIndex={0}
                      aria-selected={isSelected}
                      onClick={() => onSelectRow(row.ticker)}
                      onKeyDown={(e) => handleRowKeyDown(e, row.ticker)}
                      className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                        isSelected
                          ? 'bg-blue-50/55 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td
                        className={`py-2.5 pl-3 pr-1 text-center ${
                          isSelected
                            ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-2.5'
                            : ''
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={selectedTickers.has(row.ticker)}
                          data-testid={`notes-hub-select-${row.ticker}`}
                          aria-label={`Select ${row.ticker} for bulk actions`}
                          onChange={() => onToggleRowSelect(row.ticker)}
                          className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 pl-2 pr-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {row.ticker}
                          </span>
                          {tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.25 text-[9.5px] font-medium rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 whitespace-nowrap"
                            >
                              {tag}
                            </span>
                          ))}
                          {tags.length > 3 && (
                            <span className="text-[9.5px] text-slate-400">+{tags.length - 3}</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                          {formatNotesPreview(row.note)}
                        </div>
                      </td>

                      <td
                        className="py-2.5 px-2 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex flex-col gap-1">
                          <select
                            aria-label={`Quick conviction for ${row.ticker}`}
                            data-testid={`notes-hub-quick-conviction-${row.ticker}`}
                            value={row.note.conviction}
                            onChange={(e) =>
                              onUpdateNote(row.ticker, {
                                conviction: e.target.value as ConvictionLevel,
                              })
                            }
                            className={`h-6 px-1.5 text-[10px] font-semibold rounded border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                              row.note.conviction !== 'None'
                                ? getConvictionTone(row.note.conviction)
                                : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {CONVICTION_OPTIONS.map((c) => (
                              <option key={c} value={c}>
                                {c === 'None' ? 'Conviction' : c}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={`Quick stance for ${row.ticker}`}
                            data-testid={`notes-hub-quick-stance-${row.ticker}`}
                            value={row.note.stance}
                            onChange={(e) =>
                              onUpdateNote(row.ticker, {
                                stance: e.target.value as ResearchStance,
                              })
                            }
                            className={`h-5 px-1 text-[10px] font-semibold bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${getStanceTone(
                              row.note.stance,
                            )}`}
                          >
                            {STANCE_OPTIONS.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>

                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrencyInr(row.cmp, 0)}
                      </td>

                      <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.note.targetBuyPrice !== null ? (
                          <>
                            <div
                              className={`font-semibold ${
                                row.inBuyZone
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              ₹{row.note.targetBuyPrice.toLocaleString('en-IN')}
                            </div>
                            <div
                              className={`text-[10px] ${
                                row.inBuyZone
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : row.isNearBuyZone
                                    ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {row.inBuyZone
                                ? 'In Buy Zone'
                                : row.buyDistancePct !== null
                                  ? formatPercent(row.buyDistancePct, 1, true)
                                  : '—'}
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.note.targetExitPrice !== null ? (
                          <>
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              ₹{row.note.targetExitPrice.toLocaleString('en-IN')}
                            </div>
                            {row.exitUpsidePct !== null && (
                              <div
                                className={`text-[10px] font-semibold ${
                                  row.exitUpsidePct >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-700 dark:text-red-400'
                                }`}
                              >
                                {formatPercent(row.exitUpsidePct, 1, true)}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTickerInStudy(row.ticker);
                          }}
                          title={`Open ${row.ticker} in full study workspace`}
                          aria-label={`Open ${row.ticker} in full study workspace`}
                          className="inline-flex items-center gap-1 h-7 sm:h-6 px-2 text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          <span>Study</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
});
