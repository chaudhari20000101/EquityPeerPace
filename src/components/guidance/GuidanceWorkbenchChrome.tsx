import { FileCode2, X } from 'lucide-react';
import type { CompanyPeerData, GuidanceReliabilityHeatmapData, ManagementGuidance } from '../../types/financial.ts';
import { getPeerColor } from '../../utils/formatters.ts';
import { handleRovingArrowKeyDown } from '../../utils/keyboardNav.ts';
import type { GuidanceWorkbenchTab } from '../../hooks/useGuidanceSectionState.ts';
import { PeerGuidanceSummaryCard } from '../GuidanceReliabilityHeatmap.tsx';

interface GuidanceCardsGridProps {
  peers: CompanyPeerData[];
  activeTicker: string;
  guidanceByTicker: Record<string, ManagementGuidance>;
  heatmapByTicker: Record<string, GuidanceReliabilityHeatmapData | null | undefined>;
  isDark: boolean;
  onFocusPeer: (ticker: string) => void;
}

export function GuidanceCardsGrid({
  peers,
  activeTicker,
  guidanceByTicker,
  heatmapByTicker,
  isDark,
  onFocusPeer,
}: GuidanceCardsGridProps) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
      role="tablist"
      aria-label="Select company guidance card"
      data-testid="peer-guidance-cards-grid"
      onKeyDown={(e) =>
        handleRovingArrowKeyDown(
          e,
          peers.map((p) => p.ticker),
          activeTicker,
          onFocusPeer,
          '[role="tab"]',
        )
      }
    >
      {peers.map((peer, idx) => {
        const heatmap = heatmapByTicker[peer.ticker];
        if (!heatmap) return null;
        const entryCount = guidanceByTicker[peer.ticker]?.entries.length ?? 0;
        return (
          <PeerGuidanceSummaryCard
            key={peer.ticker}
            peer={peer}
            peerColor={getPeerColor(idx, isDark)}
            entryCount={entryCount}
            heatmap={heatmap}
            isSelected={peer.ticker === activeTicker}
            onSelect={() => onFocusPeer(peer.ticker)}
          />
        );
      })}
    </div>
  );
}

interface GuidanceAlertsProps {
  ticker: string;
  errorMsg: string | null;
  activeNotice: { kind: 'success' | 'error'; message: string } | null;
  onOpenExternalPrompt: (ticker?: string, reason?: string) => void;
  onDismissNotice: () => void;
}

export function GuidanceAlerts({
  ticker,
  errorMsg,
  activeNotice,
  onOpenExternalPrompt,
  onDismissNotice,
}: GuidanceAlertsProps) {
  return (
    <>
      {errorMsg && (
        <div
          role="alert"
          className="mx-5 mt-4 p-3 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <span className="leading-relaxed">{errorMsg}</span>
          <button
            type="button"
            data-testid="error-open-llm-prompt-btn"
            onClick={() => onOpenExternalPrompt(ticker, errorMsg)}
            className="inline-flex items-center gap-1.5 h-9 sm:h-7 px-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-red-300 dark:border-red-800 hover:bg-red-100/50 dark:hover:bg-red-950/60 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <FileCode2
              className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400"
              aria-hidden="true"
            />
            <span>Open LLM Prompt &amp; Import</span>
          </button>
        </div>
      )}

      {activeNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="guidance-import-notice"
          className={`mx-5 mt-4 p-3 text-xs rounded-md flex items-center justify-between gap-2 border ${
            activeNotice.kind === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/80 text-red-800 dark:text-red-300'
          }`}
        >
          <span>{activeNotice.message}</span>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss message"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-0.5 hover:opacity-75 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}

interface GuidanceWorkbenchTabBarProps {
  activeTab: GuidanceWorkbenchTab;
  entriesCount: number;
  driversCount: number;
  onSelectTab: (tab: GuidanceWorkbenchTab) => void;
}

export function GuidanceWorkbenchTabBar({
  activeTab,
  entriesCount,
  driversCount,
  onSelectTab,
}: GuidanceWorkbenchTabBarProps) {
  return (
    <div
      className="px-5 pt-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto"
      role="tablist"
      aria-label="Guidance workbench views"
      onKeyDown={(e) =>
        handleRovingArrowKeyDown(
          e,
          ['ranges', 'drivers', 'revisions'] as const,
          activeTab,
          onSelectTab,
          '[role="tab"]',
        )
      }
    >
      {(
        [
          { key: 'ranges', label: `Ranges & Promise vs. Delivery (${entriesCount})` },
          { key: 'drivers', label: `Unit Drivers & Attribution (${driversCount})` },
          { key: 'revisions', label: 'Q1→Q4 Revision Trail Matrix' },
        ] as { key: GuidanceWorkbenchTab; label: string }[]
      ).map((tab) => {
        const isSelected = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            data-testid={`guidance-tab-${tab.key}`}
            aria-selected={isSelected}
            onClick={() => onSelectTab(tab.key)}
            className={`inline-flex items-center min-h-[36px] sm:min-h-0 pb-2.5 pt-1.5 sm:pt-0 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
              isSelected
                ? 'border-blue-700 dark:border-blue-400 text-blue-800 dark:text-blue-300'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
