import { memo, type ChangeEvent, type RefObject } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FileDown,
  History,
  Loader2,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../../types/financial.ts';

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
            className="mt-0.5 p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0"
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
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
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
            className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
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

interface GuidanceCredibilityToolbarProps {
  activePeer: CompanyPeerData;
  activeGuidance: ManagementGuidance | null;
  activeCredibility: GuidanceCredibilitySummary | null;
  isFetching: boolean;
  errorMsg: string | null;
  showSnapshotsPanel: boolean;
  archivedSnapshotCount: number;
  hasLoadSnapshots: boolean;
  exportingPdf: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFetchGuidance: (peer: CompanyPeerData, refresh?: boolean) => void;
  onToggleSnapshotsPanel: () => void;
  onOpenExternalPrompt: (ticker?: string, reason?: string) => void;
  onToggleAddRangeForm: () => void;
  onToggleAddDriverForm: () => void;
  onExportPdf: () => void;
  onExportGuidanceJson: () => void;
  onFileImport: (e: ChangeEvent<HTMLInputElement>) => void;
}

export const GuidanceCredibilityToolbar = memo(function GuidanceCredibilityToolbar({
  activePeer,
  activeGuidance,
  activeCredibility,
  isFetching,
  errorMsg,
  showSnapshotsPanel,
  archivedSnapshotCount,
  hasLoadSnapshots,
  exportingPdf,
  fileInputRef,
  onFetchGuidance,
  onToggleSnapshotsPanel,
  onOpenExternalPrompt,
  onToggleAddRangeForm,
  onToggleAddDriverForm,
  onExportPdf,
  onExportGuidanceJson,
  onFileImport,
}: GuidanceCredibilityToolbarProps) {
  const metCount =
    (activeCredibility?.beatCount ?? 0) + (activeCredibility?.inRangeCount ?? 0);
  const evalCount = activeCredibility?.evaluatedCount ?? 0;

  return (
    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-800/40">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            {activePeer.companyName}
          </h3>
          <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-400">
            {activePeer.ticker}
          </span>
          {activeGuidance?.horizonLabel && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              · Horizon {activeGuidance.horizonLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400 mt-1">
          <span>
            Style:{' '}
            <strong
              className={
                activeCredibility?.managementStyle === 'Conservative'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : activeCredibility?.managementStyle === 'Accurate'
                    ? 'text-blue-700 dark:text-blue-400'
                    : activeCredibility?.managementStyle === 'Aggressive'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-800 dark:text-slate-200'
              }
            >
              {activeCredibility?.managementStyle ?? 'Unrated'}
            </strong>
          </span>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums">
            Past Delivery:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {evalCount > 0 ? `${metCount}/${evalCount} Met or Beat` : 'Not evaluated yet'}
            </strong>
          </span>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
            ·
          </span>
          <span>
            Revision Trend:{' '}
            <strong
              className={
                activeCredibility?.netRevisionTrend === 'raised'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : activeCredibility?.netRevisionTrend === 'lowered'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-800 dark:text-slate-200'
              }
            >
              {activeCredibility?.netRevisionTrend === 'raised'
                ? '↑ Raised'
                : activeCredibility?.netRevisionTrend === 'lowered'
                  ? '↓ Lowered'
                  : activeCredibility?.netRevisionTrend === 'steady'
                    ? '→ Steady'
                    : '—'}
            </strong>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onFetchGuidance(activePeer, Boolean(activeGuidance))}
          disabled={isFetching}
          data-testid="search-guidance-btn"
          title="Admin only: Re-fetches AI guidance (archives previous AI snapshot & keeps all manual/document entries)"
          className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-transparent dark:border-blue-800/80 disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          {isFetching ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{activeGuidance ? 'Refetch AI Guidance' : 'Search Guidance'}</span>
        </button>

        {hasLoadSnapshots && (
          <button
            type="button"
            onClick={onToggleSnapshotsPanel}
            data-testid="guidance-snapshots-btn"
            aria-expanded={showSnapshotsPanel}
            title="View archived prior AI guidance snapshots saved before AI refetches"
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              showSnapshotsPanel
                ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-950'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              AI Snapshots{archivedSnapshotCount > 0 ? ` (${archivedSnapshotCount})` : ''}
            </span>
          </button>
        )}

        <button
          type="button"
          data-testid="open-llm-prompt-btn"
          onClick={() => onOpenExternalPrompt(activePeer.ticker, errorMsg ?? undefined)}
          title="Generate a detailed web-search prompt for ChatGPT, Perplexity, Gemini, or Claude and import the JSON result"
          className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileCode2 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <span>LLM Prompt &amp; Import</span>
        </button>

        <button
          type="button"
          data-testid="add-guidance-range-btn"
          onClick={onToggleAddRangeForm}
          className="inline-flex items-center gap-1 h-8 px-3 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Range</span>
        </button>

        <button
          type="button"
          data-testid="add-guidance-driver-btn"
          onClick={onToggleAddDriverForm}
          className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Driver</span>
        </button>

        <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700 overflow-hidden">
          <button
            type="button"
            data-testid="export-guidance-pdf-btn"
            disabled={exportingPdf}
            onClick={onExportPdf}
            title={`Export current guidance targets, Q1-Q4 revision history, unit drivers & archived AI snapshots for ${activePeer.ticker} as a structured PDF report`}
            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/60 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {exportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{exportingPdf ? 'PDF...' : 'PDF'}</span>
          </button>
          <button
            type="button"
            data-testid="export-guidance-json-btn"
            onClick={onExportGuidanceJson}
            title="Export all saved guidance history to JSON"
            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            data-testid="import-guidance-json-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Import a saved EquityPeerPace guidance JSON backup"
            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={onFileImport}
            className="hidden"
            aria-label="Import guidance JSON file"
          />
        </div>
      </div>
    </div>
  );
});
