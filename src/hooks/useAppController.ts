import type { ChartPaneConfig } from '../types/financial.ts';
import { buildDefaultChartPanes } from '../utils/valuation.ts';
import { useThesisNotesSync } from './useThesisNotesSync.ts';
import { useAppWorkspaceState } from './useAppWorkspaceState.ts';
import { useAppBasketActions } from './useAppBasketActions.ts';
import { useAppKeyboardShortcuts } from './useAppKeyboardShortcuts.ts';
import { useAppNavigation } from './useAppNavigation.ts';
import { useAppWorkspaceDerived } from './useAppWorkspaceDerived.ts';
import { useWorkspaceAdminSession } from './useWorkspaceAdminSession.ts';
import { useAppUiState } from './useAppUiState.ts';
import { useRecentStudies } from './useRecentStudies.ts';
import { useChartPaneActions } from './useChartPaneActions.ts';
import { useGuidanceCrudHandlers } from './useGuidanceCrudHandlers.ts';
import { useGuidanceFetchActions } from './useGuidanceFetchActions.ts';
import { usePeerDataLoader } from './usePeerDataLoader.ts';
import { usePeerListHandlers } from './usePeerListHandlers.ts';
import { useWorkspacePersistence } from './useWorkspacePersistence.ts';
import { useAuth } from '../context/AuthContext.tsx';

export const DEFAULT_PANES: ChartPaneConfig[] = buildDefaultChartPanes();

export function useAppController() {
  const auth = useAuth();
  const ws = useAppWorkspaceState(DEFAULT_PANES);
  const ui = useAppUiState();
  const recent = useRecentStudies();
  const notes = useThesisNotesSync({
    userId: auth.user?.uid ?? null,
    cloudThesisNotes: auth.cloudThesisNotes,
    cloudThesesLoaded: auth.cloudThesesLoaded,
    researchSyncStatus: auth.researchSyncStatus,
    saveUserThesisInCloud: auth.saveUserThesisInCloud,
    deleteUserThesisInCloud: auth.deleteUserThesisInCloud,
    cachedPeersByTicker: ws.cachedPeersByTicker,
  });

  const admin = useWorkspaceAdminSession({
    isFirebaseAdmin: auth.isFirebaseAdmin,
    getFreshIdToken: auth.getFreshIdToken,
    isAdminModalOpen: ui.adminModal.open,
    setAdminModal: ui.setAdminModal,
  });
  const reportingLagDays = ws.reportingLagEnabled ? 45 : 0;

  const derived = useAppWorkspaceDerived({
    userId: auth.user?.uid ?? null,
    myPeerLists: auth.myPeerLists,
    savedPeerLists: ws.savedPeerLists,
    peers: ws.peers,
    customMetrics: ws.customMetrics,
    defaultPanes: DEFAULT_PANES,
    hasCustomizedPanes: ws.hasCustomizedPanes,
    setPanes: ws.setPanes,
    guidanceByTicker: ws.guidanceByTicker,
    activeTrailSelection: ui.activeTrailSelection,
    peersRef: ws.peersRef,
    abortControllerRef: ws.abortControllerRef,
  });

  const guidanceFetch = useGuidanceFetchActions({
    peers: ws.peers,
    focalTicker: ws.focalTicker,
    guidanceByTicker: ws.guidanceByTicker,
    credibilityByTicker: derived.credibilityByTicker,
    snapshotsByTicker: ws.snapshotsByTicker,
    adminTokenRef: admin.adminTokenRef,
    setGuidanceByTicker: ws.setGuidanceByTicker,
    setGuidanceLoading: ws.setGuidanceLoading,
    setGuidanceErrors: ws.setGuidanceErrors,
    setSnapshotsByTicker: ws.setSnapshotsByTicker,
    setExternalPromptModal: ui.setExternalPromptModal,
    setExternalImportNotice: ws.setExternalImportNotice,
    setAdminModal: ui.setAdminModal,
    requireAdminThen: admin.requireAdminThen,
    refreshAdminStatusFromServer: admin.refreshAdminStatusFromServer,
  });

  const peerLoader = usePeerDataLoader({
    tickers: ws.tickers,
    adminTokenRef: admin.adminTokenRef,
    activeRequestIdRef: ws.activeRequestIdRef,
    abortControllerRef: ws.abortControllerRef,
    peersRef: ws.peersRef,
    localCacheByTickerRef: ws.localCacheByTickerRef,
    serverGuidanceTickersRef: ws.serverGuidanceTickersRef,
    hydratedGuidanceTickersRef: ws.hydratedGuidanceTickersRef,
    setPeers: ws.setPeers,
    setCachedPeersByTicker: ws.setCachedPeersByTicker,
    setGuidanceByTicker: ws.setGuidanceByTicker,
    setGuidanceErrors: ws.setGuidanceErrors,
    setFetchErrors: ws.setFetchErrors,
    setValidationError: ws.setValidationError,
    setPeerImportNotice: ws.setPeerImportNotice,
    setIsLoadingPeers: ws.setIsLoadingPeers,
    setIsLauncherOpen: ui.setIsLauncherOpen,
    setRefetchingScope: ws.setRefetchingScope,
    setFetchProgress: ws.setFetchProgress,
    setFocalTicker: ws.setFocalTicker,
    setSoloTicker: ws.setSoloTicker,
    setLocalCacheStatus: ws.setLocalCacheStatus,
    setAdminTokenState: admin.setAdminTokenState,
    setAdminStatus: admin.setAdminStatus,
    setAdminModal: ui.setAdminModal,
    resolveActiveAdminToken: admin.resolveActiveAdminToken,
    requireAdminThen: admin.requireAdminThen,
    refreshAdminStatusFromServer: admin.refreshAdminStatusFromServer,
    handleLoadGuidanceSnapshots: guidanceFetch.handleLoadGuidanceSnapshots,
  });

  const persistence = useWorkspacePersistence({
    user: auth.user,
    isFirebaseAdmin: auth.isFirebaseAdmin,
    cloudChartSettings: auth.cloudChartSettings,
    cloudResearchState: auth.cloudResearchState,
    cloudResearchLoaded: auth.cloudResearchLoaded,
    getFreshIdToken: auth.getFreshIdToken,
    saveUserChartSettingsInCloud: auth.saveUserChartSettingsInCloud,
    patchUserResearchStateInCloud: auth.patchUserResearchStateInCloud,
    defaultPanes: DEFAULT_PANES,
    tickers: ws.tickers,
    panes: ws.panes,
    hasCustomizedPanes: ws.hasCustomizedPanes,
    timeframe: ws.timeframe,
    fairComparison: ws.fairComparison,
    multiYAxis: ws.multiYAxis,
    reportingLagEnabled: ws.reportingLagEnabled,
    reportingLagDays,
    showGuidanceOverlay: ws.showGuidanceOverlay,
    focalTicker: ws.focalTicker,
    soloTicker: ws.soloTicker,
    hiddenTickers: ws.hiddenTickers,
    customMetrics: ws.customMetrics,
    savedLayouts: ws.savedLayouts,
    collapsedSections: ws.collapsedSections,
    savedPeerLists: ws.savedPeerLists,
    guidanceByTicker: ws.guidanceByTicker,
    adminStatus: admin.adminStatus,
    adminTokenRef: admin.adminTokenRef,
    activeRequestIdRef: ws.activeRequestIdRef,
    abortControllerRef: ws.abortControllerRef,
    peersRef: ws.peersRef,
    localCacheByTickerRef: ws.localCacheByTickerRef,
    serverGuidanceTickersRef: ws.serverGuidanceTickersRef,
    hydratedGuidanceTickersRef: ws.hydratedGuidanceTickersRef,
    localOnlyDataRef: ws.localOnlyDataRef,
    setTickers: ws.setTickers,
    setPeers: ws.setPeers,
    setCachedPeersByTicker: ws.setCachedPeersByTicker,
    setSavedPeerLists: ws.setSavedPeerLists,
    setGuidanceByTicker: ws.setGuidanceByTicker,
    setPanes: ws.setPanes,
    setHasCustomizedPanes: ws.setHasCustomizedPanes,
    setTimeframe: ws.setTimeframe,
    setFairComparison: ws.setFairComparison,
    setMultiYAxis: ws.setMultiYAxis,
    setReportingLagEnabled: ws.setReportingLagEnabled,
    setShowGuidanceOverlay: ws.setShowGuidanceOverlay,
    setCustomMetrics: ws.setCustomMetrics,
    setSavedLayouts: ws.setSavedLayouts,
    setCollapsedSections: ws.setCollapsedSections,
    setHiddenTickers: ws.setHiddenTickers,
    setSoloTicker: ws.setSoloTicker,
    setFocalTicker: ws.setFocalTicker,
    setIsLauncherOpen: ui.setIsLauncherOpen,
    setIsLoadingPeers: ws.setIsLoadingPeers,
    setFetchProgress: ws.setFetchProgress,
    setFetchErrors: ws.setFetchErrors,
    setValidationError: ws.setValidationError,
    setPeerImportNotice: ws.setPeerImportNotice,
    setLocalCacheStatus: ws.setLocalCacheStatus,
    setAdminStatus: admin.setAdminStatus,
    setAdminTokenState: admin.setAdminTokenState,
    setUnsyncedLocalCount: ws.setUnsyncedLocalCount,
    resolveActiveAdminToken: admin.resolveActiveAdminToken,
    requireAdminThen: admin.requireAdminThen,
    refreshAdminStatusFromServer: admin.refreshAdminStatusFromServer,
  });

  const nav = useAppNavigation({
    peersRef: ws.peersRef,
    focalTicker: ws.focalTicker,
    isLauncherOpen: ui.isLauncherOpen,
    isNotesHubOpen: ui.isNotesHubOpen,
    isScreenerOpen: ui.isScreenerOpen,
    closeAllOverlays: ui.closeAllOverlays,
    setValidationError: ws.setValidationError,
    setPeerImportNotice: ws.setPeerImportNotice,
    setIsLauncherOpen: ui.setIsLauncherOpen,
    setIsNotesHubOpen: ui.setIsNotesHubOpen,
    setIsScreenerOpen: ui.setIsScreenerOpen,
    setIsDocsOpen: ui.setIsDocsOpen,
    setActiveTrailSelection: ui.setActiveTrailSelection,
    setNotesHubInitialTicker: ui.setNotesHubInitialTicker,
    setCollapsedSections: ws.setCollapsedSections,
    setHtmlImportModal: ui.setHtmlImportModal,
    setPriceCsvModal: ui.setPriceCsvModal,
    signOutUser: auth.signOutUser,
    setAdminTokenState: admin.setAdminTokenState,
    refreshAdminStatusFromServer: admin.refreshAdminStatusFromServer,
  });

  useAppKeyboardShortcuts({
    peersRef: ws.peersRef,
    isDocsOpen: ui.isDocsOpen,
    isShortcutsOpen: ui.isShortcutsOpen,
    setIsShortcutsOpen: ui.setIsShortcutsOpen,
    handleNavigateToSection: nav.handleNavigateToSection,
  });

  const basket = useAppBasketActions({
    tickers: ws.tickers,
    effectivePeerLists: derived.effectivePeerLists,
    publicPeerLists: auth.publicPeerLists,
    activeRequestIdRef: ws.activeRequestIdRef,
    abortControllerRef: ws.abortControllerRef,
    peersRef: ws.peersRef,
    localCacheByTickerRef: ws.localCacheByTickerRef,
    setTickers: ws.setTickers,
    setPeers: ws.setPeers,
    setSavedPeerLists: ws.setSavedPeerLists,
    setActiveListId: ws.setActiveListId,
    setFocalTicker: ws.setFocalTicker,
    setSoloTicker: ws.setSoloTicker,
    setHiddenTickers: ws.setHiddenTickers,
    setFetchErrors: ws.setFetchErrors,
    setValidationError: ws.setValidationError,
    setPeerImportNotice: ws.setPeerImportNotice,
    setIsLoadingPeers: ws.setIsLoadingPeers,
    setFetchProgress: ws.setFetchProgress,
    setLocalCacheStatus: ws.setLocalCacheStatus,
    setIsLauncherOpen: ui.setIsLauncherOpen,
    setIsNotesHubOpen: ui.setIsNotesHubOpen,
    setIsScreenerOpen: ui.setIsScreenerOpen,
    setRequestedPeerMatrixTab: ui.setRequestedPeerMatrixTab,
    loadPeers: peerLoader.loadPeers,
    hydrateFullStocksFromServer: peerLoader.hydrateFullStocksFromServer,
    hydrateGuidanceForTickers: peerLoader.hydrateGuidanceForTickers,
    handleRecordRecentStudy: recent.handleRecordRecentStudy,
    resolveActiveAdminToken: admin.resolveActiveAdminToken,
    refreshAdminStatusFromServer: admin.refreshAdminStatusFromServer,
  });

  const peerLists = usePeerListHandlers({
    user: auth.user,
    adminStatus: admin.adminStatus,
    tickers: ws.tickers,
    activeListId: ws.activeListId,
    effectivePeerLists: derived.effectivePeerLists,
    localOnlyLists: derived.localOnlyLists,
    localCacheByTickerRef: ws.localCacheByTickerRef,
    setSavedPeerLists: ws.setSavedPeerLists,
    setActiveListId: ws.setActiveListId,
    setLocalCacheStatus: ws.setLocalCacheStatus,
    setPeerImportNotice: ws.setPeerImportNotice,
    setValidationError: ws.setValidationError,
    upsertAdminPeerList: basket.upsertAdminPeerList,
    upsertLocalOnlyPeerList: basket.upsertLocalOnlyPeerList,
    resolveActiveAdminToken: admin.resolveActiveAdminToken,
    refreshAdminStatusFromServer: admin.refreshAdminStatusFromServer,
    signInWithGoogle: auth.signInWithGoogle,
    createPeerListInCloud: auth.createPeerListInCloud,
    updatePeerListInCloud: auth.updatePeerListInCloud,
    deletePeerListInCloud: auth.deletePeerListInCloud,
    clonePublicPeerList: auth.clonePublicPeerList,
    handleOpenStudyList: basket.handleOpenStudyList,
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
    ui.setFeedbackModal({ open: true, tab: 'submit', category: 'stock_request', ticker: requestedTicker ?? null });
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
    auth,
    ws,
    ui,
    recent,
    notes,
    admin,
    derived,
    guidanceFetch,
    peerLoader,
    persistence,
    nav,
    basket,
    peerLists,
    chartActions,
    guidanceCrud,
    reportingLagDays,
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
