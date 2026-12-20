import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileCode2,
  FileDown,
  History,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceBasis,
  GuidanceCredibilitySummary,
  GuidanceDriverReference,
  GuidanceDriverSector,
  GuidanceFrequency,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceSourceType,
  GuidanceValueType,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  GUIDANCE_METRIC_META,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
  evaluateEntryPromiseVsDelivery,
  formatSpeakerAttribution,
  getGuidanceMetricLabel,
  getGuidanceMetricShortLabel,
  getGuidanceSourceLabel,
  recomputeRevisionDirections,
} from '../utils/guidance.ts';
import { formatPercent, getPeerColor } from '../utils/formatters.ts';
import { parsePeriodEndMs } from '../utils/valuation.ts';
import {
  GuidanceReliabilityHeatmap,
  PeerGuidanceSummaryCard,
} from './GuidanceReliabilityHeatmap.tsx';
import { GuidanceScorecardMatrix } from './GuidanceScorecardMatrix.tsx';
import { GuidanceDriftChart } from './GuidanceDriftChart.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import {
  SECTOR_LABELS,
  directionDisplay,
  formatActualVal,
  formatRangeVal,
  verdictDisplay,
} from './guidance/guidanceDisplay.ts';
import { GuidanceSnapshotsPanel } from './guidance/GuidanceSnapshotsPanel.tsx';
import {
  GuidanceEntryForm,
  type GuidanceEntryPrefill,
} from './guidance/GuidanceEntryForm.tsx';
import { GuidanceDriverForm } from './guidance/GuidanceDriverForm.tsx';
import { GuidanceRevisionMatrixTab } from './guidance/GuidanceRevisionMatrixTab.tsx';

export interface NewGuidanceEntryInput {
  metric: GuidanceMetric;
  frequency: GuidanceFrequency;
  periodLabel: string;
  valueType: GuidanceValueType;
  guidanceBasis: GuidanceBasis;
  derivationBasis?: string;
  low: number;
  mid: number;
  high: number;
  rawPhrase?: string;
  asOfQuarter: string;
  reportedDate: string;
  speaker: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceTitle: string;
  sourceUrl?: string;
  quote: string;
  derivedFromDriverIds: string[];
}

export interface NewGuidanceDriverInput {
  sectorType: GuidanceDriverSector;
  driverName: string;
  guidedRangeText: string;
  targetMetrics: GuidanceMetric[];
  derivationNote: string;
  speaker: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceDate: string;
  sourceTitle: string;
  sourceUrl?: string;
}

interface GuidanceSectionProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  guidanceLoading: Record<string, boolean>;
  guidanceErrors: Record<string, string>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
  onFetchGuidance: (peer: CompanyPeerData, refresh?: boolean) => void;
  onAddGuidanceEntry: (peer: CompanyPeerData, input: NewGuidanceEntryInput) => void;
  onDeleteGuidanceEntry: (ticker: string, entryId: string) => void;
  onAddGuidanceDriver: (peer: CompanyPeerData, input: NewGuidanceDriverInput) => void;
  onDeleteGuidanceDriver: (ticker: string, driverId: string) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  onExportGuidanceJson: () => void;
  onExportGuidancePdf?: (
    peer: CompanyPeerData,
  ) => Promise<{ filename: string; snapshotCount: number } | void> | void;
  onImportGuidanceJson: (rawJsonText: string) => { importedCount: number };
  onOpenExternalPrompt: (ticker?: string, reason?: string) => void;
  externalNotice?: { kind: 'success' | 'error'; message: string } | null;
  onDismissExternalNotice?: () => void;
  archivedSnapshots?: GuidanceArchiveSnapshot[];
  onLoadSnapshots?: (ticker: string) => void;
  onRestoreSnapshot?: (ticker: string, snapshotId: string) => void;
  isAdmin?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

type WorkbenchTab = 'ranges' | 'drivers' | 'revisions';
type GuidanceOverviewMode = 'cards' | 'scorecard';
type BasisFilter = 'all' | 'direct' | 'estimated';

export function GuidanceSection({
  peers,
  guidanceByTicker,
  credibilityByTicker,
  guidanceLoading,
  guidanceErrors,
  focalTicker,
  onFocusPeer,
  onFetchGuidance,
  onAddGuidanceEntry,
  onDeleteGuidanceEntry,
  onAddGuidanceDriver,
  onDeleteGuidanceDriver,
  onOpenGuidanceTrail,
  onExportGuidanceJson,
  onExportGuidancePdf,
  onImportGuidanceJson,
  onOpenExternalPrompt,
  externalNotice,
  onDismissExternalNotice,
  archivedSnapshots = [],
  onLoadSnapshots,
  onRestoreSnapshot,
  isAdmin = false,
  isCollapsed = false,
  onToggleCollapse,
}: GuidanceSectionProps) {
  const { isDark } = useTheme();
  const activePeer =
    peers.find((p) => p.ticker === focalTicker) ?? peers[0] ?? null;

  const [overviewMode, setOverviewMode] = useState<GuidanceOverviewMode>('cards');
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('ranges');
  const [basisFilter, setBasisFilter] = useState<BasisFilter>('all');
  const [showAddRangeForm, setShowAddRangeForm] = useState(false);
  const [showAddDriverForm, setShowAddDriverForm] = useState(false);
  const [showSnapshotsPanel, setShowSnapshotsPanel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rangePrefill, setRangePrefill] = useState<GuidanceEntryPrefill | null>(null);

  // Build helpful quick-period suggestions (last 4 reported quarters + next 3 FYs)
  const periodSuggestions = useMemo(() => {
    if (!activePeer) return { quarters: [] as string[], years: ['FY26E', 'FY27E', 'FY28E'] };
    const qCols = activePeer.screener.quarters.columns
      .filter((c) => parsePeriodEndMs(c) !== null)
      .slice(-4);

    const fyCols = activePeer.screener.profitLoss.columns
      .map((c) => parsePeriodEndMs(c))
      .filter((ms): ms is number => ms !== null);
    const maxFyYear =
      fyCols.length > 0
        ? new Date(Math.max(...fyCols)).getUTCFullYear()
        : new Date().getUTCFullYear();
    const shortYr = (y: number) => `FY${String(y).slice(-2)}E`;
    return {
      quarters: qCols,
      years: [shortYr(maxFyYear + 1), shortYr(maxFyYear + 2), shortYr(maxFyYear + 3)],
    };
  }, [activePeer]);

  const activeGuidance = activePeer ? guidanceByTicker[activePeer.ticker] ?? null : null;
  const activeCredibility = activePeer ? credibilityByTicker[activePeer.ticker] ?? null : null;
  const isFetching = activePeer ? Boolean(guidanceLoading[activePeer.ticker]) : false;
  const errorMsg = activePeer ? guidanceErrors[activePeer.ticker] ?? null : null;

  const heatmapByTicker = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeGuidanceReliabilityHeatmap>> = {};
    for (const peer of peers) {
      map[peer.ticker] = computeGuidanceReliabilityHeatmap(
        peer,
        guidanceByTicker[peer.ticker] ?? null,
      );
    }
    return map;
  }, [peers, guidanceByTicker]);

  const activeHeatmap = activePeer ? heatmapByTicker[activePeer.ticker] ?? null : null;

  const activeDrift = useMemo(() => {
    if (!activePeer) return null;
    return computeGuidanceDriftSeries(
      activePeer,
      guidanceByTicker[activePeer.ticker] ?? null,
    );
  }, [activePeer, guidanceByTicker]);

  const entries: GuidancePeriodEntry[] = useMemo(() => {
    if (!activeGuidance) return [];
    return [...activeGuidance.entries].sort((a, b) =>
      a.periodEndDate.localeCompare(b.periodEndDate),
    );
  }, [activeGuidance]);

  const drivers: GuidanceDriverReference[] = activeGuidance?.drivers ?? [];

  // Build ordered unique "As-Of Quarter" columns for the Q1 -> Q4 Revision Trail Matrix tab
  const revisionMatrixColumns = useMemo(() => {
    const colOrder = new Map<string, string>();
    for (const entry of entries) {
      const revs = recomputeRevisionDirections(entry.revisions);
      for (const rev of revs) {
        const existingDate = colOrder.get(rev.asOfQuarter);
        if (!existingDate || rev.reportedDate < existingDate) {
          colOrder.set(rev.asOfQuarter, rev.reportedDate);
        }
      }
    }
    return Array.from(colOrder.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([quarter]) => quarter);
  }, [entries]);

  if (!activePeer) return null;

  const handleLogQuarterCell = (targetMetric: GuidanceMetric, targetQuarterLabel: string) => {
    setRangePrefill({
      metric: targetMetric,
      frequency: 'quarterly',
      periodLabel: targetQuarterLabel,
      valueType: GUIDANCE_METRIC_META[targetMetric].defaultValueType,
      nonce: Date.now(),
    });
    setShowAddDriverForm(false);
    setShowAddRangeForm(true);
  };

  const handleRangeSubmit = (peer: CompanyPeerData, input: NewGuidanceEntryInput) => {
    onAddGuidanceEntry(peer, input);
    setRangePrefill(null);
    setShowAddRangeForm(false);
    setActiveTab('ranges');
  };

  const handleDriverSubmit = (peer: CompanyPeerData, input: NewGuidanceDriverInput) => {
    onAddGuidanceDriver(peer, input);
    setShowAddDriverForm(false);
    setActiveTab('drivers');
  };

  const handleFileImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const { importedCount } = onImportGuidanceJson(text);
        setImportNotice({
          kind: 'success',
          message: `Imported guidance records for ${importedCount} ${
            importedCount === 1 ? 'company' : 'companies'
          } into local storage.`,
        });
      } catch (err) {
        setImportNotice({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Unable to parse imported JSON file.',
        });
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const metCount =
    (activeCredibility?.beatCount ?? 0) + (activeCredibility?.inRangeCount ?? 0);
  const evalCount = activeCredibility?.evaluatedCount ?? 0;

  return (
    <section
      id="guidance"
      aria-label="Management guidance range tracker and revision workbench"
      className="space-y-4 scroll-mt-28"
    >
      {/* Section Header */}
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
                ? `Collapsed · ${peers.length} ${peers.length === 1 ? 'peer' : 'peers'} (${
                    Object.keys(guidanceByTicker).filter((t) =>
                      peers.some((p) => p.ticker === t && (guidanceByTicker[t]?.entries.length ?? 0) > 0),
                    ).length
                  } guided)`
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
              onClick={() => setOverviewMode('cards')}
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
              onClick={() => setOverviewMode('scorecard')}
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

      {!isCollapsed && (
        <>
          {overviewMode === 'scorecard' ? (
            <GuidanceScorecardMatrix
              peers={peers}
              guidanceByTicker={guidanceByTicker}
              focalTicker={activePeer.ticker}
              onFocusPeer={onFocusPeer}
              onOpenGuidanceTrail={onOpenGuidanceTrail}
            />
          ) : (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              role="tablist"
              aria-label="Select company guidance card"
              data-testid="peer-guidance-cards-grid"
            >
              {peers.map((peer, idx) => {
                const heatmap = heatmapByTicker[peer.ticker];
                const entryCount = guidanceByTicker[peer.ticker]?.entries.length ?? 0;
                return (
                  <PeerGuidanceSummaryCard
                    key={peer.ticker}
                    peer={peer}
                    peerColor={getPeerColor(idx, isDark)}
                    entryCount={entryCount}
                    heatmap={heatmap}
                    isSelected={peer.ticker === activePeer.ticker}
                    onSelect={() => onFocusPeer(peer.ticker)}
                  />
                );
              })}
            </div>
          )}

          {/* Main Workbench Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
        {/* Top Action & Credibility Strip */}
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

            {onLoadSnapshots && (
              <button
                type="button"
                onClick={() => {
                  const next = !showSnapshotsPanel;
                  setShowSnapshotsPanel(next);
                  if (next) onLoadSnapshots(activePeer.ticker);
                }}
                data-testid="guidance-snapshots-btn"
                title="View archived prior AI guidance snapshots saved before AI refetches"
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  showSnapshotsPanel
                    ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-950'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  AI Snapshots{archivedSnapshots.length > 0 ? ` (${archivedSnapshots.length})` : ''}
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
              onClick={() => {
                setShowAddDriverForm(false);
                setShowAddRangeForm((v) => !v);
              }}
              className="inline-flex items-center gap-1 h-8 px-3 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Range</span>
            </button>

            <button
              type="button"
              data-testid="add-guidance-driver-btn"
              onClick={() => {
                setShowAddRangeForm(false);
                setShowAddDriverForm((v) => !v);
              }}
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
                onClick={() => {
                  if (exportingPdf) return;
                  setExportingPdf(true);
                  setImportNotice(null);
                  void (async () => {
                    try {
                      if (onExportGuidancePdf) {
                        const result = await onExportGuidancePdf(activePeer);
                        const fileLabel = result?.filename
                          ? ` (${result.filename})`
                          : '';
                        setImportNotice({
                          kind: 'success',
                          message: `Exported structured guidance & revision history PDF for ${activePeer.ticker}${fileLabel}.`,
                        });
                      } else {
                        const { exportGuidanceToPdf } = await import('../utils/guidancePdfExport.ts');
                        const filename = exportGuidanceToPdf({
                          peer: activePeer,
                          guidance: activeGuidance,
                          credibility: activeCredibility,
                          archivedSnapshots,
                        });
                        setImportNotice({
                          kind: 'success',
                          message: `Exported structured guidance & revision history PDF for ${activePeer.ticker} (${filename}).`,
                        });
                      }
                    } catch (err) {
                      setImportNotice({
                        kind: 'error',
                        message:
                          err instanceof Error
                            ? err.message
                            : 'Failed to generate guidance PDF report.',
                      });
                    } finally {
                      setExportingPdf(false);
                    }
                  })();
                }}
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
                onChange={handleFileImport}
                className="hidden"
                aria-label="Import guidance JSON file"
              />
            </div>
          </div>
        </div>

        {/* Collapsible Archived AI Guidance Snapshots Drawer */}
        {showSnapshotsPanel && (
          <GuidanceSnapshotsPanel
            ticker={activePeer.ticker}
            archivedSnapshots={archivedSnapshots}
            isAdmin={isAdmin}
            onRestoreSnapshot={onRestoreSnapshot}
          />
        )}

        {/* 4-Quarter Guidance Reliability Heatmap */}
        {activeHeatmap && (
          <GuidanceReliabilityHeatmap
            ticker={activePeer.ticker}
            heatmap={activeHeatmap}
            onOpenTrail={(entryId) => onOpenGuidanceTrail(activePeer.ticker, entryId)}
            onLogQuarterCell={handleLogQuarterCell}
          />
        )}

        {/* 4-Quarter Guidance Drift Line Chart (Actual vs Midpoint % Delta) */}
        {activeDrift && (
          <GuidanceDriftChart
            ticker={activePeer.ticker}
            drift={activeDrift}
            onLogQuarterCell={handleLogQuarterCell}
          />
        )}

        {/* Inline Error / Import Feedback */}
        {errorMsg && (
          <div
            role="alert"
            className="mx-5 mt-4 p-3 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <span className="leading-relaxed">{errorMsg}</span>
            <button
              type="button"
              data-testid="error-open-llm-prompt-btn"
              onClick={() => onOpenExternalPrompt(activePeer.ticker, errorMsg)}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-red-300 dark:border-red-800 hover:bg-red-100/50 dark:hover:bg-red-950/60 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <FileCode2 className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span>Open LLM Prompt &amp; Import</span>
            </button>
          </div>
        )}

        {(importNotice || externalNotice) && (
          <div
            role="status"
            data-testid="guidance-import-notice"
            className={`mx-5 mt-4 p-3 text-xs rounded-md flex items-center justify-between gap-2 border ${
              (importNotice ?? externalNotice)!.kind === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/80 text-red-800 dark:text-red-300'
            }`}
          >
            <span>{(importNotice ?? externalNotice)!.message}</span>
            <button
              type="button"
              onClick={() => {
                setImportNotice(null);
                onDismissExternalNotice?.();
              }}
              aria-label="Dismiss message"
              className="p-0.5 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Inline Add Guidance Range Form */}
        {showAddRangeForm && (
          <GuidanceEntryForm
            activePeer={activePeer}
            drivers={drivers}
            periodSuggestions={periodSuggestions}
            prefill={rangePrefill}
            onSubmit={handleRangeSubmit}
            onClose={() => {
              setShowAddRangeForm(false);
              setRangePrefill(null);
            }}
          />
        )}

        {/* Inline Add Unit Driver Form */}
        {showAddDriverForm && (
          <GuidanceDriverForm
            activePeer={activePeer}
            onSubmit={handleDriverSubmit}
            onClose={() => setShowAddDriverForm(false)}
          />
        )}

        {/* Workbench Tabs */}
        <div
          className="px-5 pt-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto"
          role="tablist"
          aria-label="Guidance workbench views"
        >
          {(
            [
              { key: 'ranges', label: `Ranges & Promise vs. Delivery (${entries.length})` },
              { key: 'drivers', label: `Unit Drivers & Attribution (${drivers.length})` },
              { key: 'revisions', label: `Q1→Q4 Revision Trail Matrix` },
            ] as { key: WorkbenchTab; label: string }[]
          ).map((tab) => {
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                data-testid={`guidance-tab-${tab.key}`}
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.key)}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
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

        {/* TAB 1: Ranges & Promise vs. Delivery */}
        {activeTab === 'ranges' && (() => {
          const directCount = entries.filter(
            (e) => (e.guidanceBasis ?? 'direct') === 'direct',
          ).length;
          const estimatedCount = entries.filter(
            (e) => e.guidanceBasis === 'estimated',
          ).length;
          const filteredEntries =
            basisFilter === 'all'
              ? entries
              : entries.filter((e) => (e.guidanceBasis ?? 'direct') === basisFilter);

          return (
            <div className="overflow-x-auto screener-scroll">
              {entries.length === 0 ? (
                <div className="px-5 py-8 text-center space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                    No structured guidance ranges recorded for <strong className="font-mono text-slate-900 dark:text-slate-100">{activePeer.ticker}</strong> yet.
                    Click <strong className="text-slate-900 dark:text-slate-100">Search Guidance</strong> to scan recent earnings calls, quarterly/annual reports, investor presentations, and business updates,
                    or click <strong className="text-slate-900 dark:text-slate-100">+ Add Range</strong> to record past 4Q &amp; forward up-to-3Y targets across 10 fundamental metrics.
                  </p>
                </div>
              ) : (
                <>
                  {/* Lightweight Basis Filter Bar */}
                  <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/40 dark:bg-slate-800/30">
                    <div
                      className="inline-flex items-center p-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                      role="group"
                      aria-label="Filter ranges by guidance basis"
                    >
                      {(
                        [
                          { key: 'all', label: `All (${entries.length})` },
                          { key: 'direct', label: `Direct (${directCount})` },
                          { key: 'estimated', label: `Estimated (${estimatedCount})` },
                        ] as { key: BasisFilter; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          data-testid={`basis-filter-${opt.key}`}
                          aria-pressed={basisFilter === opt.key}
                          onClick={() => setBasisFilter(opt.key)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                            basisFilter === opt.key
                              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Showing {filteredEntries.length} of {entries.length} recorded targets
                    </span>
                  </div>

                  {filteredEntries.length === 0 ? (
                    <div className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No {basisFilter} guidance ranges recorded for {activePeer.ticker}.
                    </div>
                  ) : (
                    <table className="w-full text-xs border-collapse" data-testid="guidance-ranges-table">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                          <th scope="col" className="py-2.5 pl-5 pr-3 text-left font-semibold whitespace-nowrap">
                            Period &amp; Basis
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                            Parameter
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-left font-semibold">
                            Phrasing &amp; Derivation
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                            Low / Mid / High
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                            Actual
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                            Verdict
                          </th>
                          <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                            Revision &amp; Attribution
                          </th>
                          <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold whitespace-nowrap">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredEntries.map((entry) => {
                          const evalRes = evaluateEntryPromiseVsDelivery(activePeer, entry, entries);
                          const vInfo = verdictDisplay(evalRes.verdict);
                          const orderedRevs = recomputeRevisionDirections(entry.revisions);
                          const latestRev = orderedRevs[orderedRevs.length - 1] ?? null;
                          const dInfo = directionDisplay(
                            latestRev?.direction ?? 'initial',
                            entry.metric,
                          );
                          const isEstimated = entry.guidanceBasis === 'estimated';
                          const speakerDisplay = latestRev
                            ? formatSpeakerAttribution(
                                latestRev.speaker,
                                latestRev.speakerName,
                                latestRev.speakerDesignation,
                              )
                            : null;

                          return (
                            <tr key={entry.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                              <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {entry.periodLabel}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                  {entry.isHistorical ? 'Historical' : 'Forward'} · {entry.frequency} ·{' '}
                                  <span
                                    className={
                                      isEstimated
                                        ? 'font-sans font-semibold text-amber-700 dark:text-amber-400'
                                        : 'font-sans text-slate-500 dark:text-slate-400'
                                    }
                                  >
                                    {isEstimated ? 'Estimated' : 'Direct'}
                                  </span>
                                  {' · '}
                                  <span
                                    className={
                                      entry.origin === 'manual'
                                        ? 'font-sans font-semibold text-emerald-700 dark:text-emerald-400'
                                        : entry.origin === 'document'
                                          ? 'font-sans font-semibold text-blue-700 dark:text-blue-400'
                                          : 'font-sans text-slate-400 dark:text-slate-500'
                                    }
                                    title={
                                      entry.origin === 'manual' || entry.origin === 'document'
                                        ? 'Preserved automatically during AI guidance refetches'
                                        : 'AI web-extracted entry (archived & refreshed on AI refetch)'
                                    }
                                  >
                                    {entry.origin === 'manual'
                                      ? 'Manual'
                                      : entry.origin === 'document'
                                        ? 'Doc'
                                        : 'AI'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                                {getGuidanceMetricLabel(entry.metric)}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-[260px]">
                                {entry.currentRange.rawPhrase ? (
                                  <div className="italic">“{entry.currentRange.rawPhrase}”</div>
                                ) : (
                                  <div className="text-slate-400 dark:text-slate-600">—</div>
                                )}
                                {entry.derivationBasis && (
                                  <div
                                    className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 leading-snug line-clamp-2"
                                    title={entry.derivationBasis}
                                  >
                                    Basis: {entry.derivationBasis}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                <span className="text-amber-800 dark:text-amber-400">
                                  {formatRangeVal(entry.currentRange.low, entry.valueType)}
                                </span>
                                <span className="text-slate-400 dark:text-slate-600"> / </span>
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                  {formatRangeVal(entry.currentRange.mid, entry.valueType)}
                                </span>
                                <span className="text-slate-400 dark:text-slate-600"> / </span>
                                <span className="text-emerald-800 dark:text-emerald-400">
                                  {formatRangeVal(entry.currentRange.high, entry.valueType)}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                {evalRes.actual !== null
                                  ? formatActualVal(evalRes.actual, entry.metric)
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className={`font-semibold ${vInfo.className}`}>
                                  {vInfo.text}
                                </span>
                                {evalRes.variancePct !== null && (
                                  <span className="ml-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                    ({formatPercent(evalRes.variancePct, 1, true)})
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div>
                                  <span className={`font-semibold ${dInfo.className}`}>
                                    {dInfo.text}
                                  </span>
                                  {latestRev && (
                                    <span className="ml-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                      · {latestRev.asOfQuarter}
                                      {orderedRevs.length > 1 ? ` (${orderedRevs.length})` : ''}
                                    </span>
                                  )}
                                </div>
                                {latestRev && (
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[210px]">
                                    {speakerDisplay} · {getGuidanceSourceLabel(latestRev.sourceType)}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    data-testid={`open-trail-${entry.periodLabel}`}
                                    onClick={() => onOpenGuidanceTrail(activePeer.ticker, entry.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded transition-colors cursor-pointer"
                                  >
                                    <History className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Trail</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteGuidanceEntry(activePeer.ticker, entry.id)}
                                    aria-label={`Delete ${entry.periodLabel} ${entry.metric} guidance`}
                                    className="p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </div>
          );
        })()}

        {/* TAB 2: Unit Drivers & Attribution */}
        {activeTab === 'drivers' && (
          <div className="overflow-x-auto screener-scroll">
            {drivers.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-2">
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
                  No operational unit drivers recorded for <strong className="font-mono text-slate-900 dark:text-slate-100">{activePeer.ticker}</strong> yet.
                  Add drivers such as Store Additions, SSSG %, Capex &amp; Asset Turn, Order Book, Deal TCV, or NIM % with speaker and source attribution.
                </p>
              </div>
            ) : (
              <table className="w-full text-xs border-collapse" data-testid="guidance-drivers-table">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <th scope="col" className="py-2.5 pl-5 pr-3 text-left font-semibold whitespace-nowrap">
                      Sector
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                      Unit Driver &amp; Guided Range
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                      Impacts
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-left font-semibold">
                      Derivation Logic
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                      Who / Source / Date
                    </th>
                    <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold whitespace-nowrap">
                      Remove
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {drivers.map((drv) => (
                    <tr key={drv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-2.5 pl-5 pr-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {SECTOR_LABELS[drv.sectorType]}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{drv.driverName}</div>
                        <div className="font-mono text-[11px] text-blue-800 dark:text-blue-400 mt-0.5">
                          {drv.guidedRangeText}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {drv.targetMetrics.map((m) => getGuidanceMetricShortLabel(m)).join(' · ')}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-[300px] leading-relaxed">
                        {drv.derivationNote}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {formatSpeakerAttribution(
                            drv.speaker,
                            drv.speakerName,
                            drv.speakerDesignation,
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span>{getGuidanceSourceLabel(drv.sourceType)}</span>
                          <span>·</span>
                          <span className="font-mono">{drv.sourceDate}</span>
                          {drv.sourceUrl && (
                            <a
                              href={drv.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <span>Link</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteGuidanceDriver(activePeer.ticker, drv.id)}
                          aria-label={`Delete unit driver ${drv.driverName}`}
                          className="p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 3: Q1 -> Q4 Revision Trail Matrix */}
        {activeTab === 'revisions' && (
          <GuidanceRevisionMatrixTab
            ticker={activePeer.ticker}
            entries={entries}
            revisionMatrixColumns={revisionMatrixColumns}
            onOpenGuidanceTrail={onOpenGuidanceTrail}
          />
        )}

        {/* Grounded Commentary & Source Citations Footer */}
        {activeGuidance && (activeGuidance.statements.length > 0 || activeGuidance.sources.length > 0) && (
          <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-2">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Management Commentary &amp; Grounded Sources · {activeGuidance.sourceSummary}
            </div>
            {activeGuidance.statements.length > 0 && (
              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {activeGuidance.statements.map((stmt, sIdx) => (
                  <li key={sIdx} className="leading-relaxed">
                    {stmt}
                  </li>
                ))}
              </ul>
            )}
            {activeGuidance.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                {activeGuidance.sources.map((src, cIdx) => (
                  <a
                    key={cIdx}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline max-w-[260px] truncate"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{src.title}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
        </>
      )}
    </section>
  );
}
