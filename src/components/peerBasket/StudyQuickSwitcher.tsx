import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, Layers } from 'lucide-react';
import type { CompanyPeerData, SavedPeerList } from '../../types/financial.ts';
import { searchQuickSwitcherLists } from '../../utils/peerListCatalog.ts';
import { QuickSwitcherDropdown } from './QuickSwitcherDropdown.tsx';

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
        className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
        <QuickSwitcherDropdown
          savedPeerLists={savedPeerLists}
          cachedPeersByTicker={cachedPeersByTicker}
          activeListId={activeListId}
          presets={presets}
          switcherQuery={switcherQuery}
          switcherReadyOnly={switcherReadyOnly}
          switcherHighlightIdx={switcherHighlightIdx}
          switcherResult={switcherResult}
          switcherSearchRef={switcherSearchRef}
          onChangeQuery={setSwitcherQuery}
          onChangeReadyOnly={setSwitcherReadyOnly}
          onHighlightIdx={setSwitcherHighlightIdx}
          onInputKeyDown={handleSwitcherInputKeyDown}
          onSelectStudy={(params) => {
            setIsSwitcherOpen(false);
            onOpenStudyList(params);
          }}
          onOpenFullDirectory={() => {
            setIsSwitcherOpen(false);
            onToggleLauncher();
          }}
        />
      )}
    </div>
  );
}
