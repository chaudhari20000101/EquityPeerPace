import { memo, type KeyboardEvent } from 'react';
import { formatCurrencyInr, formatPercent } from '../../utils/formatters.ts';
import {
  getConvictionTone,
  normalizeThesisTags,
} from '../../utils/researchThesis.ts';
import type { NotesHubRow } from '../../utils/globalNotesHub.ts';
import { formatNotesPreview, getStanceTone } from './notesHubHelpers.ts';

interface NotesHubMobileCardsProps {
  visibleRows: NotesHubRow[];
  activeTicker: string | null;
  selectedTickers: ReadonlySet<string>;
  onToggleRowSelect: (ticker: string) => void;
  onSelectRow: (ticker: string) => void;
  onRowKeyDown: (e: KeyboardEvent<HTMLElement>, ticker: string) => void;
}

export const NotesHubMobileCards = memo(function NotesHubMobileCards({
  visibleRows,
  activeTicker,
  selectedTickers,
  onToggleRowSelect,
  onSelectRow,
  onRowKeyDown,
}: NotesHubMobileCardsProps) {
  return (
    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
      {visibleRows.map((row) => {
        const isSelected = row.ticker === activeTicker;
        const isChecked = selectedTickers.has(row.ticker);
        const tags = normalizeThesisTags(row.note.tags);
        return (
          <div
            key={row.ticker}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            onClick={() => onSelectRow(row.ticker)}
            onKeyDown={(e) => onRowKeyDown(e, row.ticker)}
            className={`p-3.5 space-y-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
              isSelected
                ? 'bg-blue-50/55 dark:bg-blue-950/35 border-l-2 border-l-blue-600'
                : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={isChecked}
                  data-testid={`notes-hub-select-mobile-${row.ticker}`}
                  aria-label={`Select ${row.ticker} for bulk actions`}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleRowSelect(row.ticker)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600 cursor-pointer shrink-0"
                />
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
                    <span className={`text-[11px] font-semibold ${getStanceTone(row.note.stance)}`}>
                      {row.note.stance}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {row.companyName}
                  </div>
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

            {tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {tags.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                  >
                    {tag}
                  </span>
                ))}
                {tags.length > 4 && (
                  <span className="text-[10px] text-slate-400">+{tags.length - 4}</span>
                )}
              </div>
            )}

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
  );
});
