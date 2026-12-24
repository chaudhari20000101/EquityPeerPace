import { useAppKeyboardShortcuts } from './useAppKeyboardShortcuts.ts';
import { useChartPaneActions } from './useChartPaneActions.ts';
import { useGuidanceCrudHandlers } from './useGuidanceCrudHandlers.ts';
import { useStudyUrlSync } from './useStudyUrlSync.ts';
import type { useAppWorkspaceState } from './useAppWorkspaceState.ts';
import type { useAppUiState } from './useAppUiState.ts';
import type { useAppWorkspaceDerived } from './useAppWorkspaceDerived.ts';
import type { useAppNavigation } from './useAppNavigation.ts';
import type { useAppBasketActions } from './useAppBasketActions.ts';

interface UseAppSecondaryActionsParams {
  ws: ReturnType<typeof useAppWorkspaceState>;
  ui: ReturnType<typeof useAppUiState>;
  derived: ReturnType<typeof useAppWorkspaceDerived>;
  nav: ReturnType<typeof useAppNavigation>;
  basket: ReturnType<typeof useAppBasketActions>;
}

export function useAppSecondaryActions({
  ws,
  ui,
  derived,
  nav,
  basket,
}: UseAppSecondaryActionsParams) {
  useStudyUrlSync({
    tickers: ws.tickers,
    focalTicker: ws.focalTicker,
    isLauncherOpen: ui.isLauncherOpen,
    isNotesHubOpen: ui.isNotesHubOpen,
    isScreenerOpen: ui.isScreenerOpen,
    activePeerMatrixTab: ui.activePeerMatrixTab,
    timeframe: ws.timeframe,
    fairComparison: ws.fairComparison,
    multiYAxis: ws.multiYAxis,
    reportingLagEnabled: ws.reportingLagEnabled,
    screenerMode: ui.screenerMode,
    setTimeframe: ws.setTimeframe,
    setFairComparison: ws.setFairComparison,
    setMultiYAxis: ws.setMultiYAxis,
    setReportingLagEnabled: ws.setReportingLagEnabled,
    setScreenerMode: ui.setScreenerMode,
    setActivePeerMatrixTab: ui.setActivePeerMatrixTab,
    setRequestedPeerMatrixTab: ui.setRequestedPeerMatrixTab,
    handleOpenStudyList: basket.handleOpenStudyList,
    handleOpenNotesHub: nav.handleOpenNotesHub,
    handleOpenScreener: nav.handleOpenScreener,
  });

  useAppKeyboardShortcuts({
    peersRef: ws.peersRef,
    isDocsOpen: ui.isDocsOpen,
    isShortcutsOpen: ui.isShortcutsOpen,
    setIsShortcutsOpen: ui.setIsShortcutsOpen,
    handleNavigateToSection: nav.handleNavigateToSection,
  });

  const chartActions = useChartPaneActions({
    peers: ws.peers,
    panes: ws.panes,
    defaultPanesForBasket: derived.defaultPanesForBasket,
    availableMetrics: derived.availableMetrics,
    timeframe: ws.timeframe,
    fairComparison: ws.fairComparison,
    multiYAxis: ws.multiYAxis,
    soloTicker: ws.soloTicker,
    setFocalTicker: ws.setFocalTicker,
    setSoloTicker: ws.setSoloTicker,
    setFairComparison: ws.setFairComparison,
    setMultiYAxis: ws.setMultiYAxis,
    setHiddenTickers: ws.setHiddenTickers,
    setPanes: ws.setPanes,
    setHasCustomizedPanes: ws.setHasCustomizedPanes,
    setCustomMetrics: ws.setCustomMetrics,
    setSavedLayouts: ws.setSavedLayouts,
    setTimeframe: ws.setTimeframe,
    setCollapsedSections: ws.setCollapsedSections,
  });

  const guidanceCrud = useGuidanceCrudHandlers({
    peers: ws.peers,
    focalTicker: ws.focalTicker,
    guidanceByTicker: ws.guidanceByTicker,
    activeTrailSelection: ui.activeTrailSelection,
    setActiveTrailSelection: ui.setActiveTrailSelection,
    setGuidanceByTicker: ws.setGuidanceByTicker,
    setGuidanceErrors: ws.setGuidanceErrors,
    setExternalImportNotice: ws.setExternalImportNotice,
    persistGuidanceToServer: derived.persistGuidanceToServer,
    handleFocusPeer: chartActions.handleFocusPeer,
  });

  const isExtractingAny = Object.values(ws.guidanceLoading).some(Boolean);
  const activeSoloTicker =
    ws.soloTicker && ws.peers.length > 1 && ws.peers.some((p) => p.ticker === ws.soloTicker)
      ? ws.soloTicker
      : null;
  const visiblePeerCount = activeSoloTicker
    ? 1
    : ws.peers.filter((p) => !ws.hiddenTickers.has(p.ticker)).length;
  const isSingleVisible = visiblePeerCount === 1;
  const activeGuidanceTicker = ws.focalTicker ?? ws.peers[0]?.ticker ?? '';
  const showHubOrLauncher =
    ui.isScreenerOpen ||
    ui.isNotesHubOpen ||
    (!ui.isLauncherOpen && ws.isLoadingPeers && ws.peers.length === 0) ||
    ui.isLauncherOpen ||
    ws.peers.length === 0;

  const handleOpenFeedback = (tab: 'submit' | 'roadmap' = 'submit') =>
    ui.setFeedbackModal({ open: true, tab, category: 'feature_request', ticker: null });
  const handleRequestStockFetch = (requestedTicker?: string) =>
    ui.setFeedbackModal({
      open: true,
      tab: 'submit',
      category: 'stock_request',
      ticker: requestedTicker ?? null,
    });
  const handleOpenScreenerMarket = (initialTickers?: string[]) =>
    ui.setMarketExplorerModal({ open: true, initialTickers });
  const handleBackToStudy = () => {
    ui.setIsScreenerOpen(false);
    ui.setIsNotesHubOpen(false);
    ui.setIsLauncherOpen(false);
  };
  const handleOpenTickersInStudy = (selectedTickers: string[]) => {
    ui.setIsScreenerOpen(false);
    ui.setIsLauncherOpen(false);
    basket.handleOpenStudyList({ tickers: selectedTickers, listId: null, mode: 'cached-only' });
  };
  const handleMobileOpenNotes = () => {
    if (!ui.isNotesHubOpen && !ui.isScreenerOpen && !ui.isLauncherOpen && ws.peers.length > 0) {
      ui.setRequestedPeerMatrixTab({ tab: 'thesis', nonce: Date.now() });
      nav.handleNavigateToSection('comparison');
      return;
    }
    nav.handleOpenNotesHub(null);
  };

  return {
    chartActions,
    guidanceCrud,
    isExtractingAny,
    activeSoloTicker,
    isSingleVisible,
    activeGuidanceTicker,
    showHubOrLauncher,
    handleOpenFeedback,
    handleRequestStockFetch,
    handleOpenScreenerMarket,
    handleBackToStudy,
    handleOpenTickersInStudy,
    handleMobileOpenNotes,
  };
}
