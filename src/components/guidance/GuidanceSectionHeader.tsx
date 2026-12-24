import { memo } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { CompanyPeerData, ManagementGuidance } from '../../types/financial.ts';

export type GuidanceOverviewMode = 'cards' | 'scorecard';

interface GuidanceSectionHeaderProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  isCollapsed: boolean;
  overviewMode: GuidanceOverviewMode;
  onToggleCollapse?: () => void;
  onOverviewModeChange: (mode: GuidanceOverviewMode) => void;
}

export const GuidanceSectionHeader = memo(function GuidanceSectionHeader({
  peers,
  guidanceByTicker,
  isCollapsed,
  overviewMode,
  onToggleCollapse,
  onOverviewModeChange,
}: GuidanceSectionHeaderProps) {
  const guidedCount = Object.keys(guidanceByTicker).filter((t) =>
    peers.some((p) => p.ticker === t && (guidanceByTicker[t]?.entries.length ?? 0) > 0),
  ).length;

  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div className="flex items-start gap-2 min-w-0">
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            data-testid="collapse-section-guidance-btn"
            aria-expanded={!isCollapsed}
            title={isCollapsed ? 'Expand Guidance section' : 'Collapse Guidance section'}
            className="mt-0.5 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {isCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Management Guidance &amp; Revision Tracker
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isCollapsed
              ? `Collapsed · ${peers.length} ${peers.length === 1 ? 'peer' : 'peers'} (${guidedCount} guided)`
              : 'Track Low / Mid / High ranges (past 4 quarters vs. actuals & up to 3 years forward), 4-quarter reliability heatmaps, actual-vs-midpoint drift trends, unit drivers, and Q1→Q4 revision trails'}
          </p>
        </div>
      </div>

      {!isCollapsed && (
        <div
          className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md self-start sm:self-auto shrink-0"
          role="group"
          aria-label="Guidance peer comparison view mode"
        >
          <button
            type="button"
            data-testid="guidance-view-cards-btn"
            aria-pressed={overviewMode === 'cards'}
            onClick={() => onOverviewModeChange('cards')}
            className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              overviewMode === 'cards'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Peer Cards
          </button>
          <button
            type="button"
            data-testid="guidance-view-scorecard-btn"
            aria-pressed={overviewMode === 'scorecard'}
            onClick={() => onOverviewModeChange('scorecard')}
            className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              overviewMode === 'scorecard'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Cross-Peer Scorecard
          </button>
        </div>
      )}
    </div>
  );
});
