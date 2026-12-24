import type { Dispatch, SetStateAction } from 'react';
import type {
  ChartPaneConfig,
  CustomFormulaMetric,
  MetricKey,
  SavedChartLayout,
  StudySectionId,
  TimeframeRange,
} from '../types/financial.ts';
import {
  saveChartLayoutsToStorage,
  saveCollapsedSectionsToStorage,
  saveCustomMetricsToStorage,
} from '../utils/chartEnhancements.ts';

interface UseChartLayoutActionsParams {
  panes: ChartPaneConfig[];
  availableMetrics: Array<{ key: MetricKey }>;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  setFairComparison: Dispatch<SetStateAction<boolean>>;
  setMultiYAxis: Dispatch<SetStateAction<boolean>>;
  setPanes: Dispatch<SetStateAction<ChartPaneConfig[]>>;
  setHasCustomizedPanes: Dispatch<SetStateAction<boolean>>;
  setCustomMetrics: Dispatch<SetStateAction<CustomFormulaMetric[]>>;
  setSavedLayouts: Dispatch<SetStateAction<SavedChartLayout[]>>;
  setTimeframe: Dispatch<SetStateAction<TimeframeRange>>;
  setCollapsedSections: Dispatch<SetStateAction<Partial<Record<StudySectionId, boolean>>>>;
}

export function useChartLayoutActions({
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
}: UseChartLayoutActionsParams) {
  const handleSaveCustomMetric = (metric: CustomFormulaMetric) => {
    setCustomMetrics((prev) => {
      const next = [...prev.filter((m) => m.key !== metric.key), metric];
      saveCustomMetricsToStorage(next);
      return next;
    });
  };

  const handleDeleteCustomMetric = (key: CustomFormulaMetric['key']) => {
    setCustomMetrics((prev) => {
      const next = prev.filter((m) => m.key !== key);
      saveCustomMetricsToStorage(next);
      return next;
    });
    setPanes((prev) =>
      prev.map((p, idx) =>
        p.metric === key ? { ...p, metric: idx === 0 ? 'stock_price' : 'q_sales' } : p,
      ),
    );
  };

  const handleSaveLayout = (name: string) => {
    const cleanName = name.trim().slice(0, 80);
    if (!cleanName || panes.length === 0) return;
    const layout: SavedChartLayout = {
      id: `layout-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      metrics: panes.map((p) => p.metric),
      timeframe,
      fairComparison,
      multiYAxis,
      updatedAt: new Date().toISOString(),
    };
    setSavedLayouts((prev) => {
      const next = [layout, ...prev.filter((l) => l.name.toLowerCase() !== cleanName.toLowerCase())];
      saveChartLayoutsToStorage(next);
      return next;
    });
  };

  const handleApplyLayout = (layout: SavedChartLayout) => {
    const validKeys = new Set(availableMetrics.map((m) => m.key));
    const filteredMetrics =
      validKeys.size > 0
        ? layout.metrics.filter((m) => validKeys.has(m))
        : [...layout.metrics];
    const targetMetrics: MetricKey[] =
      filteredMetrics.length >= 2 ? filteredMetrics : ['stock_price', 'val_q_pe', 'q_sales'];

    setHasCustomizedPanes(true);
    setPanes(
      targetMetrics.map((metric, idx) => ({
        id: `pane-layout-${Date.now()}-${idx}`,
        metric,
      })),
    );
    if (layout.timeframe) setTimeframe(layout.timeframe);
    if (typeof layout.fairComparison === 'boolean') setFairComparison(layout.fairComparison);
    if (typeof layout.multiYAxis === 'boolean') setMultiYAxis(layout.multiYAxis);
  };

  const handleDeleteLayout = (id: string) => {
    setSavedLayouts((prev) => {
      const next = prev.filter((l) => l.id !== id);
      saveChartLayoutsToStorage(next);
      return next;
    });
  };

  const handleToggleSectionCollapse = (sectionId: StudySectionId) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [sectionId]: !prev[sectionId] };
      saveCollapsedSectionsToStorage(next);
      return next;
    });
  };

  const handleExpandAllSections = () => {
    const next: Partial<Record<StudySectionId, boolean>> = {};
    setCollapsedSections(next);
    saveCollapsedSectionsToStorage(next);
  };

  const handleCollapseAllSections = () => {
    const next: Partial<Record<StudySectionId, boolean>> = {
      charts: true,
      comparison: true,
      guidance: true,
      financials: true,
    };
    setCollapsedSections(next);
    saveCollapsedSectionsToStorage(next);
  };

  return {
    handleSaveCustomMetric,
    handleDeleteCustomMetric,
    handleSaveLayout,
    handleApplyLayout,
    handleDeleteLayout,
    handleToggleSectionCollapse,
    handleExpandAllSections,
    handleCollapseAllSections,
  };
}
