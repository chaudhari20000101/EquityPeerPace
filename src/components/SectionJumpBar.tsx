import { useEffect, useState } from 'react';
import {
  BarChart3,
  ChevronsDownUp,
  ChevronsUpDown,
  FileSpreadsheet,
  LayoutList,
  Target,
} from 'lucide-react';
import type { StudySectionId } from '../types/financial.ts';

interface SectionJumpBarProps {
  paneCount: number;
  peerCount: number;
  guidedPeerCount: number;
  focalTicker: string | null;
  collapsedSections: Partial<Record<StudySectionId, boolean>>;
  onJumpToSection: (sectionId: StudySectionId) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

const SECTION_ORDER: StudySectionId[] = [
  'charts',
  'comparison',
  'guidance',
  'financials',
];

export function SectionJumpBar({
  paneCount,
  peerCount,
  guidedPeerCount,
  focalTicker,
  collapsedSections,
  onJumpToSection,
  onExpandAll,
  onCollapseAll,
}: SectionJumpBarProps) {
  const [activeSection, setActiveSection] = useState<StudySectionId>('charts');

  useEffect(() => {
    const updateActiveFromScroll = () => {
      const offsetThreshold = 148;
      let current: StudySectionId = 'charts';
      for (const id of SECTION_ORDER) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= offsetThreshold) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    updateActiveFromScroll();
    window.addEventListener('scroll', updateActiveFromScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateActiveFromScroll);
  }, []);

  const allCollapsed = SECTION_ORDER.every((id) => Boolean(collapsedSections[id]));
  const anyCollapsed = SECTION_ORDER.some((id) => Boolean(collapsedSections[id]));

  const items: {
    id: StudySectionId;
    label: string;
    meta: string;
    icon: typeof BarChart3;
  }[] = [
    {
      id: 'charts',
      label: 'Charts',
      meta: `${paneCount}`,
      icon: BarChart3,
    },
    {
      id: 'comparison',
      label: 'Peer Matrix',
      meta: `${peerCount}`,
      icon: LayoutList,
    },
    {
      id: 'guidance',
      label: 'Guidance',
      meta: `${guidedPeerCount}/${peerCount}`,
      icon: Target,
    },
    {
      id: 'financials',
      label: 'Financials',
      meta: focalTicker || `${peerCount}`,
      icon: FileSpreadsheet,
    },
  ];

  return (
    <div
      data-testid="section-jump-bar"
      className="sticky top-14 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-10 flex items-center justify-between gap-3">
        <nav
          aria-label="Jump to workspace section"
          className="flex items-center gap-1 sm:gap-2 overflow-x-auto screener-scroll h-full"
        >
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const isSectionCollapsed = Boolean(collapsedSections[item.id]);

            return (
              <button
                key={item.id}
                type="button"
                data-testid={`jump-to-${item.id}-btn`}
                onClick={() => {
                  setActiveSection(item.id);
                  onJumpToSection(item.id);
                }}
                className={`inline-flex items-center gap-1.5 h-full px-2.5 text-xs border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                  isActive
                    ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700 font-medium'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                <span className="font-mono tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400">
                  ({item.meta})
                </span>
                {isSectionCollapsed && (
                  <span className="text-[10px] text-amber-700 dark:text-amber-400 font-normal">
                    collapsed
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 shrink-0">
          {anyCollapsed && (
            <button
              type="button"
              data-testid="expand-all-sections-btn"
              onClick={onExpandAll}
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 sm:px-2 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <ChevronsUpDown className="w-3 h-3" aria-hidden="true" />
              <span>Expand All</span>
            </button>
          )}
          {!allCollapsed && (
            <button
              type="button"
              data-testid="collapse-all-sections-btn"
              onClick={onCollapseAll}
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 sm:px-2 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <ChevronsDownUp className="w-3 h-3" aria-hidden="true" />
              <span>Collapse All</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
