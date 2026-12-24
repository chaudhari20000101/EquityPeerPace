import { memo, useRef, type KeyboardEvent } from 'react';
import type { PeerMatrixTab } from '../PeerComparisonMatrix.tsx';

interface PeerMatrixTabsProps {
  activeTab: PeerMatrixTab;
  activeNoteCount: number;
  onSelectTab: (tab: PeerMatrixTab) => void;
}

const TAB_ITEMS: Array<{
  id: PeerMatrixTab;
  label: string;
  domSuffix: string;
}> = [
  { id: 'metrics', label: 'Metrics & Radar', domSuffix: 'metrics' },
  { id: 'radar_matrix', label: 'Radar Matrix', domSuffix: 'radar-matrix' },
  { id: 'scatter', label: 'Valuation vs Growth', domSuffix: 'scatter' },
  { id: 'scenarios', label: 'Bull / Base / Bear', domSuffix: 'scenarios' },
  { id: 'relative', label: 'Relative Ratio', domSuffix: 'relative' },
  { id: 'cash_wc', label: 'Cash & WC', domSuffix: 'cash-wc' },
  { id: 'thesis', label: 'Thesis & Memo', domSuffix: 'thesis' },
  { id: 'correlation', label: 'Correlation Matrix', domSuffix: 'correlation' },
];

export const PeerMatrixTabs = memo(function PeerMatrixTabs({
  activeTab,
  activeNoteCount,
  onSelectTab,
}: PeerMatrixTabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (index + 1) % TAB_ITEMS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (index - 1 + TAB_ITEMS.length) % TAB_ITEMS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TAB_ITEMS.length - 1;

    if (nextIdx === null) return;
    e.preventDefault();
    const target = TAB_ITEMS[nextIdx];
    onSelectTab(target.id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Peer comparison matrix views"
      className="flex items-center gap-5 overflow-x-auto border-b border-slate-200 dark:border-slate-800"
    >
      {TAB_ITEMS.map((item, idx) => {
        const selected = activeTab === item.id;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            aria-controls={`peer-matrix-panel-${item.domSuffix}`}
            id={`peer-matrix-tab-${item.domSuffix}`}
            data-testid={`peer-matrix-tab-${item.domSuffix}`}
            onClick={() => onSelectTab(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex items-center min-h-[36px] sm:min-h-0 pt-1 sm:pt-0 pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
              selected
                ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            {item.label}
            {item.id === 'thesis' && activeNoteCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-mono leading-none rounded bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                {activeNoteCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
});
