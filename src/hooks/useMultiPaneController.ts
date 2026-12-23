import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  ManagementGuidance,
  MetricKey,
  TimeframeRange,
} from '../types/financial.ts';
import {
  loadShowChartEvents,
  saveShowChartEvents,
} from '../utils/valuationScenarios.ts';
import { useChartVerticalZoom } from './useChartVerticalZoom.ts';
import { useMultiPaneData } from './useMultiPaneData.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface UseMultiPaneControllerParams {
  peers: CompanyPeerData[];
  panes: ChartPaneConfig[];
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagDays: number;
  focalTicker: string | null;
  soloTicker: string | null;
  hiddenTickers: Set<string>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  showGuidanceOverlay: boolean;
  customMetrics: CustomFormulaMetric[];
  onPaneMetricChange: (paneId: string, metric: MetricKey) => void;
  onRemovePane: (paneId: string) => void;
}

export function useMultiPaneController({
  peers,
  panes,
  timeframe,
  fairComparison,
  multiYAxis,
  reportingLagDays,
  focalTicker,
  soloTicker,
  hiddenTickers,
  guidanceByTicker,
  showGuidanceOverlay,
  customMetrics,
  onPaneMetricChange,
  onRemovePane,
}: UseMultiPaneControllerParams) {
  const { isDark } = useTheme();
  const {
    user,
    cloudResearchState,
    cloudResearchLoaded,
    patchUserResearchStateInCloud,
  } = useAuth();

  const [draggedPaneIdx, setDraggedPaneIdx] = useState<number | null>(null);
  const [dragOverPaneIdx, setDragOverPaneIdx] = useState<number | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showValuationBands, setShowValuationBands] = useState(true);
  const [showEvents, setShowEvents] = useState<boolean>(() => loadShowChartEvents());
  const appliedCloudEventsUidRef = useRef<string | null>(null);
  const eventsPatchTimerRef = useRef<number | null>(null);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  const verticalZoom = useChartVerticalZoom();

  useEffect(() => {
    if (!user) {
      appliedCloudEventsUidRef.current = null;
      return;
    }
    if (!cloudResearchLoaded || !cloudResearchState) return;
    if (appliedCloudEventsUidRef.current === user.uid) return;
    appliedCloudEventsUidRef.current = user.uid;
    setShowEvents(cloudResearchState.showChartEvents);
    saveShowChartEvents(cloudResearchState.showChartEvents);
  }, [user, cloudResearchLoaded, cloudResearchState]);

  useEffect(() => {
    return () => {
      if (eventsPatchTimerRef.current !== null) {
        window.clearTimeout(eventsPatchTimerRef.current);
      }
    };
  }, []);

  const hiddenTickersKey = useMemo(
    () => Array.from(hiddenTickers).sort().join(','),
    [hiddenTickers],
  );
  const transitionSignature = `${timeframe}|${soloTicker ?? ''}|${hiddenTickersKey}`;
  const lastTransitionSigRef = useRef<string>(transitionSignature);
  const lastTransitionTimerRef = useRef<number | null>(null);
  const [isPaneTransitioning, setIsPaneTransitioning] = useState(false);

  useEffect(() => {
    if (lastTransitionSigRef.current === transitionSignature) return;
    lastTransitionSigRef.current = transitionSignature;
    setIsPaneTransitioning(true);
    if (lastTransitionTimerRef.current !== null) {
      window.clearTimeout(lastTransitionTimerRef.current);
      lastTransitionTimerRef.current = null;
    }
    const raf = window.requestAnimationFrame(() => {
      const timer = window.setTimeout(() => {
        setIsPaneTransitioning(false);
        lastTransitionTimerRef.current = null;
      }, 170);
      lastTransitionTimerRef.current = timer;
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (lastTransitionTimerRef.current !== null) {
        window.clearTimeout(lastTransitionTimerRef.current);
        lastTransitionTimerRef.current = null;
      }
    };
  }, [transitionSignature]);

  const { resetPaneVerticalWindow } = verticalZoom;
  const handlePaneMetricChangeWithReset = useCallback(
    (paneId: string, nextMetric: MetricKey) => {
      resetPaneVerticalWindow(paneId);
      onPaneMetricChange(paneId, nextMetric);
    },
    [resetPaneVerticalWindow, onPaneMetricChange],
  );

  const handleRemovePaneWithReset = useCallback(
    (paneId: string) => {
      resetPaneVerticalWindow(paneId);
      onRemovePane(paneId);
    },
    [resetPaneVerticalWindow, onRemovePane],
  );

  const handleToggleEvents = () => {
    setShowEvents((prev) => {
      const next = !prev;
      saveShowChartEvents(next);
      if (user) {
        if (eventsPatchTimerRef.current !== null) {
          window.clearTimeout(eventsPatchTimerRef.current);
        }
        eventsPatchTimerRef.current = window.setTimeout(() => {
          void patchUserResearchStateInCloud({ showChartEvents: next });
        }, 1000);
      }
      return next;
    });
  };

  const paneData = useMultiPaneData({
    peers,
    panes,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagDays,
    focalTicker,
    soloTicker,
    hiddenTickers,
    guidanceByTicker,
    showGuidanceOverlay,
    customMetrics,
    isDark,
  });

  const handleExportPdf = () => {
    if (exportingPdf || peers.length === 0 || paneData.paneDatasets.length === 0) return;
    setExportingPdf(true);
    window.requestAnimationFrame(() => {
      void (async () => {
        try {
          const { exportChartsToPdf } = await import('../utils/pdfChartExport.ts');
          exportChartsToPdf({
            peers,
            visiblePeersWithIdx: paneData.visiblePeersWithIdx,
            paneDatasets: paneData.paneDatasets,
            availableMetricOptions: paneData.availableMetricOptions,
            timeline: paneData.fullMasterTimeline,
            zoomWindow: paneData.safeZoomWindow,
            timeframe,
            fairComparison: paneData.effectiveFairComparison,
            multiYAxis,
            reportingLagDays,
            showGuidanceOverlay,
            focalTicker,
            soloTicker: paneData.activeSoloTicker,
            hiddenTickers,
            lastHistoricalDate: paneData.lastHistoricalDate,
            hasForwardGuidance: Boolean(paneData.forwardEndMs),
          });
        } finally {
          setExportingPdf(false);
        }
      })();
    });
  };

  return {
    isDark,
    draggedPaneIdx,
    setDraggedPaneIdx,
    dragOverPaneIdx,
    setDragOverPaneIdx,
    exportingPdf,
    showValuationBands,
    setShowValuationBands,
    showEvents,
    isCustomModalOpen,
    setIsCustomModalOpen,
    isPaneTransitioning,
    verticalZoom,
    handlePaneMetricChangeWithReset,
    handleRemovePaneWithReset,
    handleToggleEvents,
    handleExportPdf,
    paneData,
  };
}
