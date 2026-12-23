import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, Layers, Pin, Search, X } from 'lucide-react';
import type { CompanyPeerData, SavedPeerList } from '../../types/financial.ts';
import { searchQuickSwitcherLists } from '../../utils/peerListCatalog.ts';

export interface StudyQuickSwitcherPreset {
  id: string;
  label: string;
  tickers: string[];
}

interface StudyQuickSwitcherProps {
  savedPeerLists: SavedPeerList[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  activeListId: string | null;
  activeSavedList: SavedPeerList | null;
  hasActiveStudy: boolean;
  presets: StudyQuickSwitcherPreset[];
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onToggleLauncher: () => void;
}

export function StudyQuickSwitcher({
  savedPeerLists,
  cachedPeersByTicker,
  activeListId,
  activeSavedList,
  hasActiveStudy,
  presets,
  onOpenStudyList,
  onToggleLauncher,
}: StudyQuickSwitcherProps) {
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [switcherReadyOnly, setSwitcherReadyOnly] = useState(false);
  const [switcherHighlightIdx, setSwitcherHighlightIdx] = useState(0);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const switcherSearchRef = useRef<HTMLInputElement | null>(null);

  const switcherResult = useMemo(
    () =>
      searchQuickSwitcherLists(savedPeerLists, cachedPeersByTicker, switcherQuery, {
        readyOnly: switcherReadyOnly,
        limit: 40,
      }),
    [savedPeerLists, cachedPeersByTicker, switcherQuery, switcherReadyOnly],
  );

  useEffect(() => {
    setSwitcherHighlightIdx(0);
  }, [switcherQuery, switcherReadyOnly, isSwitcherOpen]);

  useEffect(() => {
    if (!isSwitcherOpen) {
      setSwitcherQuery('');
      setSwitcherReadyOnly(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      switcherSearchRef.current?.focus();
    });
    const handleOutsideClick = (event: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setIsSwitcherOpen(false);
      }
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isSwitcherOpen]);

  const handleSwitcherInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const count = switcherResult.items.length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (count > 0) setSwitcherHighlightIdx((i) => (i + 1) % count);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (count > 0) setSwitcherHighlightIdx((i) => (i - 1 + count) % count);
    } else if (event.key === 'Enter' && count > 0) {
      event.preventDefault();
      const target = switcherResult.items[Math.min(switcherHighlightIdx, count - 1)];
      if (target) {
        setIsSwitcherOpen(false);
        onOpenStudyList({
          tickers: target.list.tickers,
          listId: target.list.id,
          mode: target.stats.cachedCount > 0 ? 'cached-only' : 'fetch-missing',
        });
      }
    }
  };

  return (
    <div className="relative" ref={switcherRef}>
      <button
        type="button"
        onClick={() => setIsSwitcherOpen((v) => !v)}
        data-testid="study-switcher-btn"
        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
      >
        <Layers className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        <span className="max-w-[160px] truncate">
          {activeSavedList
            ? activeSavedList.name
            : hasActiveStudy
              ? 'Custom Study'
              : `Peer Lists (${savedPeerLists.length})`}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
      </button>

      {isSwitcherOpen && (
        <div
          data-testid="study-switcher-menu"
          className="absolute right-0 mt-1.5 w-[22rem] sm:w-[25rem] max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl z-40 overflow-hidden"
        >
          <div className="px-3 py-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Peer Lists{' '}
              <span className="font-mono tabular-nums opacity-75">
                ({savedPeerLists.length})
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setIsSwitcherOpen(false);
                onToggleLauncher();
              }}
              className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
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
                  onChange={(e) => setSwitcherQuery(e.target.value)}
                  onKeyDown={handleSwitcherInputKeyDown}
                  data-testid="study-switcher-search"
                  aria-label="Search saved peer lists"
                  placeholder={`Search ${savedPeerLists.length} peer groups, sectors, tickers…`}
                  className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
                {switcherQuery && (
                  <button
                    type="button"
                    onClick={() => setSwitcherQuery('')}
                    aria-label="Clear quick switcher search"
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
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
                      onChange={(e) => setSwitcherReadyOnly(e.target.checked)}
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
                    onMouseEnter={() => setSwitcherHighlightIdx(idx)}
                    onClick={() => {
                      setIsSwitcherOpen(false);
                      onOpenStudyList({
                        tickers: list.tickers,
                        listId: list.id,
                        mode: stats.cachedCount > 0 ? 'cached-only' : 'fetch-missing',
                      });
                    }}
                    className={`w-full text-left px-3 py-2 transition-colors cursor-pointer ${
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
                      onClick={() => {
                        setIsSwitcherOpen(false);
                        onOpenStudyList({
                          tickers: preset.tickers,
                          listId: null,
                          mode:
                            cachedCount === preset.tickers.length
                              ? 'cached-only'
                              : 'fetch-missing',
                        });
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 cursor-pointer"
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
      )}
    </div>
  );
}
