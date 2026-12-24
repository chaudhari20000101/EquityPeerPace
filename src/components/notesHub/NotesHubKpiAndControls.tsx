import { memo } from 'react';
import { Search, X } from 'lucide-react';
import { formatPercent } from '../../utils/formatters.ts';
import type {
  NotesHubFilter,
  NotesHubSort,
  NotesHubSummary,
  NotesTagCount,
} from '../../utils/globalNotesHub.ts';
import { FILTER_OPTIONS, SORT_OPTIONS } from './notesHubHelpers.ts';

interface NotesHubKpiAndControlsProps {
  summary: NotesHubSummary;
  search: string;
  filter: NotesHubFilter;
  sort: NotesHubSort;
  tagCounts: NotesTagCount[];
  selectedTag: string;
  onSearchChange: (value: string) => void;
  onFilterChange: (next: NotesHubFilter) => void;
  onSortChange: (next: NotesHubSort) => void;
  onTagChange: (tag: string) => void;
}

export const NotesHubKpiAndControls = memo(function NotesHubKpiAndControls({
  summary,
  search,
  filter,
  sort,
  tagCounts,
  selectedTag,
  onSearchChange,
  onFilterChange,
  onSortChange,
  onTagChange,
}: NotesHubKpiAndControlsProps) {
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Noted Stocks
          </div>
          <div
            data-testid="notes-hub-kpi-total"
            className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
          >
            {summary.totalNoted}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            In Buy Zone
          </div>
          <div
            data-testid="notes-hub-kpi-buy-zone"
            className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
          >
            {summary.inBuyZoneCount}
          </div>
          {summary.nearBuyCount > 0 && (
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              +{summary.nearBuyCount} within 10%
            </div>
          )}
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            High Conviction
          </div>
          <div className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400 mt-0.5">
            {summary.highConvictionCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Avg Exit Upside
          </div>
          <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            {summary.avgExitUpsidePct !== null
              ? formatPercent(summary.avgExitUpsidePct, 1, true)
              : '—'}
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
            <div className="relative sm:w-64 shrink-0">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                data-testid="notes-hub-search"
                aria-label="Search noted stocks, thesis, catalysts, or tags"
                placeholder="Search ticker, thesis, tag..."
                className="w-full h-9 sm:h-8 pl-8 pr-9 sm:pr-7 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-0.5 sm:right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0"
              role="group"
              aria-label="Filter noted stocks"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = filter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => onFilterChange(opt.key)}
                    aria-pressed={active}
                    data-testid={`notes-hub-filter-${opt.key}`}
                    className={`h-9 sm:h-7 px-3 sm:px-2.5 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            <span>Sort:</span>
            <select
              value={sort}
              onChange={(e) => onSortChange(e.target.value as NotesHubSort)}
              data-testid="notes-hub-sort"
              className="h-9 sm:h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {tagCounts.length > 0 && (
          <div
            className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800"
            role="group"
            aria-label="Filter notes by tag"
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 shrink-0 pr-0.5">
              Tags:
            </span>
            <button
              type="button"
              onClick={() => onTagChange('')}
              aria-pressed={!selectedTag}
              data-testid="notes-hub-tag-filter-all"
              className={`h-7 sm:h-6 px-2 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                !selectedTag
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              All tags
            </button>
            {tagCounts.map((item) => {
              const active = selectedTag.toLowerCase() === item.tag.toLowerCase();
              const slug = item.tag.toLowerCase().replace(/\s+/g, '-');
              return (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => onTagChange(active ? '' : item.tag)}
                  aria-pressed={active}
                  data-testid={`notes-hub-tag-filter-${slug}`}
                  className={`inline-flex items-center gap-1 h-7 sm:h-6 px-2 text-[11px] font-medium rounded border whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
                  }`}
                >
                  <span>{item.tag}</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-75">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
});
