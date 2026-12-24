import { useMemo, type Dispatch, type SetStateAction } from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  MetricKey,
  SavedChartLayout,
  StudySectionId,
  TimeframeRange,
} from '../types/financial.ts';
import { EXTRA_PANE_DEFAULTS } from '../utils/appWorkspaceHelpers.ts';
import { useChartLayoutActions } from './useChartLayoutActions.ts';

interface UseChartPaneActionsParams {
  peers: CompanyPeerData[];
  panes: ChartPaneConfig[];
  defaultPanesForBasket: ChartPaneConfig[];
  availableMetrics: Array<{ key: MetricKey }>;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  soloTicker: string | null;
  setFocalTicker: Dispatch<SetStateAction<string | null>>;
  setSoloTicker: Dispatch<SetStateAction<string | null>>;
  setFairComparison: Dispatch<SetStateAction<boolean>>;
  setMultiYAxis: Dispatch<SetStateAction<boolean>>;
  setHiddenTickers: Dispatch<SetStateAction<Set<string>>>;
  setPanes: Dispatch<SetStateAction<ChartPaneConfig[]>>;
  setHasCustomizedPanes: Dispatch<SetStateAction<boolean>>;
  setCustomMetrics: Dispatch<SetStateAction<CustomFormulaMetric[]>>;
  setSavedLayouts: Dispatch<SetStateAction<SavedChartLayout[]>>;
  setTimeframe: Dispatch<SetStateAction<TimeframeRange>>;
  setCollapsedSections: Dispatch<SetStateAction<Partial<Record<StudySectionId, boolean>>>>;
}

export function useChartPaneActions({
  peers,
  panes,
  defaultPanesForBasket,
  availableMetrics,
  timeframe,
  fairComparison,
  multiYAxis,
  soloTicker,
  setFocalTicker,
  setSoloTicker,
  setFairComparison,
  setMultiYAxis,
  setHiddenTickers,
  setPanes,
  setHasCustomizedPanes,
  setCustomMetrics,
  setSavedLayouts,
  setTimeframe,
  setCollapsedSections,
}: UseChartPaneActionsParams) {
  const handleFocusPeer = (ticker: string) => {
    setFocalTicker(ticker);
    if (soloTicker !== null && peers.length > 1) {
      setSoloTicker(ticker);
    }
  };

  const handleSelectSolo = (ticker: string | null) => {
    if (!ticker || peers.length <= 1) {
      setSoloTicker(null);
      return;
    }
    setSoloTicker(ticker);
    setFocalTicker(ticker);
  };

  const handleToggleFairComparison = () => {
    setFairComparison((prev) => {
      const next = !prev;
      if (next) setMultiYAxis(false);
      return next;
    });
  };

  const handleToggleMultiYAxis = () => {
    setMultiYAxis((prev) => {
      const next = !prev;
      if (next) setFairComparison(false);
      return next;
    });
  };

  const handleTogglePeerVisibility = (ticker: string) => {
    if (soloTicker !== null) {
      // In Solo mode, clicking another peer switches Solo directly to that stock
      if (soloTicker !== ticker) {
        setSoloTicker(ticker);
        setFocalTicker(ticker);
      }
      return;
    }
    setHiddenTickers((prev) => {
      const copy = new Set(prev);
      if (copy.has(ticker)) {
        copy.delete(ticker);
      } else if (copy.size < peers.length - 1) {
        copy.add(ticker);
      }
      return copy;
    });
  };

  const handlePaneMetricChange = (paneId: string, metric: MetricKey) => {
    setHasCustomizedPanes(true);
    setPanes((prev) => prev.map((p) => (p.id === paneId ? { ...p, metric } : p)));
  };

  const handleAddPane = () => {
    setHasCustomizedPanes(true);
    setPanes((prev) => {
      const validKeys = new Set(availableMetrics.map((m) => m.key));
      const used = new Set(prev.map((p) => p.metric));
      const candidates = EXTRA_PANE_DEFAULTS.filter((m) => validKeys.size === 0 || validKeys.has(m));
      const pool = candidates.length > 0 ? candidates : availableMetrics.map((m) => m.key);
      const nextMetric =
        pool.find((m) => !used.has(m)) ??
        availableMetrics.find((m) => !used.has(m.key))?.key ??
        pool[prev.length % Math.max(1, pool.length)] ??
        'q_sales';
      return [...prev, { id: `pane-${Date.now()}-${prev.length}`, metric: nextMetric }];
    });
  };

  const handleRemovePane = (paneId: string) => {
    setHasCustomizedPanes(true);
    setPanes((prev) => (prev.length <= 2 ? prev : prev.filter((p) => p.id !== paneId)));
  };

  const handleMovePane = (paneId: string, direction: 'up' | 'down') => {
    setHasCustomizedPanes(true);
    setPanes((prev) => {
      const idx = prev.findIndex((p) => p.id === paneId);
      if (idx < 0) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleReorderPanes = (fromIdx: number, toIdx: number) => {
    setHasCustomizedPanes(true);
    setPanes((prev) => {
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleResetDefaultPanes = () => {
    setHasCustomizedPanes(false);
    setPanes(defaultPanesForBasket.map((p) => ({ ...p })));
  };

  const {
    handleSaveCustomMetric,
    handleDeleteCustomMetric,
    handleSaveLayout,
    handleApplyLayout,
    handleDeleteLayout,
    handleToggleSectionCollapse,
    handleExpandAllSections,
    handleCollapseAllSections,
  } = useChartLayoutActions({
    panes,
    availableMetrics,
    timeframe,
    fairComparison,
    multiYAxis,
    setFairComparison,
    setMultiYAxis,
    setPanes,
    setHasCustomizedPanes,
    setCustomMetrics,
    setSavedLayouts,
    setTimeframe,
    setCollapsedSections,
  });

  const handleAddPaneWithMetric = (metric: MetricKey) => {
    setHasCustomizedPanes(true);
    setPanes((prev) => [...prev, { id: `pane-${Date.now()}-${prev.length}`, metric }]);
  };

  const isDefaultPanes = useMemo(
    () =>
      panes.length === defaultPanesForBasket.length &&
      panes.every((p, idx) => p.metric === defaultPanesForBasket[idx]?.metric),
    [panes, defaultPanesForBasket],
  );

  return {
    handleFocusPeer,
    handleSelectSolo,
    handleToggleFairComparison,
    handleToggleMultiYAxis,
    handleTogglePeerVisibility,
    handlePaneMetricChange,
    handleAddPane,
    handleRemovePane,
    handleMovePane,
    handleReorderPanes,
    handleResetDefaultPanes,
    handleSaveCustomMetric,
    handleDeleteCustomMetric,
    handleAddPaneWithMetric,
    handleSaveLayout,
    handleApplyLayout,
    handleDeleteLayout,
    handleToggleSectionCollapse,
    handleExpandAllSections,
    handleCollapseAllSections,
    isDefaultPanes,
  };
}
