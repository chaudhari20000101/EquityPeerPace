import type { KeyboardEvent, RefObject } from 'react';
import { Pin, Search, X } from 'lucide-react';
import type { CompanyPeerData, SavedPeerList } from '../../types/financial.ts';
import type { StudyQuickSwitcherPreset } from './StudyQuickSwitcher.tsx';

interface SwitcherListEntry {
  list: SavedPeerList;
  stats: { cachedCount: number; totalCount: number; status: 'ready' | 'partial' | 'uncached' };
}

interface QuickSwitcherDropdownProps {
  savedPeerLists: SavedPeerList[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  activeListId: string | null;
  presets: StudyQuickSwitcherPreset[];
  switcherQuery: string;
  switcherReadyOnly: boolean;
  switcherHighlightIdx: number;
  switcherResult: {
    items: SwitcherListEntry[];
    matchedCount: number;
    truncated: boolean;
  };
  switcherSearchRef: RefObject<HTMLInputElement | null>;
  onChangeQuery: (val: string) => void;
  onChangeReadyOnly: (val: boolean) => void;
  onHighlightIdx: (idx: number) => void;
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onSelectStudy: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onOpenFullDirectory: () => void;
}

export function QuickSwitcherDropdown({
  savedPeerLists,
  cachedPeersByTicker,
  activeListId,
  presets,
  switcherQuery,
  switcherReadyOnly,
  switcherHighlightIdx,
  switcherResult,
  switcherSearchRef,
  onChangeQuery,
  onChangeReadyOnly,
  onHighlightIdx,
  onInputKeyDown,
  onSelectStudy,
  onOpenFullDirectory,
}: QuickSwitcherDropdownProps) {
  return (
    <div
      data-testid="study-switcher-menu"
      className="absolute right-0 mt-1.5 w-[22rem] sm:w-[25rem] max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl z-40 overflow-hidden"
    >
      <div className="px-3 py-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          Peer Lists{' '}
          <span className="font-mono tabular-nums opacity-75">({savedPeerLists.length})</span>
        </span>
        <button
          type="button"
          onClick={onOpenFullDirectory}
          className="inline-flex items-center min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 rounded text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Open Full Directory
        </button>
      </div>

      {savedPeerLists.length > 0 && (
        <div className="p-2 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={switcherSearchRef}
              type="text"
              value={switcherQuery}
              onChange={(e) => onChangeQuery(e.target.value)}
              onKeyDown={onInputKeyDown}
              data-testid="study-switcher-search"
              aria-label="Search saved peer lists"
              placeholder={`Search ${savedPeerLists.length} peer groups, sectors, tickers…`}
              className="w-full h-9 sm:h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
            {switcherQuery && (
              <button
                type="button"
                onClick={() => onChangeQuery('')}
                aria-label="Clear quick switcher search"
                className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-0.5 sm:right-1.5 top-1/2 -translate-y-1/2 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {savedPeerLists.length > 6 && (
            <div className="flex items-center justify-between text-[11px] px-0.5">
              <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={switcherReadyOnly}
                  onChange={(e) => onChangeReadyOnly(e.target.checked)}
                  data-testid="study-switcher-ready-only"
                  className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
                />
                <span>Ready instant only</span>
              </label>
              <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {switcherResult.matchedCount} matched
              </span>
            </div>
          )}
        </div>
      )}

      {savedPeerLists.length === 0 ? (
        <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
          No saved lists yet. Use Screener Market or Save List to create one.
        </div>
      ) : switcherResult.items.length === 0 ? (
        <div className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
          No peer groups match “{switcherQuery || 'Ready only'}”.
        </div>
      ) : (
        <div
          className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
          role="listbox"
          aria-label="Matching saved peer lists"
        >
          {switcherResult.items.map((entry, idx) => {
            const { list, stats } = entry;
            const isHighlighted = idx === switcherHighlightIdx;
            const isCurrent = activeListId === list.id;
            return (
              <button
                key={list.id}
                type="button"
                role="option"
                aria-selected={isCurrent}
                onMouseEnter={() => onHighlightIdx(idx)}
                onClick={() =>
                  onSelectStudy({
                    tickers: list.tickers,
                    listId: list.id,
                    mode: stats.cachedCount > 0 ? 'cached-only' : 'fetch-missing',
                  })
                }
                className={`w-full text-left px-3 py-2 min-h-[40px] sm:min-h-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  isHighlighted
                    ? 'bg-blue-50/80 dark:bg-blue-950/50'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    {list.pinned && (
                      <Pin
                        className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0 fill-current"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {list.name}
                    </span>
                  </span>
                  <span
                    className={`text-[11px] font-mono tabular-nums shrink-0 ${
                      stats.status === 'ready'
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {stats.cachedCount}/{stats.totalCount}
                    {stats.status === 'ready' ? ' Ready' : ''}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                  {list.sectorTag && (
                    <>
                      <span className="truncate max-w-[120px]">{list.sectorTag}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="font-mono truncate">{list.tickers.join(', ')}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {switcherResult.truncated && (
        <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Showing top {switcherResult.items.length} of {switcherResult.matchedCount}
          </span>
          <span>Type to narrow · ↑↓ Enter</span>
        </div>
      )}

      {!switcherQuery.trim() && savedPeerLists.length < 10 && (
        <>
          <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Starter Templates
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {presets.map((preset) => {
              const cachedCount = preset.tickers.filter((t) =>
                Boolean(cachedPeersByTicker[t]),
              ).length;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onSelectStudy({
                      tickers: preset.tickers,
                      listId: null,
                      mode:
                        cachedCount === preset.tickers.length ? 'cached-only' : 'fetch-missing',
                    })
                  }
                  className="w-full text-left px-3 py-2 sm:py-1.5 min-h-[36px] sm:min-h-0 hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
                >
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {preset.label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {cachedCount}/{preset.tickers.length} cached
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
