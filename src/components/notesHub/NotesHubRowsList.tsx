import { memo, type KeyboardEvent } from 'react';
import { ExternalLink } from 'lucide-react';
import { formatCurrencyInr, formatPercent } from '../../utils/formatters.ts';
import { getConvictionTone } from '../../utils/researchThesis.ts';
import type { NotesHubRow } from '../../utils/globalNotesHub.ts';
import { formatNotesPreview, getStanceTone } from './notesHubHelpers.ts';

interface NotesHubRowsListProps {
  visibleRows: NotesHubRow[];
  activeTicker: string | null;
  onSelectRow: (ticker: string) => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onResetFilters: () => void;
}

export const NotesHubRowsList = memo(function NotesHubRowsList({
  visibleRows,
  activeTicker,
  onSelectRow,
  onOpenTickerInStudy,
  onResetFilters,
}: NotesHubRowsListProps) {
  const handleRowKeyDown = (e: KeyboardEvent<HTMLElement>, ticker: string) => {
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
          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {visibleRows.map((row) => {
              const isSelected = row.ticker === activeTicker;
              return (
                <div
                  key={row.ticker}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  onClick={() => onSelectRow(row.ticker)}
                  onKeyDown={(e) => handleRowKeyDown(e, row.ticker)}
                  className={`p-3.5 space-y-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                    isSelected
                      ? 'bg-blue-50/55 dark:bg-blue-950/35 border-l-2 border-l-blue-600'
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                          {row.ticker}
                        </span>
                        {row.note.conviction !== 'None' && (
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${getConvictionTone(
                              row.note.conviction,
                            )}`}
                          >
                            {row.note.conviction}
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-semibold ${getStanceTone(row.note.stance)}`}
                        >
                          {row.note.stance}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {row.companyName}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrencyInr(row.cmp, 0)}
                      </div>
                      {row.inBuyZone && (
                        <span className="text-[10px] font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                          In Buy Zone
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <span>
                      Buy:{' '}
                      {row.note.targetBuyPrice !== null
                        ? `₹${row.note.targetBuyPrice.toLocaleString('en-IN')}${
                            row.buyDistancePct !== null
                              ? ` (${formatPercent(row.buyDistancePct, 1, true)})`
                              : ''
                          }`
                        : '—'}
                    </span>
                    <span>
                      Exit:{' '}
                      {row.note.targetExitPrice !== null
                        ? `₹${row.note.targetExitPrice.toLocaleString('en-IN')}${
                            row.exitUpsidePct !== null
                              ? ` (${formatPercent(row.exitUpsidePct, 1, true)})`
                              : ''
                          }`
                        : '—'}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                    {formatNotesPreview(row.note)}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto screener-scroll">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th scope="col" className="py-2.5 pl-4 pr-2 text-left font-semibold whitespace-nowrap">
                    Stock
                  </th>
                  <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                    Conviction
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
                        className={`py-2.5 pl-4 pr-2 ${
                          isSelected
                            ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5'
                            : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {row.ticker}
                          </span>
                          <span
                            className={`text-[10px] font-semibold ${getStanceTone(row.note.stance)}`}
                          >
                            {row.note.stance}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                          {formatNotesPreview(row.note)}
                        </div>
                      </td>

                      <td className="py-2.5 px-2 whitespace-nowrap">
                        {row.note.conviction !== 'None' ? (
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded border ${getConvictionTone(
                              row.note.conviction,
                            )}`}
                          >
                            {row.note.conviction}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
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
