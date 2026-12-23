import { useCallback, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  GuidanceMetric,
  GuidancePeriodEntry,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  GUIDANCE_METRIC_META,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
  recomputeRevisionDirections,
} from '../utils/guidance.ts';
import { parsePeriodEndMs } from '../utils/valuation.ts';
import type { GuidanceEntryPrefill } from '../components/guidance/GuidanceEntryForm.tsx';
import type {
  NewGuidanceDriverInput,
  NewGuidanceEntryInput,
} from '../components/GuidanceSection.tsx';
import type { GuidanceOverviewMode } from '../components/guidance/GuidanceHeaderBar.tsx';
import type { GuidanceBasisFilter } from '../components/guidance/GuidanceRangesTableTab.tsx';

export type GuidanceWorkbenchTab = 'ranges' | 'drivers' | 'revisions';

interface UseGuidanceSectionStateParams {
  peers: CompanyPeerData[];
  activePeer: CompanyPeerData | null;
  guidanceByTicker: Record<string, ManagementGuidance>;
  activeGuidance: ManagementGuidance | null;
  activeCredibility: GuidanceCredibilitySummary | null;
  archivedSnapshots: GuidanceArchiveSnapshot[];
  onAddGuidanceEntry: (peer: CompanyPeerData, input: NewGuidanceEntryInput) => void;
  onAddGuidanceDriver: (peer: CompanyPeerData, input: NewGuidanceDriverInput) => void;
  onExportGuidancePdf?: (
    peer: CompanyPeerData,
  ) => Promise<{ filename: string; snapshotCount: number } | void> | void;
  onImportGuidanceJson: (rawJsonText: string) => { importedCount: number };
  onLoadSnapshots?: (ticker: string) => void;
}

export function useGuidanceSectionState({
  peers,
  activePeer,
  guidanceByTicker,
  activeGuidance,
  activeCredibility,
  archivedSnapshots,
  onAddGuidanceEntry,
  onAddGuidanceDriver,
  onExportGuidancePdf,
  onImportGuidanceJson,
  onLoadSnapshots,
}: UseGuidanceSectionStateParams) {
  const [overviewMode, setOverviewMode] = useState<GuidanceOverviewMode>('cards');
  const [activeTab, setActiveTab] = useState<GuidanceWorkbenchTab>('ranges');
  const [basisFilter, setBasisFilter] = useState<GuidanceBasisFilter>('all');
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
    return computeGuidanceDriftSeries(activePeer, guidanceByTicker[activePeer.ticker] ?? null);
  }, [activePeer, guidanceByTicker]);

  const entries: GuidancePeriodEntry[] = useMemo(() => {
    if (!activeGuidance) return [];
    return [...activeGuidance.entries].sort((a, b) =>
      a.periodEndDate.localeCompare(b.periodEndDate),
    );
  }, [activeGuidance]);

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

  const handleLogQuarterCell = useCallback(
    (targetMetric: GuidanceMetric, targetQuarterLabel: string) => {
      setRangePrefill({
        metric: targetMetric,
        frequency: 'quarterly',
        periodLabel: targetQuarterLabel,
        valueType: GUIDANCE_METRIC_META[targetMetric].defaultValueType,
        nonce: Date.now(),
      });
      setShowAddDriverForm(false);
      setShowAddRangeForm(true);
    },
    [],
  );

  const handleRangeSubmit = useCallback(
    (peer: CompanyPeerData, input: NewGuidanceEntryInput) => {
      onAddGuidanceEntry(peer, input);
      setRangePrefill(null);
      setShowAddRangeForm(false);
      setActiveTab('ranges');
    },
    [onAddGuidanceEntry],
  );

  const handleDriverSubmit = useCallback(
    (peer: CompanyPeerData, input: NewGuidanceDriverInput) => {
      onAddGuidanceDriver(peer, input);
      setShowAddDriverForm(false);
      setActiveTab('drivers');
    },
    [onAddGuidanceDriver],
  );

  const handleFileImport = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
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
    },
    [onImportGuidanceJson],
  );

  const handleToggleSnapshotsPanel = useCallback(() => {
    if (!activePeer || !onLoadSnapshots) return;
    setShowSnapshotsPanel((prev) => {
      const next = !prev;
      if (next) onLoadSnapshots(activePeer.ticker);
      return next;
    });
  }, [activePeer, onLoadSnapshots]);

  const handleToggleAddRangeForm = useCallback(() => {
    setShowAddDriverForm(false);
    setShowAddRangeForm((v) => !v);
  }, []);

  const handleToggleAddDriverForm = useCallback(() => {
    setShowAddRangeForm(false);
    setShowAddDriverForm((v) => !v);
  }, []);

  const handleExportPdf = useCallback(() => {
    if (!activePeer || exportingPdf) return;
    setExportingPdf(true);
    setImportNotice(null);
    void (async () => {
      try {
        if (onExportGuidancePdf) {
          const result = await onExportGuidancePdf(activePeer);
          const fileLabel = result?.filename ? ` (${result.filename})` : '';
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
            err instanceof Error ? err.message : 'Failed to generate guidance PDF report.',
        });
      } finally {
        setExportingPdf(false);
      }
    })();
  }, [
    activePeer,
    exportingPdf,
    onExportGuidancePdf,
    activeGuidance,
    activeCredibility,
    archivedSnapshots,
  ]);

  return {
    overviewMode,
    setOverviewMode,
    activeTab,
    setActiveTab,
    basisFilter,
    setBasisFilter,
    showAddRangeForm,
    setShowAddRangeForm,
    showAddDriverForm,
    setShowAddDriverForm,
    showSnapshotsPanel,
    exportingPdf,
    importNotice,
    setImportNotice,
    fileInputRef,
    rangePrefill,
    setRangePrefill,
    periodSuggestions,
    heatmapByTicker,
    activeHeatmap,
    activeDrift,
    entries,
    revisionMatrixColumns,
    handleLogQuarterCell,
    handleRangeSubmit,
    handleDriverSubmit,
    handleFileImport,
    handleToggleSnapshotsPanel,
    handleToggleAddRangeForm,
    handleToggleAddDriverForm,
    handleExportPdf,
  };
}
