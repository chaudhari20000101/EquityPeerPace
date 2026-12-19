import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdminAuthStatus,
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  FeedbackCategory,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  GuidanceDriverReference,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
  ImportPriceCsvResponse,
  LocalCacheStatusSummary,
  ManagementGuidance,
  MetricKey,
  PeerFetchError,
  PeerFetchProgressState,
  PeerListVisibility,
  PeerQueueItemStatus,
  ProjectedPeriodColumn,
  RefetchScope,
  SavedChartLayout,
  SavedPeerList,
  SinglePeerApiResponse,
  StockRefetchResponse,
  StudySectionId,
  TimeframeRange,
  UserChartSettings,
  WorkspaceBootstrapResponse,
} from './types/financial.ts';
import {
  loadCollapsedSectionsFromStorage,
  loadCustomMetricsFromStorage,
  loadSavedChartLayoutsFromStorage,
  saveChartLayoutsToStorage,
  saveCollapsedSectionsToStorage,
  saveCustomMetricsToStorage,
} from './utils/chartEnhancements.ts';
import {
  buildDefaultChartPanes,
  getAvailableMetricOptions,
  getLatestTtmBaseline,
  reconcileChartPanesForAvailable,
  shouldAdoptSavedChartPanes,
} from './utils/valuation.ts';
import {
  computeGuidanceCredibility,
  computeProjectedColumnsFromGuidance,
  createGuidanceExportJson,
  loadStoredGuidanceMap,
  mergeManagementGuidance,
  normalizeGuidanceRange,
  normalizeManagementGuidance,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
  saveStoredGuidanceMap,
  syncGuidanceSummaryFromEntries,
} from './utils/guidance.ts';
import {
  parseExternalLlmGuidanceText,
  type ParsedExternalGuidanceResult,
} from './utils/guidancePrompt.ts';
import {
  createWorkspaceExportJson,
  deletePeerListFromLocalDb,
  loadLocalWorkspaceFromDb,
  parseWorkspaceImportJson,
  saveActiveTickersToLocalDb,
  saveAllPeerListsToLocalDb,
  savePeerListToLocalDb,
  savePeersToLocalDb,
  sortSavedPeerLists,
} from './utils/localWorkspaceDb.ts';
import {
  generateReadOnlySnapshotHtml,
  getSnapshotExportFilename,
} from './utils/htmlSnapshotExport.ts';
import {
  canModifyPeerList,
  isAdminManagedPeerList,
  mergeEffectivePeerLists,
} from './utils/peerListPermissions.ts';
import {
  getSummaryOnlyTickers,
  isFullCachedPeer,
  mergeBootstrapPeersWithLocalCache,
} from './utils/stockSummaryHydration.ts';
import { TopBar } from './components/TopBar.tsx';
import { PeerBasketBar } from './components/PeerBasketBar.tsx';
import { PeerStudyLauncher } from './components/PeerStudyLauncher.tsx';
import type { SaveMarketPeerListPayload } from './components/ScreenerMarketExplorerModal.tsx';
import { FetchProgressBanner } from './components/FetchProgressBanner.tsx';
import { MultiPaneCharts } from './components/MultiPaneCharts.tsx';
import { SectionJumpBar } from './components/SectionJumpBar.tsx';
import {
  GuidanceSection,
  type NewGuidanceDriverInput,
  type NewGuidanceEntryInput,
} from './components/GuidanceSection.tsx';
import { ScreenerTables } from './components/ScreenerTables.tsx';
import {
  PeerComparisonMatrix,
  type PeerMatrixTab,
} from './components/PeerComparisonMatrix.tsx';
import { MobileBottomBar } from './components/MobileBottomBar.tsx';
import { useThesisNotesSync } from './hooks/useThesisNotesSync.ts';
import {
  abortablePacingDelay,
  EXTRA_PANE_DEFAULTS,
  extractRecentQuartersForApi,
  getLatestFyLabel,
  IDLE_PROGRESS_STATE,
  INTER_STOCK_PACING_MS,
  isHistoricalPeriodForPeer,
  orderPeersByTickers,
  parseRawTickerInput,
} from './utils/appWorkspaceHelpers.ts';
import type { FeedbackModalTab } from './components/CommunityFeedbackModal.tsx';

const ScreenerMarketExplorerModal = lazy(() =>
  import('./components/ScreenerMarketExplorerModal.tsx').then((m) => ({
    default: m.ScreenerMarketExplorerModal,
  })),
);
const ImportScreenerHtmlModal = lazy(() =>
  import('./components/ImportScreenerHtmlModal.tsx').then((m) => ({
    default: m.ImportScreenerHtmlModal,
  })),
);
const ImportPriceCsvModal = lazy(() =>
  import('./components/ImportPriceCsvModal.tsx').then((m) => ({
    default: m.ImportPriceCsvModal,
  })),
);
const GuidanceTrailDrawer = lazy(() =>
  import('./components/GuidanceTrailDrawer.tsx').then((m) => ({
    default: m.GuidanceTrailDrawer,
  })),
);
const ExternalLlmPromptModal = lazy(() =>
  import('./components/ExternalLlmPromptModal.tsx').then((m) => ({
    default: m.ExternalLlmPromptModal,
  })),
);
const DocumentationModal = lazy(() =>
  import('./components/DocumentationModal.tsx').then((m) => ({
    default: m.DocumentationModal,
  })),
);
const AdminAccessModal = lazy(() =>
  import('./components/AdminAccessModal.tsx').then((m) => ({
    default: m.AdminAccessModal,
  })),
);
const CommunityFeedbackModal = lazy(() =>
  import('./components/CommunityFeedbackModal.tsx').then((m) => ({
    default: m.CommunityFeedbackModal,
  })),
);
const GlobalNotesHub = lazy(() =>
  import('./components/GlobalNotesHub.tsx').then((m) => ({
    default: m.GlobalNotesHub,
  })),
);
const GuidanceScreenerHub = lazy(() =>
  import('./components/GuidanceScreenerHub.tsx').then((m) => ({
    default: m.GuidanceScreenerHub,
  })),
);
import { useAuth } from './context/AuthContext.tsx';

const DEFAULT_PANES: ChartPaneConfig[] = buildDefaultChartPanes();

export default function App() {
  const {
    user,
    isSigningIn,
    isFirebaseAdmin,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOutUser,
    getFreshIdToken,
    myPeerLists,
    publicPeerLists,
    publicGalleryLoaded,
    cloudChartSettings,
    cloudResearchState,
    cloudResearchLoaded,
    cloudThesisNotes,
    cloudThesesLoaded,
    researchSyncStatus,
    createPeerListInCloud,
    updatePeerListInCloud,
    deletePeerListInCloud,
    clonePublicPeerList,
    saveUserChartSettingsInCloud,
    patchUserResearchStateInCloud,
    saveUserThesisInCloud,
    deleteUserThesisInCloud,
  } = useAuth();

  const [tickers, setTickers] = useState<string[]>([]);
  const [peers, setPeers] = useState<CompanyPeerData[]>([]);
  const [cachedPeersByTicker, setCachedPeersByTicker] = useState<Record<string, CompanyPeerData>>(
    {},
  );
  const [savedPeerLists, setSavedPeerLists] = useState<SavedPeerList[]>([]);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [isLauncherOpen, setIsLauncherOpen] = useState<boolean>(true);
  const [isNotesHubOpen, setIsNotesHubOpen] = useState<boolean>(false);
  const [isScreenerOpen, setIsScreenerOpen] = useState<boolean>(false);
  const [notesHubInitialTicker, setNotesHubInitialTicker] = useState<string | null>(null);
  const [requestedPeerMatrixTab, setRequestedPeerMatrixTab] = useState<{
    tab: PeerMatrixTab;
    nonce: number;
  } | null>(null);
  const {
    thesisNotes,
    notesSummary,
    notesSyncStatus,
    handleUpdateThesisNote,
    handleClearThesisNote,
  } = useThesisNotesSync({
    userId: user?.uid ?? null,
    cloudThesisNotes,
    cloudThesesLoaded,
    researchSyncStatus,
    saveUserThesisInCloud,
    deleteUserThesisInCloud,
    cachedPeersByTicker,
  });
  const [marketExplorerModal, setMarketExplorerModal] = useState<{
    open: boolean;
    initialTickers?: string[];
  }>({ open: false });

  const [fetchErrors, setFetchErrors] = useState<PeerFetchError[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isLoadingPeers, setIsLoadingPeers] = useState<boolean>(false);

  const [timeframe, setTimeframe] = useState<TimeframeRange>('3y');
  const [fairComparison, setFairComparison] = useState<boolean>(true);
  const [multiYAxis, setMultiYAxis] = useState<boolean>(false);
  const [reportingLagEnabled, setReportingLagEnabled] = useState<boolean>(true);
  const [focalTicker, setFocalTicker] = useState<string | null>(null);

  const [panes, setPanes] = useState<ChartPaneConfig[]>(DEFAULT_PANES);
  const [hasCustomizedPanes, setHasCustomizedPanes] = useState(false);
  const [customMetrics, setCustomMetrics] = useState<CustomFormulaMetric[]>(() =>
    loadCustomMetricsFromStorage(),
  );
  const [savedLayouts, setSavedLayouts] = useState<SavedChartLayout[]>(() =>
    loadSavedChartLayoutsFromStorage(),
  );
  const [collapsedSections, setCollapsedSections] = useState<
    Partial<Record<StudySectionId, boolean>>
  >(() => loadCollapsedSectionsFromStorage());
  const [hiddenTickers, setHiddenTickers] = useState<Set<string>>(() => new Set());
  const [soloTicker, setSoloTicker] = useState<string | null>(null);

  // Persisted locally in browser localStorage with JSON export/import
  const [guidanceByTicker, setGuidanceByTicker] = useState<Record<string, ManagementGuidance>>(
    () => loadStoredGuidanceMap(),
  );
  const serverGuidanceTickersRef = useRef<Set<string>>(new Set());
  const hydratedGuidanceTickersRef = useRef<Set<string>>(new Set());
  const [guidanceLoading, setGuidanceLoading] = useState<Record<string, boolean>>({});
  const [guidanceErrors, setGuidanceErrors] = useState<Record<string, string>>({});
  const [showGuidanceOverlay, setShowGuidanceOverlay] = useState<boolean>(true);
  const [activeTrailSelection, setActiveTrailSelection] = useState<{
    ticker: string;
    entryId: string;
  } | null>(null);
  const [externalPromptModal, setExternalPromptModal] = useState<{
    open: boolean;
    ticker: string | null;
    scope: 'single' | 'batch';
    apiErrorReason: string | null;
  }>({
    open: false,
    ticker: null,
    scope: 'single',
    apiErrorReason: null,
  });
  const [externalImportNotice, setExternalImportNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [peerImportNotice, setPeerImportNotice] = useState<{
    kind: 'success' | 'warning';
    message: string;
  } | null>(null);
  const [fetchProgress, setFetchProgress] = useState<PeerFetchProgressState>(IDLE_PROGRESS_STATE);
  const [htmlImportModal, setHtmlImportModal] = useState<{
    open: boolean;
    targetTicker: string | null;
  }>({ open: false, targetTicker: null });
  const [priceCsvModal, setPriceCsvModal] = useState<{
    open: boolean;
    targetTicker: string | null;
  }>({ open: false, targetTicker: null });
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);
  const [feedbackModal, setFeedbackModal] = useState<{
    open: boolean;
    tab: FeedbackModalTab;
    category: FeedbackCategory;
    ticker: string | null;
  }>({
    open: false,
    tab: 'submit',
    category: 'feature_request',
    ticker: null,
  });
  const [localCacheStatus, setLocalCacheStatus] = useState<LocalCacheStatusSummary>({
    cachedPeerCount: 0,
    savedListCount: 0,
    lastSavedAt: null,
    source: 'sqlite',
  });

  // Admin session token held strictly in React memory (never persisted to localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const adminTokenRef = useRef<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus>({
    authenticated: false,
    mode: 'claimed',
    driver: 'local_sqlite',
    cachedStockCount: 0,
    savedListCount: 0,
    guidanceCount: 0,
    marketCacheCount: 0,
  });
  const [adminModal, setAdminModal] = useState<{
    open: boolean;
    reason: string | null;
    pendingAction: ((token: string) => void) | null;
  }>({ open: false, reason: null, pendingAction: null });
  const [refetchingScope, setRefetchingScope] = useState<RefetchScope | null>(null);
  const [snapshotsByTicker, setSnapshotsByTicker] = useState<
    Record<string, GuidanceArchiveSnapshot[]>
  >({});
  const [unsyncedLocalCount, setUnsyncedLocalCount] = useState<number>(0);

  const activeRequestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const peersRef = useRef<CompanyPeerData[]>([]);
  const localCacheByTickerRef = useRef<Record<string, CompanyPeerData>>({});
  const localOnlyDataRef = useRef<{
    peers: Record<string, CompanyPeerData>;
    guidance: Record<string, ManagementGuidance>;
    lists: SavedPeerList[];
  }>({ peers: {}, guidance: {}, lists: [] });
  const hasHydratedSettingsRef = useRef<boolean>(false);
  const appliedCloudSettingsUidRef = useRef<string | null>(null);
  const appliedCloudResearchUidRef = useRef<string | null>(null);
  const skipNextResearchPatchRef = useRef<boolean>(false);
  const reportingLagDays = reportingLagEnabled ? 45 : 0;

  const effectivePeerLists = useMemo(
    () =>
      mergeEffectivePeerLists({
        isSignedIn: Boolean(user),
        cloudPeerLists: myPeerLists,
        workspacePeerLists: savedPeerLists,
      }),
    [user, myPeerLists, savedPeerLists],
  );

  const localOnlyLists = useMemo(() => {
    if (!user) return [];
    const cloudIds = new Set(myPeerLists.map((l) => l.id));
    const cloudNames = new Set(myPeerLists.map((l) => l.name.toLowerCase()));
    return savedPeerLists.filter(
      (l) =>
        !isAdminManagedPeerList(l) &&
        !cloudIds.has(l.id) &&
        !cloudNames.has(l.name.toLowerCase()),
    );
  }, [user, myPeerLists, savedPeerLists]);

  const setAdminTokenState = useCallback((nextToken: string | null) => {
    adminTokenRef.current = nextToken;
    setAdminToken(nextToken);
  }, []);

  const resolveActiveAdminToken = useCallback(async (): Promise<string | null> => {
    if (isFirebaseAdmin) {
      const idToken = await getFreshIdToken();
      if (idToken) {
        adminTokenRef.current = idToken;
        setAdminToken(idToken);
        return idToken;
      }
    }
    return adminTokenRef.current;
  }, [isFirebaseAdmin, getFreshIdToken]);

  const requireAdminThen = useCallback(
    (reason: string, action: (token: string) => void) => {
      if (isFirebaseAdmin) {
        void resolveActiveAdminToken().then((freshToken) => {
          if (freshToken) {
            action(freshToken);
          } else {
            setAdminModal({ open: true, reason, pendingAction: action });
          }
        });
        return;
      }
      if (adminTokenRef.current) {
        action(adminTokenRef.current);
        return;
      }
      setAdminModal({
        open: true,
        reason,
        pendingAction: action,
      });
    },
    [isFirebaseAdmin, resolveActiveAdminToken],
  );

  const refreshAdminStatusFromServer = useCallback(async (tokenOverride?: string | null) => {
    try {
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : adminTokenRef.current;
      const headers: HeadersInit = {};
      if (effectiveToken) headers.Authorization = `Bearer ${effectiveToken}`;
      const res = await fetch('/api/admin/status', { headers });
      if (res.ok) {
        const nextStatus = (await res.json()) as AdminAuthStatus;
        setAdminStatus(nextStatus);
      }
    } catch {
      // Non-fatal background status sync
    }
  }, []);

  // Ensure Admin modal always reflects live server mode (never stale fallback)
  useEffect(() => {
    if (!adminModal.open) return;
    void refreshAdminStatusFromServer();
  }, [adminModal.open, refreshAdminStatusFromServer]);

  /**
   * Fetches full Screener financial tables & 5-year weekly prices on demand from the shared DB
   * for any requested tickers currently held only as lightweight bootstrap summaries.
   */
  const hydrateFullStocksFromServer = useCallback(
    async (
      targetTickers: string[],
      signal?: AbortSignal,
    ): Promise<Record<string, CompanyPeerData>> => {
      const summaryTickers = getSummaryOnlyTickers(targetTickers, localCacheByTickerRef.current);
      if (summaryTickers.length === 0) return {};

      try {
        const res = await fetch('/api/stocks/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tickers: summaryTickers }),
          signal,
        });
        if (!res.ok) return {};
        const data = (await res.json()) as { peersByTicker?: Record<string, CompanyPeerData> };
        const hydrated = data.peersByTicker ?? {};
        const hydratedList = Object.values(hydrated);
        if (hydratedList.length === 0) return {};

        const nextCache: Record<string, CompanyPeerData> = {
          ...localCacheByTickerRef.current,
          ...hydrated,
        };
        localCacheByTickerRef.current = nextCache;
        setCachedPeersByTicker(nextCache);
        void savePeersToLocalDb(hydratedList);
        return hydrated;
      } catch {
        return {};
      }
    },
    [],
  );

  /**
   * Fetches full management guidance records on demand from the shared DB for tickers
   * present on the server (`serverGuidanceTickersRef`) that haven't been hydrated yet.
   */
  const hydrateGuidanceForTickers = useCallback(
    async (targetTickers: string[], signal?: AbortSignal): Promise<void> => {
      const serverSet = serverGuidanceTickersRef.current;
      const toFetch = Array.from(new Set(targetTickers)).filter(
        (t) => !hydratedGuidanceTickersRef.current.has(t) && (serverSet.size === 0 || serverSet.has(t)),
      );
      if (toFetch.length === 0) return;

      for (const t of toFetch) hydratedGuidanceTickersRef.current.add(t);
      try {
        const res = await fetch('/api/guidance/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tickers: toFetch }),
          signal,
        });
        if (!res.ok) {
          for (const t of toFetch) hydratedGuidanceTickersRef.current.delete(t);
          return;
        }
        const data = (await res.json()) as {
          guidanceByTicker?: Record<string, ManagementGuidance>;
        };
        const incoming = data.guidanceByTicker ?? {};
        if (Object.keys(incoming).length > 0) {
          setGuidanceByTicker((prev) => ({
            ...prev,
            ...incoming,
          }));
        }
      } catch {
        for (const t of toFetch) hydratedGuidanceTickersRef.current.delete(t);
      }
    },
    [],
  );

  const handleGoHome = useCallback(() => {
    setMarketExplorerModal({ open: false });
    setFeedbackModal((prev) => ({ ...prev, open: false }));
    setAdminModal({ open: false, reason: null, pendingAction: null });
    setIsDocsOpen(false);
    setHtmlImportModal({ open: false, targetTicker: null });
    setPriceCsvModal({ open: false, targetTicker: null });
    setExternalPromptModal((prev) => ({
      ...prev,
      open: false,
      apiErrorReason: null,
    }));
    setActiveTrailSelection(null);
    setValidationError(null);
    setPeerImportNotice(null);
    setIsLauncherOpen(true);
    setIsNotesHubOpen(false);
    setIsScreenerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenNotesHub = useCallback((initialTicker?: string | null) => {
    setIsDocsOpen(false);
    setActiveTrailSelection(null);
    setIsScreenerOpen(false);
    setNotesHubInitialTicker(initialTicker ?? null);
    setIsNotesHubOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenScreener = useCallback(() => {
    setIsDocsOpen(false);
    setActiveTrailSelection(null);
    setIsNotesHubOpen(false);
    setIsScreenerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNavigateToSection = useCallback(
    (sectionId: StudySectionId) => {
      if (peersRef.current.length === 0) return;
      setCollapsedSections((prev) => {
        if (!prev[sectionId]) return prev;
        const next = { ...prev, [sectionId]: false };
        saveCollapsedSectionsToStorage(next);
        return next;
      });
      const scrollToTarget = () => {
        const el = document.getElementById(sectionId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      if (isLauncherOpen || isNotesHubOpen || isScreenerOpen) {
        setIsNotesHubOpen(false);
        setIsScreenerOpen(false);
        setIsLauncherOpen(false);
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(scrollToTarget);
        });
      } else {
        window.requestAnimationFrame(scrollToTarget);
      }
    },
    [isLauncherOpen, isNotesHubOpen, isScreenerOpen],
  );

  const handleSignOutAndGoHome = useCallback(async () => {
    await signOutUser();
    setAdminTokenState(null);
    await refreshAdminStatusFromServer(null);
    handleGoHome();
  }, [signOutUser, setAdminTokenState, refreshAdminStatusFromServer, handleGoHome]);

  // Automatically unlock/sync Admin status when signed in with the verified owner Google account
  useEffect(() => {
    let cancelled = false;
    async function syncFirebaseAdminSession() {
      if (isFirebaseAdmin && user) {
        const idToken = await getFreshIdToken();
        if (cancelled) return;
        if (idToken) {
          setAdminTokenState(idToken);
          await refreshAdminStatusFromServer(idToken);
        }
      } else if (!user) {
        // If previously authenticated via Google, clear the Firebase ID token while leaving passcode intact
        if (adminTokenRef.current && adminTokenRef.current.split('.').length === 3) {
          setAdminTokenState(null);
          await refreshAdminStatusFromServer(null);
        }
      }
    }
    void syncFirebaseAdminSession();
    return () => {
      cancelled = true;
    };
  }, [isFirebaseAdmin, user, getFreshIdToken, setAdminTokenState, refreshAdminStatusFromServer]);

  // Apply per-user Firestore chart settings once per signed-in user session
  useEffect(() => {
    if (!user) {
      appliedCloudSettingsUidRef.current = null;
      return;
    }
    if (!cloudChartSettings) return;
    if (appliedCloudSettingsUidRef.current === user.uid) return;
    appliedCloudSettingsUidRef.current = user.uid;

    if (shouldAdoptSavedChartPanes(cloudChartSettings)) {
      setPanes(cloudChartSettings.panes);
      setHasCustomizedPanes(true);
    } else {
      setHasCustomizedPanes(false);
    }
    setTimeframe(cloudChartSettings.timeframe);
    setFairComparison(cloudChartSettings.fairComparison);
    setMultiYAxis(cloudChartSettings.multiYAxis);
    setReportingLagEnabled(cloudChartSettings.reportingLagEnabled);
    setShowGuidanceOverlay(cloudChartSettings.showGuidanceOverlay);
  }, [user, cloudChartSettings]);

  // Apply per-user Firestore research state (custom ratios, saved layouts, collapsed panels) once per session
  useEffect(() => {
    if (!user) {
      appliedCloudResearchUidRef.current = null;
      return;
    }
    if (!cloudResearchLoaded) return;
    if (appliedCloudResearchUidRef.current === user.uid) return;
    appliedCloudResearchUidRef.current = user.uid;

    const validUnits = new Set(['INR', 'Cr', '%', 'x', 'days', 'count']);
    if (cloudResearchState) {
      skipNextResearchPatchRef.current = true;
      const hydratedCustom: CustomFormulaMetric[] = cloudResearchState.customMetrics
        .filter((m) => typeof m.key === 'string' && m.key.startsWith('custom_'))
        .map((m) => ({
          id: m.id,
          key: m.key as CustomFormulaMetric['key'],
          label: m.label,
          shortLabel: m.shortLabel,
          formula: m.formula,
          unit: (validUnits.has(m.unit) ? m.unit : 'x') as CustomFormulaMetric['unit'],
          ...(m.description ? { description: m.description } : {}),
          createdAt: m.createdAt,
        }));
      const hydratedLayouts: SavedChartLayout[] = cloudResearchState.savedLayouts.map((l) => ({
        id: l.id,
        name: l.name,
        metrics: l.metrics as MetricKey[],
        ...(l.timeframe ? { timeframe: l.timeframe } : {}),
        ...(typeof l.fairComparison === 'boolean' ? { fairComparison: l.fairComparison } : {}),
        ...(typeof l.multiYAxis === 'boolean' ? { multiYAxis: l.multiYAxis } : {}),
        ...(l.description ? { description: l.description } : {}),
        updatedAt: l.updatedAt,
      }));
      setCustomMetrics(hydratedCustom);
      saveCustomMetricsToStorage(hydratedCustom);
      setSavedLayouts(hydratedLayouts);
      saveChartLayoutsToStorage(hydratedLayouts);
      setCollapsedSections(cloudResearchState.collapsedSections);
      saveCollapsedSectionsToStorage(cloudResearchState.collapsedSections);
    } else {
      // One-time seed from local storage for brand-new cloud research doc
      let localShowEvents = false;
      let localScenarios: Record<string, Record<string, number | null>> = {};
      let localPromptPrefs = {
        sectorOverride: 'auto',
        includeSimpleMath: true,
        includePast4Q: true,
        horizonYears: 2 as 2 | 3,
        customFocus: '',
      };
      try {
        localShowEvents = window.localStorage.getItem('equitypeerpace.chartEvents.v1') === 'true';
      } catch {
        // ignore
      }
      try {
        const rawSc = window.localStorage.getItem('equitypeerpace.scenarios.v1');
        if (rawSc) {
          const parsed = JSON.parse(rawSc);
          if (parsed && typeof parsed === 'object') localScenarios = parsed;
        }
      } catch {
        // ignore
      }
      try {
        const rawPp = window.localStorage.getItem('equitypeerpace.promptPrefs.v1');
        if (rawPp) {
          const parsed = JSON.parse(rawPp);
          if (parsed && typeof parsed === 'object') {
            localPromptPrefs = {
              sectorOverride: typeof parsed.sectorOverride === 'string' ? parsed.sectorOverride : 'auto',
              includeSimpleMath: parsed.includeSimpleMath !== false,
              includePast4Q: parsed.includePast4Q !== false,
              horizonYears: parsed.horizonYears === 3 ? 3 : 2,
              customFocus: typeof parsed.customFocus === 'string' ? parsed.customFocus : '',
            };
          }
        }
      } catch {
        // ignore
      }
      const hasAnyLocal =
        customMetrics.length > 0 ||
        savedLayouts.length > 0 ||
        Object.keys(collapsedSections).length > 0 ||
        Object.keys(localScenarios).length > 0 ||
        !localShowEvents ||
        localPromptPrefs.sectorOverride !== 'auto' ||
        localPromptPrefs.customFocus.length > 0;
      if (hasAnyLocal) {
        void patchUserResearchStateInCloud({
          customMetrics,
          savedLayouts,
          collapsedSections,
          showChartEvents: localShowEvents,
          promptPrefs: localPromptPrefs,
          scenarioOverrides: localScenarios,
        });
      }
    }
  }, [
    user,
    cloudResearchLoaded,
    cloudResearchState,
    customMetrics,
    savedLayouts,
    collapsedSections,
    patchUserResearchStateInCloud,
  ]);

  // Debounced cross-device sync whenever customMetrics, savedLayouts, or collapsedSections change
  useEffect(() => {
    if (!user || !cloudResearchLoaded || appliedCloudResearchUidRef.current !== user.uid) return;
    if (skipNextResearchPatchRef.current) {
      skipNextResearchPatchRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void patchUserResearchStateInCloud({
        customMetrics,
        savedLayouts,
        collapsedSections,
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    user,
    cloudResearchLoaded,
    customMetrics,
    savedLayouts,
    collapsedSections,
    patchUserResearchStateInCloud,
  ]);

  const persistGuidanceToServer = useCallback((ticker: string, guidance: ManagementGuidance) => {
    void fetch(`/api/stocks/${encodeURIComponent(ticker)}/guidance/manual`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guidance }),
    }).catch(() => {
      // Keep optimistic UI + local mirror intact if offline
    });
  }, []);

  useEffect(() => {
    peersRef.current = peers;
  }, [peers]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Persist guidance history mirror in browser storage
  useEffect(() => {
    saveStoredGuidanceMap(guidanceByTicker);
  }, [guidanceByTicker]);

  // Persist chart settings: per-user Firestore /userSettings/{uid} when signed in, else shared SQLite default
  useEffect(() => {
    if (!hasHydratedSettingsRef.current) return;
    const timer = window.setTimeout(() => {
      const persistedPanes = hasCustomizedPanes ? panes : DEFAULT_PANES;
      const settingsPayload: UserChartSettings = {
        panes: persistedPanes,
        timeframe,
        fairComparison,
        multiYAxis,
        reportingLagEnabled,
        showGuidanceOverlay,
        hasCustomizedPanes,
      };
      if (user) {
        void saveUserChartSettingsInCloud(settingsPayload);
      } else {
        void fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chartSettings: settingsPayload }),
        }).catch(() => {
          // Non-fatal background settings save
        });
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    user,
    saveUserChartSettingsInCloud,
    panes,
    hasCustomizedPanes,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagEnabled,
    showGuidanceOverlay,
  ]);

  const loadPeers = useCallback(
    async (
      targetTickers: string[],
      options?: { refresh?: boolean; onlyTickers?: string[]; tokenOverride?: string | null },
    ) => {
      const refresh = options?.refresh === true;
      const onlyTickers = options?.onlyTickers;
      const effectiveToken =
        options?.tokenOverride !== undefined ? options.tokenOverride : adminTokenRef.current;

      // Cancel any in-flight sequential batch cleanly
      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;

      if (targetTickers.length < 1) {
        setPeers([]);
        setFetchErrors([]);
        setIsLoadingPeers(false);
        setFetchProgress(IDLE_PROGRESS_STATE);
        return;
      }

      const targetSet = new Set(targetTickers);
      const currentPeers = peersRef.current.filter((p) => targetSet.has(p.ticker));
      const existingMap = new Map(currentPeers.map((p) => [p.ticker, p]));

      // Hydrate any target tickers and management guidance already stored in shared DB when not forcing refresh
      if (!refresh && !onlyTickers) {
        const summaryTickers = getSummaryOnlyTickers(targetTickers, localCacheByTickerRef.current);
        void hydrateGuidanceForTickers(targetTickers);
        if (summaryTickers.length > 0) {
          setIsLoadingPeers(true);
          await hydrateFullStocksFromServer(summaryTickers);
          if (reqId !== activeRequestIdRef.current) return;
        }
        for (const t of targetTickers) {
          const cached = localCacheByTickerRef.current[t];
          if (!existingMap.has(t) && isFullCachedPeer(cached)) {
            existingMap.set(t, cached);
          }
        }
      }

      // Immediately retain already-loaded or cached peers in basket order
      const retainedPeers = orderPeersByTickers(Array.from(existingMap.values()), targetTickers);
      setPeers(retainedPeers);
      peersRef.current = retainedPeers;

      if (retainedPeers.length > 0) {
        setFocalTicker((prev) =>
          prev && retainedPeers.some((p) => p.ticker === prev) ? prev : retainedPeers[0].ticker,
        );
      }

      // Determine which tickers actually need to be fetched from server/upstream
      let queueTickers: string[];
      if (onlyTickers && onlyTickers.length > 0) {
        queueTickers = onlyTickers.filter((t) => targetSet.has(t));
      } else if (refresh) {
        queueTickers = targetTickers.filter(
          (t) => existingMap.get(t)?.dataSource !== 'screener_html',
        );
      } else {
        queueTickers = targetTickers.filter((t) => !existingMap.has(t));
      }

      const queueSet = new Set(queueTickers);
      setFetchErrors((prev) =>
        prev.filter((err) => targetSet.has(err.ticker) && !queueSet.has(err.ticker)),
      );

      if (queueTickers.length === 0) {
        setIsLoadingPeers(false);
        setFetchProgress(IDLE_PROGRESS_STATE);
        if (refresh && retainedPeers.some((p) => p.dataSource === 'screener_html')) {
          setPeerImportNotice({
            kind: 'warning',
            message:
              'HTML-imported stocks are preserved during Refresh. Use "Import HTML" to re-upload or use Refetch Prices to update prices.',
          });
        }
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const initialStatus: Record<string, PeerQueueItemStatus> = {};
      for (const t of queueTickers) {
        initialStatus[t] = 'pending';
      }

      setIsLoadingPeers(true);
      setFetchProgress({
        active: true,
        total: queueTickers.length,
        completed: 0,
        currentTicker: queueTickers[0],
        phase: 'fetching',
        pacingRemainingMs: 0,
        statusMessage: `Fetching ${queueTickers[0]} (1 of ${queueTickers.length})…`,
        tickers: queueTickers,
        itemStatus: initialStatus,
      });

      const warningsCollected: string[] = [];

      try {
        for (let i = 0; i < queueTickers.length; i++) {
          if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
            return;
          }

          const ticker = queueTickers[i];
          setFetchProgress((prev) => ({
            ...prev,
            currentTicker: ticker,
            phase: 'fetching',
            pacingRemainingMs: 0,
            statusMessage: `Fetching ${ticker} (${i + 1} of ${queueTickers.length}) from shared DB / Screener.in…`,
            itemStatus: { ...prev.itemStatus, [ticker]: 'fetching' },
          }));

          let servedFromCache = false;

          try {
            const headers: HeadersInit = { 'Content-Type': 'application/json' };
            if (effectiveToken) {
              headers.Authorization = `Bearer ${effectiveToken}`;
            }

            const res = await fetch('/api/peer', {
              method: 'POST',
              headers,
              signal: controller.signal,
              body: JSON.stringify({
                ticker,
                range: '5y',
                refresh,
              }),
            });

            const payload = (await res.json()) as Partial<SinglePeerApiResponse> & {
              error?: string;
              rateLimited?: boolean;
              requiresAdmin?: boolean;
            };

            if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
              return;
            }

            if (res.status === 401 && payload.requiresAdmin) {
              setIsLoadingPeers(false);
              setFetchProgress(IDLE_PROGRESS_STATE);
              setAdminModal({
                open: true,
                reason:
                  payload.error ||
                  `Admin access is required to fetch uncached data for ${ticker} from Screener.in and live price feeds.`,
                pendingAction: (freshToken) => {
                  void loadPeers(targetTickers, {
                    refresh,
                    onlyTickers: queueTickers.slice(i),
                    tokenOverride: freshToken,
                  });
                },
              });
              return;
            }

            if (!res.ok || !payload.peer) {
              const msg =
                payload.error || `Failed to fetch live data for ${ticker} (HTTP ${res.status}).`;
              setFetchErrors((prev) => [
                ...prev.filter((e) => e.ticker !== ticker),
                { ticker, message: msg, rateLimited: payload.rateLimited || res.status === 429 },
              ]);
              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
              }));
            } else {
              servedFromCache = payload.fromCache === true;
              const fetchedPeer = payload.peer;

              if (payload.warning) {
                warningsCollected.push(payload.warning);
              }

              const nextCache = {
                ...localCacheByTickerRef.current,
                [fetchedPeer.ticker]: fetchedPeer,
              };
              localCacheByTickerRef.current = nextCache;
              setCachedPeersByTicker(nextCache);
              const cachedCount = Object.keys(nextCache).length;
              void savePeersToLocalDb([fetchedPeer]).then((savedAt) => {
                setLocalCacheStatus((prev) => ({
                  ...prev,
                  cachedPeerCount: cachedCount,
                  lastSavedAt: savedAt ?? fetchedPeer.fetchedAt,
                }));
              });

              const nextList = orderPeersByTickers(
                [...peersRef.current.filter((p) => p.ticker !== ticker), fetchedPeer],
                targetTickers,
              );
              peersRef.current = nextList;
              setPeers(nextList);

              setFocalTicker((prev) => {
                if (prev && nextList.some((p) => p.ticker === prev)) return prev;
                return nextList[0]?.ticker ?? null;
              });
              setSoloTicker((prev) => {
                if (nextList.length <= 1) return null;
                return prev && nextList.some((p) => p.ticker === prev) ? prev : null;
              });

              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: {
                  ...prev.itemStatus,
                  [ticker]: servedFromCache ? 'cached' : 'done',
                },
              }));
            }
          } catch (err) {
            if (controller.signal.aborted || reqId !== activeRequestIdRef.current) {
              return;
            }
            const msg =
              err instanceof Error ? err.message : `Network error loading live data for ${ticker}.`;
            setFetchErrors((prev) => [
              ...prev.filter((e) => e.ticker !== ticker),
              { ticker, message: msg },
            ]);
            setFetchProgress((prev) => ({
              ...prev,
              completed: i + 1,
              itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
            }));
          }

          const hasMore = i < queueTickers.length - 1;
          if (hasMore && !servedFromCache) {
            const nextTicker = queueTickers[i + 1];
            const completedWait = await abortablePacingDelay(
              INTER_STOCK_PACING_MS,
              controller.signal,
              (remainingMs) => {
                if (reqId !== activeRequestIdRef.current) return;
                setFetchProgress((prev) => ({
                  ...prev,
                  phase: 'pacing',
                  currentTicker: nextTicker,
                  pacingRemainingMs: remainingMs,
                  statusMessage: `Polite delay before fetching ${nextTicker} to prevent rate limits`,
                }));
              },
            );
            if (!completedWait) return;
          }
        }

        if (warningsCollected.length > 0 && reqId === activeRequestIdRef.current) {
          setPeerImportNotice({
            kind: 'warning',
            message: warningsCollected.join(' '),
          });
        }
        void refreshAdminStatusFromServer(effectiveToken);
      } finally {
        if (reqId === activeRequestIdRef.current) {
          setIsLoadingPeers(false);
          setFetchProgress(IDLE_PROGRESS_STATE);
        }
      }
    },
    [refreshAdminStatusFromServer],
  );

  // Startup: hydrate shared Turso/SQLite DB + browser IndexedDB ONLY (zero external Screener/Yahoo/AI fetches)
  useEffect(() => {
    let cancelled = false;

    async function hydrateWorkspace() {
      const [localStored, serverBoot] = await Promise.all([
        loadLocalWorkspaceFromDb(),
        fetch('/api/workspace/bootstrap')
          .then((res) => (res.ok ? (res.json() as Promise<WorkspaceBootstrapResponse>) : null))
          .catch(() => null),
      ]);
      if (cancelled) return;

      if (serverBoot) {
        setAdminStatus(serverBoot.adminStatus);

        const knownGuidanceTickers =
          serverBoot.guidanceTickers ?? Object.keys(serverBoot.guidanceByTicker);
        serverGuidanceTickersRef.current = new Set(knownGuidanceTickers);
        for (const t of Object.keys(serverBoot.guidanceByTicker)) {
          hydratedGuidanceTickersRef.current.add(t);
        }

        // Compute browser-only items not yet in Turso/SQLite so the user can one-click sync
        const unsyncedPeers: Record<string, CompanyPeerData> = {};
        for (const [ticker, peer] of Object.entries(localStored.peersByTicker)) {
          if (!serverBoot.peersByTicker[ticker] && isFullCachedPeer(peer)) {
            unsyncedPeers[ticker] = peer;
          }
        }
        const localGuidance = loadStoredGuidanceMap();
        const unsyncedGuidance: Record<string, ManagementGuidance> = {};
        for (const [ticker, g] of Object.entries(localGuidance)) {
          if (!serverGuidanceTickersRef.current.has(ticker)) {
            unsyncedGuidance[ticker] = g;
          }
        }
        const serverListIds = new Set(serverBoot.savedPeerLists.map((l) => l.id));
        const unsyncedLists = localStored.savedPeerLists.filter((l) => !serverListIds.has(l.id));

        localOnlyDataRef.current = {
          peers: unsyncedPeers,
          guidance: unsyncedGuidance,
          lists: unsyncedLists,
        };
        setUnsyncedLocalCount(
          Object.keys(unsyncedPeers).length +
            Object.keys(unsyncedGuidance).length +
            unsyncedLists.length,
        );

        // Merge DB-first while retaining fresh full peers already hydrated in browser IndexedDB
        const mergedPeers = mergeBootstrapPeersWithLocalCache(
          localStored.peersByTicker,
          serverBoot.peersByTicker,
        );
        localCacheByTickerRef.current = mergedPeers;
        setCachedPeersByTicker(mergedPeers);

        if (Object.keys(serverBoot.guidanceByTicker).length > 0) {
          setGuidanceByTicker((prev) => ({
            ...prev,
            ...serverBoot.guidanceByTicker,
          }));
        }

        const mergedListsById = new Map<string, SavedPeerList>();
        for (const l of localStored.savedPeerLists) {
          mergedListsById.set(l.id, {
            ...l,
            source: 'local',
            visibility: l.visibility ?? 'public',
          });
        }
        for (const l of serverBoot.savedPeerLists) {
          mergedListsById.set(l.id, {
            ...l,
            source: 'admin',
            ownerLabel: l.ownerLabel || 'Admin',
            visibility: l.visibility ?? 'public',
          });
        }
        const mergedLists = sortSavedPeerLists(Array.from(mergedListsById.values()));
        setSavedPeerLists(mergedLists);

        if (serverBoot.chartSettings) {
          const cs = serverBoot.chartSettings;
          if (shouldAdoptSavedChartPanes(cs)) {
            setPanes(cs.panes);
            setHasCustomizedPanes(true);
          } else {
            setPanes(DEFAULT_PANES);
            setHasCustomizedPanes(false);
            if (cs.hasCustomizedPanes !== false) {
              // Auto-upgrade stale legacy auto-saved server settings (e.g., old 6-pane layout)
              // to canonical 24-metric sector-adaptive defaults so the DB stays clean.
              void fetch('/api/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  chartSettings: {
                    ...cs,
                    panes: DEFAULT_PANES,
                    hasCustomizedPanes: false,
                  },
                }),
              }).catch(() => {
                // Non-fatal background upgrade
              });
            }
          }
          setTimeframe(cs.timeframe);
          setFairComparison(cs.fairComparison);
          setMultiYAxis(cs.multiYAxis);
          setReportingLagEnabled(cs.reportingLagEnabled);
          setShowGuidanceOverlay(cs.showGuidanceOverlay);
        }

        setLocalCacheStatus({
          cachedPeerCount: Object.keys(mergedPeers).length,
          savedListCount: mergedLists.length,
          lastSavedAt: serverBoot.lastUpdatedAt ?? localStored.lastSavedAt,
          source: serverBoot.driver === 'turso' ? 'turso' : 'sqlite',
        });
      } else {
        localCacheByTickerRef.current = localStored.peersByTicker;
        setCachedPeersByTicker(localStored.peersByTicker);
        setSavedPeerLists(localStored.savedPeerLists);

        setLocalCacheStatus({
          cachedPeerCount: Object.keys(localStored.peersByTicker).length,
          savedListCount: localStored.savedPeerLists.length,
          lastSavedAt: localStored.lastSavedAt,
          source: localStored.supported ? 'indexeddb' : 'memory',
        });
      }

      hasHydratedSettingsRef.current = true;
    }

    void hydrateWorkspace();
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-sync Admin catalog lists whenever Admin authentication transitions (loads private Admin lists on sign-in and clears them on sign-out)
  const prevAdminAuthRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (prevAdminAuthRef.current === null) {
      prevAdminAuthRef.current = adminStatus.authenticated;
      if (!adminStatus.authenticated) return;
    } else if (prevAdminAuthRef.current === adminStatus.authenticated) {
      return;
    } else {
      prevAdminAuthRef.current = adminStatus.authenticated;
    }

    let cancelled = false;
    async function syncAdminPeerLists() {
      try {
        const headers: HeadersInit = {};
        if (adminStatus.authenticated) {
          const token = await resolveActiveAdminToken();
          if (token) headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch('/api/peer-lists', { headers });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { savedPeerLists?: SavedPeerList[] };
        if (!Array.isArray(data.savedPeerLists) || cancelled) return;

        setSavedPeerLists((prev) => {
          const localOnly = prev.filter((l) => !isAdminManagedPeerList(l));
          const mergedById = new Map<string, SavedPeerList>();
          for (const l of localOnly) {
            mergedById.set(l.id, l);
          }
          for (const l of data.savedPeerLists ?? []) {
            mergedById.set(l.id, {
              ...l,
              source: 'admin',
              ownerLabel: l.ownerLabel || 'Admin',
              visibility: l.visibility ?? 'public',
            });
          }
          return sortSavedPeerLists(Array.from(mergedById.values()));
        });
      } catch {
        // Non-fatal background refresh
      }
    }

    void syncAdminPeerLists();
    return () => {
      cancelled = true;
    };
  }, [adminStatus.authenticated, resolveActiveAdminToken]);

  const availableMetrics = useMemo(
    () => getAvailableMetricOptions(peers, customMetrics),
    [peers, customMetrics],
  );

  const defaultPanesForBasket = useMemo(
    () => buildDefaultChartPanes(peers.length > 0 ? availableMetrics : undefined),
    [peers.length, availableMetrics],
  );

  // Sync default panes cleanly for the active basket (e.g. Retail vs Banks) or reconcile custom panes without duplicates
  useEffect(() => {
    if (peers.length === 0) {
      if (!hasCustomizedPanes) {
        setPanes((prev) => {
          const same =
            prev.length === DEFAULT_PANES.length &&
            prev.every((p, idx) => p.metric === DEFAULT_PANES[idx]?.metric);
          return same ? prev : DEFAULT_PANES;
        });
      }
      return;
    }
    if (availableMetrics.length === 0) return;
    setPanes((prev) => {
      const target = hasCustomizedPanes
        ? reconcileChartPanesForAvailable(prev, availableMetrics)
        : defaultPanesForBasket;
      const same =
        prev.length === target.length &&
        prev.every((p, idx) => p.metric === target[idx]?.metric);
      return same ? prev : target;
    });
  }, [peers.length, availableMetrics, hasCustomizedPanes, defaultPanesForBasket]);

  const credibilityByTicker = useMemo(() => {
    const map: Record<string, GuidanceCredibilitySummary> = {};
    for (const peer of peers) {
      map[peer.ticker] = computeGuidanceCredibility(
        peer,
        guidanceByTicker[peer.ticker] ?? null,
      );
    }
    return map;
  }, [peers, guidanceByTicker]);

  const projectedColumnsByTicker = useMemo(() => {
    const map: Record<string, ProjectedPeriodColumn[]> = {};
    for (const peer of peers) {
      map[peer.ticker] = computeProjectedColumnsFromGuidance(
        peer,
        guidanceByTicker[peer.ticker] ?? null,
      );
    }
    return map;
  }, [peers, guidanceByTicker]);

  const handleAddTickers = (rawInput: string) => {
    const parsed = parseRawTickerInput(rawInput);
    if (parsed.length === 0) {
      setValidationError('Enter valid NSE ticker symbols separated by commas or spaces.');
      return;
    }

    const invalid = parsed.filter((t) => !/^[A-Z0-9&-]{1,20}$/.test(t));
    if (invalid.length > 0) {
      setValidationError(
        `Invalid ticker format: ${invalid.join(', ')}. Use standard NSE/BSE symbols (e.g., DMART, TCS).`,
      );
      return;
    }

    const merged = Array.from(new Set([...tickers, ...parsed]));

    if (merged.length < 1) {
      setTickers(merged);
      setValidationError('Enter at least 1 valid Indian ticker symbol to analyze.');
      return;
    }

    setValidationError(null);
    setIsLauncherOpen(false);
    setTickers(merged);
    void saveActiveTickersToLocalDb(merged);
    if (merged.length > 1) {
      setSoloTicker(null);
    }
    void loadPeers(merged);
  };

  const handleRemoveTicker = (tickerToRemove: string) => {
    const next = tickers.filter((t) => t !== tickerToRemove);
    setTickers(next);
    void saveActiveTickersToLocalDb(next);
    setHiddenTickers((prev) => {
      const copy = new Set(prev);
      copy.delete(tickerToRemove);
      return copy;
    });
    setSoloTicker((prev) => (prev === tickerToRemove || next.length <= 1 ? null : prev));

    if (next.length < 1) {
      abortControllerRef.current?.abort();
      activeRequestIdRef.current++;
      setPeers([]);
      peersRef.current = [];
      setFetchErrors([]);
      setFocalTicker(null);
      setActiveListId(null);
      setIsLauncherOpen(true);
      setValidationError(null);
      setIsLoadingPeers(false);
      setFetchProgress(IDLE_PROGRESS_STATE);
      return;
    }

    setValidationError(null);
    const remainingPeers = orderPeersByTickers(
      peersRef.current.filter((p) => next.includes(p.ticker)),
      next,
    );
    peersRef.current = remainingPeers;
    setPeers(remainingPeers);
    setFocalTicker((prev) =>
      prev && remainingPeers.some((p) => p.ticker === prev)
        ? prev
        : remainingPeers[0]?.ticker ?? next[0] ?? null,
    );
  };

  const handleClearAll = () => {
    abortControllerRef.current?.abort();
    activeRequestIdRef.current++;
    setTickers([]);
    void saveActiveTickersToLocalDb([]);
    setPeers([]);
    peersRef.current = [];
    setFetchErrors([]);
    setValidationError(null);
    setPeerImportNotice(null);
    setFocalTicker(null);
    setSoloTicker(null);
    setHiddenTickers(new Set());
    setActiveListId(null);
    setIsLauncherOpen(true);
    setIsLoadingPeers(false);
    setFetchProgress(IDLE_PROGRESS_STATE);
  };

  const handleOpenStudyList = (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => {
    const targetTickers = Array.from(new Set(params.tickers));
    if (targetTickers.length === 0) return;

    setValidationError(null);
    setPeerImportNotice(null);
    setFetchErrors([]);
    setHiddenTickers(new Set());
    setSoloTicker(null);
    setActiveListId(params.listId ?? null);
    setTickers(targetTickers);
    setIsNotesHubOpen(false);
    setIsScreenerOpen(false);
    setIsLauncherOpen(false);
    void saveActiveTickersToLocalDb(targetTickers);

    if (params.mode === 'cached-only') {
      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;
      setFetchProgress(IDLE_PROGRESS_STATE);

      const summaryTickers = getSummaryOnlyTickers(targetTickers, localCacheByTickerRef.current);
      if (summaryTickers.length === 0) {
        setIsLoadingPeers(false);
        const cachedPeers = orderPeersByTickers(
          targetTickers
            .map((t) => localCacheByTickerRef.current[t])
            .filter((p): p is CompanyPeerData => isFullCachedPeer(p)),
          targetTickers,
        );
        peersRef.current = cachedPeers;
        setPeers(cachedPeers);
        setFocalTicker(cachedPeers[0]?.ticker ?? targetTickers[0] ?? null);
        void hydrateGuidanceForTickers(targetTickers);
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsLoadingPeers(true);
      void (async () => {
        try {
          await Promise.all([
            hydrateFullStocksFromServer(summaryTickers, controller.signal),
            hydrateGuidanceForTickers(targetTickers, controller.signal),
          ]);
          if (reqId !== activeRequestIdRef.current) return;
          const hydratedPeers = orderPeersByTickers(
            targetTickers
              .map((t) => localCacheByTickerRef.current[t])
              .filter((p): p is CompanyPeerData => isFullCachedPeer(p)),
            targetTickers,
          );
          peersRef.current = hydratedPeers;
          setPeers(hydratedPeers);
          setFocalTicker(hydratedPeers[0]?.ticker ?? targetTickers[0] ?? null);
        } finally {
          if (reqId === activeRequestIdRef.current) {
            setIsLoadingPeers(false);
          }
        }
      })();
      return;
    }

    setFocalTicker(targetTickers[0] ?? null);
    void loadPeers(targetTickers);
  };

  const handleFetchMissingTickers = (missingTickers: string[]) => {
    if (missingTickers.length === 0) return;
    setValidationError(null);
    void loadPeers(tickers, { refresh: false, onlyTickers: missingTickers });
  };

  const handleFetchPeerList = useCallback(
    async (params: {
      tickers: string[];
      listId?: string | null;
      listName?: string | null;
      tokenOverride?: string | null;
    }) => {
      const uniqueTickers = Array.from(new Set(params.tickers));
      if (uniqueTickers.length === 0) return;

      const listLabel = params.listName?.trim() || 'peer group';
      const effectiveToken =
        params.tokenOverride !== undefined
          ? params.tokenOverride
          : await resolveActiveAdminToken();

      const queueTickers = uniqueTickers.filter((t) => !localCacheByTickerRef.current[t]);

      if (queueTickers.length === 0) {
        setPeerImportNotice({
          kind: 'success',
          message: `All ${uniqueTickers.length} ${
            uniqueTickers.length === 1 ? 'stock' : 'stocks'
          } in "${listLabel}" are already fetched — click Open to study.`,
        });
        return;
      }

      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const initialStatus: Record<string, PeerQueueItemStatus> = {};
      for (const t of queueTickers) {
        initialStatus[t] = 'pending';
      }

      setValidationError(null);
      setPeerImportNotice(null);
      setFetchProgress({
        active: true,
        total: queueTickers.length,
        completed: 0,
        currentTicker: queueTickers[0],
        phase: 'fetching',
        pacingRemainingMs: 0,
        statusMessage: `Fetching ${queueTickers[0]} (1 of ${queueTickers.length})…`,
        tickers: queueTickers,
        itemStatus: initialStatus,
        listId: params.listId ?? null,
        listName: params.listName ?? null,
      });

      let successCount = 0;
      let failedCount = 0;
      const failedTickers: string[] = [];

      try {
        for (let i = 0; i < queueTickers.length; i++) {
          if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
            return;
          }

          const ticker = queueTickers[i];
          setFetchProgress((prev) => ({
            ...prev,
            currentTicker: ticker,
            phase: 'fetching',
            pacingRemainingMs: 0,
            statusMessage: `Fetching ${ticker} (${i + 1} of ${queueTickers.length})…`,
            itemStatus: { ...prev.itemStatus, [ticker]: 'fetching' },
          }));

          let servedFromCache = false;
          try {
            const headers: HeadersInit = { 'Content-Type': 'application/json' };
            if (effectiveToken) {
              headers.Authorization = `Bearer ${effectiveToken}`;
            }

            const res = await fetch('/api/peer', {
              method: 'POST',
              headers,
              signal: controller.signal,
              body: JSON.stringify({ ticker, range: '5y', refresh: false }),
            });

            const payload = (await res.json()) as Partial<SinglePeerApiResponse> & {
              error?: string;
              rateLimited?: boolean;
              requiresAdmin?: boolean;
            };

            if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
              return;
            }

            if (res.status === 401 && payload.requiresAdmin) {
              setFetchProgress(IDLE_PROGRESS_STATE);
              setAdminModal({
                open: true,
                reason:
                  payload.error ||
                  `Admin access is required to fetch uncached stocks in "${listLabel}" from Screener.in and live price feeds.`,
                pendingAction: (freshToken) => {
                  void handleFetchPeerList({
                    ...params,
                    tickers: queueTickers.slice(i),
                    tokenOverride: freshToken,
                  });
                },
              });
              return;
            }

            if (!res.ok || !payload.peer) {
              failedCount += 1;
              failedTickers.push(ticker);
              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
              }));
            } else {
              servedFromCache = payload.fromCache === true;
              successCount += 1;
              const fetchedPeer = payload.peer;

              const nextCache = {
                ...localCacheByTickerRef.current,
                [fetchedPeer.ticker]: fetchedPeer,
              };
              localCacheByTickerRef.current = nextCache;
              setCachedPeersByTicker(nextCache);
              const totalCached = Object.keys(nextCache).length;
              void savePeersToLocalDb([fetchedPeer]).then((savedAt) => {
                setLocalCacheStatus((prev) => ({
                  ...prev,
                  cachedPeerCount: totalCached,
                  lastSavedAt: savedAt ?? fetchedPeer.fetchedAt,
                }));
              });

              if (peersRef.current.some((p) => p.ticker === fetchedPeer.ticker)) {
                const updatedPeers = peersRef.current.map((p) =>
                  p.ticker === fetchedPeer.ticker ? fetchedPeer : p,
                );
                peersRef.current = updatedPeers;
                setPeers(updatedPeers);
              }

              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: {
                  ...prev.itemStatus,
                  [ticker]: servedFromCache ? 'cached' : 'done',
                },
              }));
            }
          } catch {
            if (controller.signal.aborted || reqId !== activeRequestIdRef.current) {
              return;
            }
            failedCount += 1;
            failedTickers.push(ticker);
            setFetchProgress((prev) => ({
              ...prev,
              completed: i + 1,
              itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
            }));
          }

          const hasMore = i < queueTickers.length - 1;
          if (hasMore && !servedFromCache) {
            const nextTicker = queueTickers[i + 1];
            const completedWait = await abortablePacingDelay(
              INTER_STOCK_PACING_MS,
              controller.signal,
              (remainingMs) => {
                if (reqId !== activeRequestIdRef.current) return;
                setFetchProgress((prev) => ({
                  ...prev,
                  phase: 'pacing',
                  currentTicker: nextTicker,
                  pacingRemainingMs: remainingMs,
                  statusMessage: `Polite delay before fetching ${nextTicker} to prevent rate limits`,
                }));
              },
            );
            if (!completedWait) return;
          }
        }

        if (reqId === activeRequestIdRef.current) {
          if (failedCount === 0) {
            setPeerImportNotice({
              kind: 'success',
              message: `Fetched ${successCount} ${
                successCount === 1 ? 'stock' : 'stocks'
              } for "${listLabel}" — click Open to start your study.`,
            });
          } else {
            setPeerImportNotice({
              kind: 'warning',
              message: `Fetched ${successCount} of ${queueTickers.length} stocks for "${listLabel}" (${failedCount} failed: ${failedTickers
                .slice(0, 5)
                .join(', ')}${failedTickers.length > 5 ? '…' : ''}).`,
            });
          }
          void refreshAdminStatusFromServer(effectiveToken);
        }
      } finally {
        if (reqId === activeRequestIdRef.current) {
          setFetchProgress(IDLE_PROGRESS_STATE);
        }
      }
    },
    [resolveActiveAdminToken, refreshAdminStatusFromServer],
  );

  const executeRefetchPeerList = useCallback(
    async (
      params: {
        tickers: string[];
        listId?: string | null;
        listName?: string | null;
      },
      token: string,
    ) => {
      const queueTickers = Array.from(new Set(params.tickers));
      if (queueTickers.length === 0) return;

      const listLabel = params.listName?.trim() || 'peer group';

      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const initialStatus: Record<string, PeerQueueItemStatus> = {};
      for (const t of queueTickers) {
        initialStatus[t] = 'pending';
      }

      setValidationError(null);
      setPeerImportNotice(null);
      setFetchProgress({
        active: true,
        total: queueTickers.length,
        completed: 0,
        currentTicker: queueTickers[0],
        phase: 'fetching',
        pacingRemainingMs: 0,
        statusMessage: `Refetching ${queueTickers[0]} (1 of ${queueTickers.length})…`,
        tickers: queueTickers,
        itemStatus: initialStatus,
        listId: params.listId ?? null,
        listName: params.listName ?? null,
      });

      let successCount = 0;
      let failedCount = 0;
      const failedTickers: string[] = [];

      try {
        for (let i = 0; i < queueTickers.length; i++) {
          if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
            return;
          }

          const ticker = queueTickers[i];
          setFetchProgress((prev) => ({
            ...prev,
            currentTicker: ticker,
            phase: 'fetching',
            pacingRemainingMs: 0,
            statusMessage: `Refetching ${ticker} (${i + 1} of ${queueTickers.length})…`,
            itemStatus: { ...prev.itemStatus, [ticker]: 'fetching' },
          }));

          let skippedCooldown = false;
          try {
            const res = await fetch(`/api/stocks/${encodeURIComponent(ticker)}/refetch`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              signal: controller.signal,
              body: JSON.stringify({ scope: 'all', range: '5y' }),
            });

            const payload = (await res.json()) as Partial<StockRefetchResponse> & {
              error?: string;
              rateLimited?: boolean;
              requiresAdmin?: boolean;
            };

            if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
              return;
            }

            if (res.status === 401 && payload.requiresAdmin) {
              setAdminTokenState(null);
              setAdminStatus((prev) => ({ ...prev, authenticated: false }));
              setFetchProgress(IDLE_PROGRESS_STATE);
              setAdminModal({
                open: true,
                reason:
                  payload.error ||
                  `Admin session expired. Sign in again to refetch "${listLabel}".`,
                pendingAction: (freshToken) => {
                  void executeRefetchPeerList(
                    {
                      ...params,
                      tickers: queueTickers.slice(i),
                    },
                    freshToken,
                  );
                },
              });
              return;
            }

            if (!res.ok || !payload.peer) {
              failedCount += 1;
              failedTickers.push(ticker);
              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
              }));
            } else {
              skippedCooldown = payload.skippedCooldown === true;
              successCount += 1;
              const updatedPeer = payload.peer;

              const nextCache = {
                ...localCacheByTickerRef.current,
                [updatedPeer.ticker]: updatedPeer,
              };
              localCacheByTickerRef.current = nextCache;
              setCachedPeersByTicker(nextCache);
              const totalCached = Object.keys(nextCache).length;
              void savePeersToLocalDb([updatedPeer]).then((savedAt) => {
                setLocalCacheStatus((prev) => ({
                  ...prev,
                  cachedPeerCount: totalCached,
                  lastSavedAt: savedAt ?? updatedPeer.fetchedAt,
                }));
              });

              if (peersRef.current.some((p) => p.ticker === updatedPeer.ticker)) {
                const updatedPeers = peersRef.current.map((p) =>
                  p.ticker === updatedPeer.ticker ? updatedPeer : p,
                );
                peersRef.current = updatedPeers;
                setPeers(updatedPeers);
              }

              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: {
                  ...prev.itemStatus,
                  [ticker]: skippedCooldown ? 'cached' : 'done',
                },
              }));
            }
          } catch {
            if (controller.signal.aborted || reqId !== activeRequestIdRef.current) {
              return;
            }
            failedCount += 1;
            failedTickers.push(ticker);
            setFetchProgress((prev) => ({
              ...prev,
              completed: i + 1,
              itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
            }));
          }

          const hasMore = i < queueTickers.length - 1;
          if (hasMore && !skippedCooldown) {
            const nextTicker = queueTickers[i + 1];
            const completedWait = await abortablePacingDelay(
              INTER_STOCK_PACING_MS,
              controller.signal,
              (remainingMs) => {
                if (reqId !== activeRequestIdRef.current) return;
                setFetchProgress((prev) => ({
                  ...prev,
                  phase: 'pacing',
                  currentTicker: nextTicker,
                  pacingRemainingMs: remainingMs,
                  statusMessage: `Polite delay before refetching ${nextTicker} to prevent rate limits`,
                }));
              },
            );
            if (!completedWait) return;
          }
        }

        if (reqId === activeRequestIdRef.current) {
          if (failedCount === 0) {
            setPeerImportNotice({
              kind: 'success',
              message: `Refetched fundamentals & prices for ${successCount} ${
                successCount === 1 ? 'stock' : 'stocks'
              } in "${listLabel}" and saved to shared DB.`,
            });
          } else {
            setPeerImportNotice({
              kind: 'warning',
              message: `Refetched ${successCount} of ${queueTickers.length} stocks for "${listLabel}" (${failedCount} failed: ${failedTickers
                .slice(0, 5)
                .join(', ')}${failedTickers.length > 5 ? '…' : ''}).`,
            });
          }
          void refreshAdminStatusFromServer(token);
        }
      } finally {
        if (reqId === activeRequestIdRef.current) {
          setFetchProgress(IDLE_PROGRESS_STATE);
        }
      }
    },
    [setAdminTokenState, refreshAdminStatusFromServer],
  );

  const handleRefetchPeerList = useCallback(
    (params: { tickers: string[]; listId?: string | null; listName?: string | null }) => {
      const listLabel = params.listName?.trim() || 'this peer list';
      requireAdminThen(
        `Admin access is required to refetch fundamentals and weekly prices for "${listLabel}".`,
        (token) => {
          void executeRefetchPeerList(params, token);
        },
      );
    },
    [requireAdminThen, executeRefetchPeerList],
  );

  const upsertLocalOnlyPeerList = (list: SavedPeerList, noticeMessage?: string): SavedPeerList => {
    const normalized: SavedPeerList = {
      ...list,
      visibility: list.visibility ?? 'public',
      source: 'local',
    };
    setSavedPeerLists((prev) => {
      const next = sortSavedPeerLists([
        ...prev.filter((item) => item.id !== normalized.id),
        normalized,
      ]);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
        lastSavedAt: normalized.updatedAt,
      }));
      return next;
    });
    void savePeerListToLocalDb(normalized);
    if (noticeMessage) {
      setPeerImportNotice({ kind: 'success', message: noticeMessage });
    }
    return normalized;
  };

  const upsertAdminPeerList = (list: SavedPeerList, noticeMessage?: string): SavedPeerList => {
    const normalized: SavedPeerList = {
      ...list,
      visibility: list.visibility ?? 'public',
      ownerLabel: list.ownerLabel || 'Admin',
      source: 'admin',
    };
    setSavedPeerLists((prev) => {
      const next = sortSavedPeerLists([
        ...prev.filter((item) => item.id !== normalized.id),
        normalized,
      ]);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
        lastSavedAt: normalized.updatedAt,
      }));
      return next;
    });

    void resolveActiveAdminToken().then(async (token) => {
      if (!token) {
        setValidationError('Admin sign-in is required to save changes to Admin peer lists.');
        return;
      }
      try {
        const res = await fetch('/api/peer-lists', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(normalized),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setValidationError(
            data.error || 'Admin authorization is required to modify shared Admin peer lists.',
          );
          return;
        }
        await refreshAdminStatusFromServer(token);
      } catch {
        setValidationError('Unable to reach server to save Admin peer list.');
      }
    });

    if (noticeMessage) {
      setPeerImportNotice({ kind: 'success', message: noticeMessage });
    }
    return normalized;
  };

  const handleCreatePeerList = (input: {
    name: string;
    tickers: string[];
    sectorTag?: string;
    notes?: string;
    sourceIndustryPath?: string;
    sourceIndustryName?: string;
    visibility?: PeerListVisibility;
  }): SavedPeerList | null => {
    const cleanTickers = Array.from(new Set(input.tickers));
    const cleanName = input.name.trim().slice(0, 140);
    if (!cleanName || cleanTickers.length === 0) return null;

    const now = new Date().toISOString();
    const visibility: PeerListVisibility = input.visibility === 'private' ? 'private' : 'public';
    const listId = `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newList: SavedPeerList = {
      id: listId,
      name: cleanName,
      tickers: cleanTickers,
      ...(input.sectorTag?.trim() ? { sectorTag: input.sectorTag.trim().slice(0, 100) } : {}),
      ...(input.notes?.trim() ? { notes: input.notes.trim().slice(0, 400) } : {}),
      ...(input.sourceIndustryPath
        ? { sourceIndustryPath: input.sourceIndustryPath.slice(0, 160) }
        : {}),
      ...(input.sourceIndustryName
        ? { sourceIndustryName: input.sourceIndustryName.slice(0, 100) }
        : {}),
      visibility,
      pinned: false,
      cloneCount: 0,
      ...(adminStatus.authenticated
        ? {
            ownerId: user?.uid ?? 'admin',
            ownerLabel: 'Admin',
            source: 'admin' as const,
          }
        : user
          ? {
              ownerId: user.uid,
              ownerName: user.displayName || user.email?.split('@')[0] || 'Investor',
              source: 'firestore' as const,
            }
          : { source: 'local' as const }),
      createdAt: now,
      updatedAt: now,
    };

    if (adminStatus.authenticated) {
      return upsertAdminPeerList(
        newList,
        `Saved ${visibility} Admin peer list "${newList.name}" (${newList.tickers.length} ${
          newList.tickers.length === 1 ? 'stock' : 'stocks'
        }).`,
      );
    }

    if (user) {
      void createPeerListInCloud({
        id: listId,
        name: newList.name,
        tickers: newList.tickers,
        sectorTag: newList.sectorTag,
        notes: newList.notes,
        sourceIndustryPath: newList.sourceIndustryPath,
        sourceIndustryName: newList.sourceIndustryName,
        visibility,
        pinned: false,
      })
        .then(() => {
          setPeerImportNotice({
            kind: 'success',
            message: `Saved custom ${visibility} peer list "${newList.name}" (${newList.tickers.length} ${
              newList.tickers.length === 1 ? 'stock' : 'stocks'
            }) to your Google account.`,
          });
        })
        .catch(() => {
          setValidationError(
            `Unable to save "${newList.name}" to cloud right now. Please try again.`,
          );
        });
      return newList;
    }

    return upsertLocalOnlyPeerList(
      newList,
      `Saved custom peer list "${newList.name}" (${newList.tickers.length} ${
        newList.tickers.length === 1 ? 'stock' : 'stocks'
      }) locally in this browser.`,
    );
  };

  const handleSaveFromMarketExplorer = (
    payload: SaveMarketPeerListPayload,
  ): SavedPeerList | null => {
    const saved = handleCreatePeerList({
      name: payload.name,
      tickers: payload.tickers,
      sectorTag: payload.sectorTag,
      notes: payload.notes,
      sourceIndustryPath: payload.sourceIndustryPath,
      sourceIndustryName: payload.sourceIndustryName,
      visibility: 'public',
    });
    if (!saved) return null;

    if (payload.openStudyAfterSave) {
      const cachedCount = saved.tickers.filter((t) =>
        Boolean(localCacheByTickerRef.current[t]),
      ).length;
      handleOpenStudyList({
        tickers: saved.tickers,
        listId: saved.id,
        mode: cachedCount === saved.tickers.length ? 'cached-only' : 'fetch-missing',
      });
    }
    return saved;
  };

  const handleSaveCurrentBasketAsList = (
    name: string,
    sectorTag?: string,
    visibility?: PeerListVisibility,
  ): SavedPeerList | null => {
    if (tickers.length === 0) return null;
    const saved = handleCreatePeerList({
      name,
      tickers,
      sectorTag,
      visibility: visibility ?? 'public',
    });
    if (saved) {
      setActiveListId(saved.id);
    }
    return saved;
  };

  const handleUpdatePeerList = (updated: SavedPeerList) => {
    const allowed = canModifyPeerList(updated, {
      isAdminAuthenticated: adminStatus.authenticated,
      currentUserId: user?.uid ?? null,
    });
    if (!allowed) {
      setValidationError(
        `Peer list "${updated.name}" is managed by Admin and cannot be modified. Use "Copy & Edit" to save your own custom peer list.`,
      );
      return;
    }

    if (isAdminManagedPeerList(updated)) {
      upsertAdminPeerList(updated, `Updated Admin peer list "${updated.name}".`);
      return;
    }

    if (user && updated.source === 'firestore') {
      void updatePeerListInCloud(updated)
        .then(() => {
          setPeerImportNotice({
            kind: 'success',
            message: `Updated cloud peer list "${updated.name}" (${updated.visibility === 'private' ? 'Private' : 'Public'}).`,
          });
        })
        .catch(() => {
          setValidationError(`Unable to update "${updated.name}" in cloud.`);
        });
      return;
    }
    upsertLocalOnlyPeerList(updated, `Updated custom peer list "${updated.name}".`);
  };

  const handleDeletePeerList = (id: string) => {
    const target = effectivePeerLists.find((l) => l.id === id);
    if (!target) return;

    const allowed = canModifyPeerList(target, {
      isAdminAuthenticated: adminStatus.authenticated,
      currentUserId: user?.uid ?? null,
    });
    if (!allowed) {
      setValidationError(
        `Peer list "${target.name}" is managed by Admin and cannot be deleted.`,
      );
      return;
    }

    if (activeListId === id) {
      setActiveListId(null);
    }

    if (user && target.source === 'firestore') {
      void deletePeerListInCloud(id)
        .then(() => {
          setPeerImportNotice({
            kind: 'success',
            message: `Deleted cloud peer list "${target.name}".`,
          });
        })
        .catch(() => {
          setValidationError(`Unable to delete "${target.name}" from cloud.`);
        });
      return;
    }

    if (isAdminManagedPeerList(target)) {
      setSavedPeerLists((prev) => {
        const next = prev.filter((item) => item.id !== id);
        setLocalCacheStatus((status) => ({
          ...status,
          savedListCount: next.length,
        }));
        return next;
      });
      void resolveActiveAdminToken().then(async (token) => {
        if (!token) {
          setValidationError('Admin sign-in is required to delete Admin peer lists.');
          return;
        }
        try {
          const res = await fetch(`/api/peer-lists/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            setValidationError(data.error || 'Unable to delete Admin peer list.');
            return;
          }
          await refreshAdminStatusFromServer(token);
        } catch {
          setValidationError('Unable to reach server to delete Admin peer list.');
        }
      });
      setPeerImportNotice({ kind: 'success', message: `Deleted Admin list "${target.name}".` });
      return;
    }

    setSavedPeerLists((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
      }));
      return next;
    });
    void deletePeerListFromLocalDb(id);
    setPeerImportNotice({ kind: 'success', message: `Deleted custom list "${target.name}".` });
  };

  const handleDuplicatePeerList = (id: string) => {
    const original = effectivePeerLists.find((l) => l.id === id);
    if (!original) return;
    handleCreatePeerList({
      name: `${original.name} (Copy)`,
      tickers: original.tickers,
      sectorTag: original.sectorTag,
      notes: original.notes,
      sourceIndustryPath: original.sourceIndustryPath,
      sourceIndustryName: original.sourceIndustryName,
      visibility: adminStatus.authenticated ? (original.visibility ?? 'public') : 'private',
    });
  };

  const handleTogglePinPeerList = (id: string) => {
    const target = effectivePeerLists.find((l) => l.id === id);
    if (!target) return;
    handleUpdatePeerList({
      ...target,
      pinned: !target.pinned,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleClonePublicPeerList = async (sourceList: SavedPeerList): Promise<void> => {
    if (!user) {
      const signedIn = await signInWithGoogle();
      if (!signedIn) return;
    }
    try {
      const cloned = await clonePublicPeerList(sourceList);
      setPeerImportNotice({
        kind: 'success',
        message: `Cloned "${sourceList.name}" into My Peer Lists as "${cloned.name}".`,
      });
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to clone public peer list right now.',
      );
    }
  };

  const handleSyncLocalListsToCloud = async (): Promise<void> => {
    if (!user || localOnlyLists.length === 0) return;
    let syncedCount = 0;
    for (const list of localOnlyLists) {
      try {
        await createPeerListInCloud({
          name: list.name,
          tickers: list.tickers,
          sectorTag: list.sectorTag,
          notes: list.notes,
          sourceIndustryPath: list.sourceIndustryPath,
          sourceIndustryName: list.sourceIndustryName,
          visibility: list.visibility ?? 'public',
          pinned: Boolean(list.pinned),
        });
        syncedCount++;
      } catch {
        // Continue syncing remaining lists
      }
    }
    if (syncedCount > 0) {
      setPeerImportNotice({
        kind: 'success',
        message: `Synced ${syncedCount} local peer ${syncedCount === 1 ? 'list' : 'lists'} to your Google cloud account.`,
      });
    }
  };

  const handleLoadGuidanceSnapshots = useCallback(
    async (ticker: string): Promise<GuidanceArchiveSnapshot[] | null> => {
      try {
        const res = await fetch(`/api/stocks/${encodeURIComponent(ticker)}/guidance/snapshots`);
        if (!res.ok) return null;
        const data = (await res.json()) as { snapshots?: GuidanceArchiveSnapshot[] };
        if (Array.isArray(data.snapshots)) {
          setSnapshotsByTicker((prev) => ({
            ...prev,
            [ticker]: data.snapshots!,
          }));
          return data.snapshots;
        }
      } catch {
        // Non-fatal
      }
      return null;
    },
    [],
  );

  const executeGranularRefetch = useCallback(
    async (scope: RefetchScope, token: string) => {
      if (tickers.length < 1) {
        setValidationError('Enter at least 1 company ticker to refetch data.');
        return;
      }

      const scopeLabels: Record<RefetchScope, string> = {
        fundamentals: 'Fundamentals (Screener.in)',
        prices: 'Weekly Prices (Yahoo / Moneycontrol / Groww)',
        guidance: 'AI Management Guidance (preserving manual entries)',
        all: 'Fundamentals & Prices',
      };

      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const queueTickers =
        scope === 'guidance'
          ? peersRef.current.map((p) => p.ticker)
          : [...tickers];

      if (queueTickers.length === 0) {
        setValidationError('Load at least 1 stock before refetching guidance.');
        return;
      }

      const initialStatus: Record<string, PeerQueueItemStatus> = {};
      for (const t of queueTickers) initialStatus[t] = 'pending';

      setValidationError(null);
      setIsLauncherOpen(false);
      setIsLoadingPeers(true);
      setRefetchingScope(scope);
      setFetchProgress({
        active: true,
        total: queueTickers.length,
        completed: 0,
        currentTicker: queueTickers[0],
        phase: 'fetching',
        pacingRemainingMs: 0,
        statusMessage: `Refetching ${scopeLabels[scope]} for ${queueTickers[0]} (1 of ${queueTickers.length})…`,
        tickers: queueTickers,
        itemStatus: initialStatus,
      });

      const warnings: string[] = [];
      let updatedCount = 0;
      let archivedCount = 0;

      try {
        for (let i = 0; i < queueTickers.length; i++) {
          if (reqId !== activeRequestIdRef.current || controller.signal.aborted) return;
          const ticker = queueTickers[i];

          setFetchProgress((prev) => ({
            ...prev,
            currentTicker: ticker,
            phase: 'fetching',
            pacingRemainingMs: 0,
            statusMessage: `Refetching ${scopeLabels[scope]} for ${ticker} (${i + 1} of ${queueTickers.length})…`,
            itemStatus: { ...prev.itemStatus, [ticker]: 'fetching' },
          }));

          try {
            const peerObj = peersRef.current.find((p) => p.ticker === ticker);
            const bodyPayload: Record<string, unknown> = {
              scope,
              range: '5y',
            };
            if (scope === 'guidance' && peerObj) {
              const baseline = getLatestTtmBaseline(peerObj);
              bodyPayload.companyName = peerObj.companyName;
              bodyPayload.ttmSalesCr = baseline.sales;
              bodyPayload.ttmOpmPct = baseline.opmPct;
              bodyPayload.ttmNetProfitCr = baseline.netProfit;
              bodyPayload.ttmEps = baseline.eps;
              bodyPayload.latestPrice = peerObj.latestPrice;
              bodyPayload.recentQuarters = extractRecentQuartersForApi(peerObj);
              bodyPayload.latestFyLabel = getLatestFyLabel(peerObj);
            }

            const res = await fetch(`/api/stocks/${encodeURIComponent(ticker)}/refetch`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              signal: controller.signal,
              body: JSON.stringify(bodyPayload),
            });

            const payload = (await res.json()) as Partial<StockRefetchResponse> & {
              error?: string;
              rateLimited?: boolean;
              requiresAdmin?: boolean;
            };

            if (reqId !== activeRequestIdRef.current || controller.signal.aborted) return;

            if (res.status === 401 && payload.requiresAdmin) {
              setAdminTokenState(null);
              setAdminStatus((prev) => ({ ...prev, authenticated: false }));
              setAdminModal({
                open: true,
                reason: payload.error || 'Admin session expired. Sign in again to refetch.',
                pendingAction: (freshToken) => void executeGranularRefetch(scope, freshToken),
              });
              return;
            }

            if (!res.ok) {
              const msg = payload.error || `Failed to refetch ${scope} for ${ticker}.`;
              if (scope === 'guidance') {
                setGuidanceErrors((prev) => ({ ...prev, [ticker]: msg }));
              } else {
                setFetchErrors((prev) => [
                  ...prev.filter((e) => e.ticker !== ticker),
                  { ticker, message: msg, rateLimited: payload.rateLimited || res.status === 429 },
                ]);
              }
              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
              }));
            } else {
              updatedCount++;
              if (payload.warning) warnings.push(payload.warning);

              if (payload.peer) {
                const updatedPeer = payload.peer;
                const nextCache = {
                  ...localCacheByTickerRef.current,
                  [updatedPeer.ticker]: updatedPeer,
                };
                localCacheByTickerRef.current = nextCache;
                setCachedPeersByTicker(nextCache);
                void savePeersToLocalDb([updatedPeer]);

                const nextList = orderPeersByTickers(
                  [...peersRef.current.filter((p) => p.ticker !== ticker), updatedPeer],
                  tickers,
                );
                peersRef.current = nextList;
                setPeers(nextList);
                setFetchErrors((prev) => prev.filter((e) => e.ticker !== ticker));
              }

              if (payload.guidance) {
                const normalized = normalizeManagementGuidance(payload.guidance);
                setGuidanceByTicker((prev) => ({
                  ...prev,
                  [ticker]: normalized,
                }));
                setGuidanceErrors((prev) => {
                  const next = { ...prev };
                  delete next[ticker];
                  return next;
                });
                if (payload.archivedSnapshot) {
                  archivedCount++;
                }
                void handleLoadGuidanceSnapshots(ticker);
              }

              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: {
                  ...prev.itemStatus,
                  [ticker]: payload.skippedCooldown ? 'cached' : 'done',
                },
              }));
            }
          } catch (err) {
            if (controller.signal.aborted || reqId !== activeRequestIdRef.current) return;
            const msg = err instanceof Error ? err.message : `Failed to refetch ${scope} for ${ticker}.`;
            setFetchErrors((prev) => [
              ...prev.filter((e) => e.ticker !== ticker),
              { ticker, message: msg },
            ]);
            setFetchProgress((prev) => ({
              ...prev,
              completed: i + 1,
              itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
            }));
          }

          if (i < queueTickers.length - 1) {
            const nextTicker = queueTickers[i + 1];
            const okWait = await abortablePacingDelay(
              INTER_STOCK_PACING_MS,
              controller.signal,
              (remainingMs) => {
                if (reqId !== activeRequestIdRef.current) return;
                setFetchProgress((prev) => ({
                  ...prev,
                  phase: 'pacing',
                  currentTicker: nextTicker,
                  pacingRemainingMs: remainingMs,
                  statusMessage: `Polite delay before refetching ${nextTicker}`,
                }));
              },
            );
            if (!okWait) return;
          }
        }

        if (reqId === activeRequestIdRef.current) {
          if (warnings.length > 0) {
            setPeerImportNotice({ kind: 'warning', message: warnings.join(' ') });
          } else if (updatedCount > 0) {
            const extra =
              scope === 'guidance'
                ? archivedCount > 0
                  ? ` (${archivedCount} prior AI ${archivedCount === 1 ? 'snapshot' : 'snapshots'} archived; manual/document entries preserved)`
                  : ' (manual/document entries preserved)'
                : '';
            setPeerImportNotice({
              kind: 'success',
              message: `Refetched ${scopeLabels[scope]} for ${updatedCount} ${
                updatedCount === 1 ? 'stock' : 'stocks'
              } and saved to shared DB${extra}.`,
            });
          }
          void refreshAdminStatusFromServer(token);
        }
      } finally {
        if (reqId === activeRequestIdRef.current) {
          setIsLoadingPeers(false);
          setRefetchingScope(null);
          setFetchProgress(IDLE_PROGRESS_STATE);
        }
      }
    },
    [tickers, setAdminTokenState, handleLoadGuidanceSnapshots, refreshAdminStatusFromServer],
  );

  const handleGranularRefetch = (scope: RefetchScope) => {
    const actionLabel: Record<RefetchScope, string> = {
      fundamentals: 'refetch Screener.in fundamentals',
      prices: 'refetch weekly prices from Yahoo / Moneycontrol / Groww',
      guidance: 'refetch AI management guidance',
      all: 'refetch fundamentals and weekly prices',
    };
    requireAdminThen(`Admin access is required to ${actionLabel[scope]}.`, (token) => {
      void executeGranularRefetch(scope, token);
    });
  };

  const handleSyncLocalToDb = () => {
    requireAdminThen(
      'Admin access is required to copy browser-cached stocks, guidance, and peer lists into the shared database.',
      (token) => {
        void (async () => {
          try {
            const payload = localOnlyDataRef.current;
            const res = await fetch('/api/db/import-local', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                peers: payload.peers,
                guidanceByTicker: payload.guidance,
                savedPeerLists: payload.lists,
              }),
            });
            const data = (await res.json()) as {
              importedStocks?: number;
              importedGuidance?: number;
              importedLists?: number;
              adminStatus?: AdminAuthStatus;
              error?: string;
            };
            if (!res.ok) {
              throw new Error(data.error || 'Failed to sync local data into database.');
            }
            if (data.adminStatus) {
              setAdminStatus(data.adminStatus);
            }
            localOnlyDataRef.current = { peers: {}, guidance: {}, lists: [] };
            setUnsyncedLocalCount(0);
            setPeerImportNotice({
              kind: 'success',
              message: `Synced ${data.importedStocks ?? 0} stocks, ${data.importedGuidance ?? 0} guidance records, and ${data.importedLists ?? 0} peer lists from browser IndexedDB into shared DB.`,
            });
          } catch (err) {
            setValidationError(
              err instanceof Error ? err.message : 'Unable to sync local data to database.',
            );
          }
        })();
      },
    );
  };

  const handleRetryTicker = (ticker: string) => {
    setValidationError(null);
    requireAdminThen(`Admin access is required to refetch ${ticker}.`, (token) => {
      void loadPeers(tickers, { refresh: true, onlyTickers: [ticker], tokenOverride: token });
    });
  };

  const handleStopFetching = () => {
    abortControllerRef.current?.abort();
    activeRequestIdRef.current++;
    setIsLoadingPeers(false);
    setFetchProgress(IDLE_PROGRESS_STATE);
  };

  const handleOpenImportHtml = (targetTicker?: string) => {
    setHtmlImportModal({
      open: true,
      targetTicker: targetTicker ?? null,
    });
  };

  const handleOpenImportPriceCsv = (targetTicker?: string) => {
    setPriceCsvModal({
      open: true,
      targetTicker: targetTicker ?? focalTicker ?? peersRef.current[0]?.ticker ?? null,
    });
  };

  const handlePriceCsvImportSuccess = (result: ImportPriceCsvResponse) => {
    const nextPeers = peersRef.current.map((peer) => {
      if (peer.ticker !== result.ticker) return peer;
      return {
        ...peer,
        weeklyPrices: result.weeklyPrices,
        latestPrice: result.latestPrice ?? peer.latestPrice,
        priceHistoryStatus: 'live' as const,
        priceSource: 'csv' as const,
        sourceNote: `Weekly prices imported from CSV (${result.dateRangeLabel})`,
      };
    });
    peersRef.current = nextPeers;
    setPeers(nextPeers);
    setFocalTicker(result.ticker);
    const updatedPeer = nextPeers.find((p) => p.ticker === result.ticker);
    if (updatedPeer) {
      const nextCache = {
        ...localCacheByTickerRef.current,
        [updatedPeer.ticker]: updatedPeer,
      };
      localCacheByTickerRef.current = nextCache;
      setCachedPeersByTicker(nextCache);
      const cachedCount = Object.keys(nextCache).length;
      void savePeersToLocalDb([updatedPeer]).then((savedAt) => {
        setLocalCacheStatus((prev) => ({
          ...prev,
          cachedPeerCount: cachedCount,
          lastSavedAt: savedAt ?? new Date().toISOString(),
          source: 'indexeddb',
        }));
      });
    }
    setPeerImportNotice({
      kind: 'success',
      message: `Imported ${result.weeklyPrices.length} weekly price bars for ${result.ticker} from CSV (${result.dateRangeLabel}) and saved locally.`,
    });
  };

  const handleHtmlImportSuccess = (result: {
    peers: CompanyPeerData[];
    warnings: string[];
    errors: PeerFetchError[];
  }) => {
    const importedTickers = result.peers.map((p) => p.ticker);
    const mergedTickers = Array.from(new Set([...tickers, ...importedTickers]));
    const allowedSet = new Set(mergedTickers);

    const byTicker = new Map<string, CompanyPeerData>();
    for (const existing of peersRef.current) {
      if (allowedSet.has(existing.ticker)) {
        byTicker.set(existing.ticker, existing);
      }
    }
    for (const imported of result.peers) {
      if (allowedSet.has(imported.ticker)) {
        byTicker.set(imported.ticker, imported);
      }
    }

    const nextPeers = orderPeersByTickers(Array.from(byTicker.values()), mergedTickers);
    peersRef.current = nextPeers;
    setTickers(mergedTickers);
    setPeers(nextPeers);
    setIsLauncherOpen(false);
    setValidationError(null);

    if (result.peers.length > 0) {
      const cacheCopy = { ...localCacheByTickerRef.current };
      for (const p of result.peers) {
        cacheCopy[p.ticker] = p;
      }
      localCacheByTickerRef.current = cacheCopy;
      setCachedPeersByTicker(cacheCopy);
      const cachedCount = Object.keys(cacheCopy).length;
      void savePeersToLocalDb(result.peers).then((savedAt) => {
        setLocalCacheStatus((prev) => ({
          ...prev,
          cachedPeerCount: cachedCount,
          lastSavedAt: savedAt ?? new Date().toISOString(),
          source: 'indexeddb',
        }));
      });
    }
    void saveActiveTickersToLocalDb(mergedTickers);

    const importedSet = new Set(importedTickers);
    setFetchErrors((prev) => [
      ...prev.filter((err) => allowedSet.has(err.ticker) && !importedSet.has(err.ticker)),
      ...result.errors,
    ]);

    if (importedTickers[0] && allowedSet.has(importedTickers[0])) {
      setFocalTicker(importedTickers[0]);
      if (soloTicker !== null && nextPeers.length > 1) {
        setSoloTicker(importedTickers[0]);
      }
    }

    const screenerOnlyTickers = result.peers
      .filter((p) => p.priceHistoryStatus === 'unavailable')
      .map((p) => p.ticker);
    const withPricesTickers = result.peers
      .filter((p) => p.priceHistoryStatus !== 'unavailable')
      .map((p) => p.ticker);

    if (screenerOnlyTickers.length > 0 || result.warnings.length > 0) {
      const parts: string[] = [];
      if (withPricesTickers.length > 0) {
        parts.push(
          `Imported ${withPricesTickers.join(', ')} from saved Screener HTML with live weekly prices.`,
        );
      }
      if (screenerOnlyTickers.length > 0) {
        parts.push(
          `Imported ${screenerOnlyTickers.join(', ')} in Screener-only fundamentals mode (live weekly prices unavailable — use Price CSV to add prices).`,
        );
      }
      setPeerImportNotice({
        kind: 'warning',
        message: parts.join(' ') || result.warnings.join(' '),
      });
    } else {
      setPeerImportNotice({
        kind: 'success',
        message: `Imported ${importedTickers.join(', ')} from saved Screener.in HTML with live 5Y weekly prices.`,
      });
    }
  };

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

  const handleAddPaneWithMetric = (metric: MetricKey) => {
    setHasCustomizedPanes(true);
    setPanes((prev) => [...prev, { id: `pane-${Date.now()}-${prev.length}`, metric }]);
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

  const isDefaultPanes = useMemo(
    () =>
      panes.length === defaultPanesForBasket.length &&
      panes.every((p, idx) => p.metric === defaultPanesForBasket[idx]?.metric),
    [panes, defaultPanesForBasket],
  );

  const handleOpenExternalPrompt = useCallback(
    (ticker?: string, reason?: string, scope: 'single' | 'batch' = 'single') => {
      setExternalPromptModal({
        open: true,
        ticker: ticker ?? focalTicker ?? peers[0]?.ticker ?? null,
        scope,
        apiErrorReason: reason ?? null,
      });
    },
    [focalTicker, peers],
  );

  const handleFetchGuidance = useCallback(
    async (
      peer: CompanyPeerData,
      refresh = false,
      autoOpenOnError = true,
      tokenOverride?: string | null,
    ): Promise<{ ok: boolean; error?: string; requiresAdmin?: boolean }> => {
      const effectiveToken =
        tokenOverride !== undefined ? tokenOverride : adminTokenRef.current;

      setGuidanceLoading((prev) => ({ ...prev, [peer.ticker]: true }));
      setGuidanceErrors((prev) => {
        const next = { ...prev };
        delete next[peer.ticker];
        return next;
      });

      const baseline = getLatestTtmBaseline(peer);
      const recentQuarters = extractRecentQuartersForApi(peer);
      const latestFyLabel = getLatestFyLabel(peer);

      try {
        const headers: HeadersInit = { 'Content-Type': 'application/json' };
        if (effectiveToken) {
          headers.Authorization = `Bearer ${effectiveToken}`;
        }

        const res = await fetch('/api/guidance', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            ticker: peer.ticker,
            companyName: peer.companyName,
            ttmSalesCr: baseline.sales,
            ttmOpmPct: baseline.opmPct,
            ttmNetProfitCr: baseline.netProfit,
            ttmEps: baseline.eps,
            latestPrice: peer.latestPrice,
            recentQuarters,
            latestFyLabel,
            refresh,
          }),
        });

        const data = (await res.json()) as ManagementGuidance & {
          error?: string;
          requiresAdmin?: boolean;
        };

        if (res.status === 401 && data.requiresAdmin) {
          setAdminModal({
            open: true,
            reason:
              data.error ||
              `Admin access is required to ${refresh ? 'refetch' : 'extract'} AI guidance for ${peer.ticker}.`,
            pendingAction: (freshToken) => {
              void handleFetchGuidance(peer, refresh, autoOpenOnError, freshToken);
            },
          });
          return { ok: false, error: data.error, requiresAdmin: true };
        }

        if (!res.ok) {
          throw new Error(data.error || `Guidance extraction failed (HTTP ${res.status}).`);
        }

        const normalized = normalizeManagementGuidance(data);
        setGuidanceByTicker((prev) => ({
          ...prev,
          [peer.ticker]: refresh
            ? normalized
            : mergeManagementGuidance(prev[peer.ticker], normalized),
        }));
        void handleLoadGuidanceSnapshots(peer.ticker);
        void refreshAdminStatusFromServer(effectiveToken);
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to extract management guidance right now.';
        setGuidanceErrors((prev) => ({ ...prev, [peer.ticker]: msg }));
        if (autoOpenOnError) {
          setExternalPromptModal({
            open: true,
            ticker: peer.ticker,
            scope: 'single',
            apiErrorReason: msg,
          });
        }
        return { ok: false, error: msg };
      } finally {
        setGuidanceLoading((prev) => ({ ...prev, [peer.ticker]: false }));
      }
    },
    [handleLoadGuidanceSnapshots, refreshAdminStatusFromServer],
  );

  const handleRestoreGuidanceSnapshot = useCallback(
    (ticker: string, snapshotId: string) => {
      requireAdminThen(
        `Admin access is required to restore an archived AI guidance snapshot for ${ticker}.`,
        (token) => {
          void (async () => {
            try {
              const res = await fetch(
                `/api/admin/stocks/${encodeURIComponent(ticker)}/guidance/restore/${encodeURIComponent(snapshotId)}`,
                {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${token}` },
                },
              );
              const data = (await res.json()) as {
                guidance?: ManagementGuidance;
                error?: string;
              };
              if (!res.ok || !data.guidance) {
                throw new Error(data.error || 'Failed to restore archived AI snapshot.');
              }
              setGuidanceByTicker((prev) => ({
                ...prev,
                [ticker]: normalizeManagementGuidance(data.guidance!),
              }));
              setExternalImportNotice({
                kind: 'success',
                message: `Restored archived AI guidance snapshot for ${ticker} (manual & document entries preserved).`,
              });
              void handleLoadGuidanceSnapshots(ticker);
            } catch (err) {
              setExternalImportNotice({
                kind: 'error',
                message:
                  err instanceof Error ? err.message : 'Unable to restore guidance snapshot.',
              });
            }
          })();
        },
      );
    },
    [requireAdminThen, handleLoadGuidanceSnapshots],
  );

  const handleExtractAllGuidance = async () => {
    let firstFailure: { ticker: string; error: string } | null = null;
    let failedCount = 0;

    for (let i = 0; i < peers.length; i += 2) {
      const batch = peers.slice(i, i + 2);
      const results = await Promise.all(
        batch.map(async (p) => ({
          ticker: p.ticker,
          res: await handleFetchGuidance(p, false, false),
        })),
      );
      if (results.some((item) => item.res.requiresAdmin)) {
        return;
      }
      for (const item of results) {
        if (!item.res.ok) {
          failedCount++;
          if (!firstFailure) {
            firstFailure = {
              ticker: item.ticker,
              error: item.res.error || 'Live guidance API unavailable.',
            };
          }
        }
      }
    }

    if (firstFailure) {
      setExternalPromptModal({
        open: true,
        ticker: firstFailure.ticker,
        scope: failedCount > 1 && peers.length > 1 ? 'batch' : 'single',
        apiErrorReason: firstFailure.error,
      });
    }
  };

  const handleAddGuidanceEntry = (
    peer: CompanyPeerData,
    input: NewGuidanceEntryInput,
  ) => {
    const periodEndDate = resolveGuidancePeriodDate(input.periodLabel, input.frequency);
    const isHistorical = isHistoricalPeriodForPeer(
      peer,
      input.metric,
      periodEndDate,
      input.frequency,
    );
    const range = normalizeGuidanceRange(input.low, input.high, input.mid, input.rawPhrase);

    const initialSnapshot: GuidanceRevisionSnapshot = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      asOfQuarter: input.asOfQuarter,
      reportedDate: input.reportedDate,
      low: range.low,
      mid: range.mid,
      high: range.high,
      ...(range.rawPhrase ? { rawPhrase: range.rawPhrase } : {}),
      direction: 'initial',
      guidanceBasis: input.guidanceBasis,
      ...(input.derivationBasis ? { derivationBasis: input.derivationBasis } : {}),
      speaker: input.speaker,
      ...(input.speakerName ? { speakerName: input.speakerName } : {}),
      ...(input.speakerDesignation ? { speakerDesignation: input.speakerDesignation } : {}),
      sourceType: input.sourceType,
      sourceTitle: input.sourceTitle,
      ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
      quote: input.quote,
    };

    const newEntry: GuidancePeriodEntry = {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      metric: input.metric,
      frequency: input.frequency,
      periodLabel: input.periodLabel,
      periodEndDate,
      valueType: input.valueType,
      currentRange: range,
      isHistorical,
      guidanceBasis: input.guidanceBasis,
      ...(input.derivationBasis ? { derivationBasis: input.derivationBasis } : {}),
      derivedFromDriverIds: input.derivedFromDriverIds,
      revisions: [initialSnapshot],
      origin: 'manual',
    };

    setGuidanceByTicker((prev) => {
      const existing = prev[peer.ticker];
      const base: ManagementGuidance = existing
        ? {
            ...existing,
            entries: [...existing.entries, newEntry],
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          }
        : {
            ticker: peer.ticker,
            companyName: peer.companyName,
            horizonLabel: input.periodLabel,
            targets: {
              salesGrowthPct: null,
              opmPct: null,
              netProfitGrowthPct: null,
              epsTarget: null,
            },
            entries: [newEntry],
            drivers: [],
            statements: [],
            sources: [],
            sourceSummary: `${input.asOfQuarter} · ${input.sourceTitle}`,
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          };

      const synced = syncGuidanceSummaryFromEntries(base);
      persistGuidanceToServer(peer.ticker, synced);
      return {
        ...prev,
        [peer.ticker]: synced,
      };
    });
  };

  const handleAppendRevision = (
    ticker: string,
    entryId: string,
    snapshotInput: Omit<GuidanceRevisionSnapshot, 'id' | 'direction'>,
  ) => {
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const updatedEntries = existing.entries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const newSnap: GuidanceRevisionSnapshot = {
          ...snapshotInput,
          id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          direction: 'initial',
        };
        const ordered = recomputeRevisionDirections([...entry.revisions, newSnap]);
        const latest = ordered[ordered.length - 1];
        const nextBasis = latest.guidanceBasis ?? entry.guidanceBasis ?? 'direct';
        const nextDerivation = latest.derivationBasis || entry.derivationBasis;
        return {
          ...entry,
          guidanceBasis: nextBasis,
          ...(nextDerivation ? { derivationBasis: nextDerivation } : {}),
          currentRange: normalizeGuidanceRange(
            latest.low,
            latest.high,
            latest.mid,
            latest.rawPhrase ?? entry.currentRange.rawPhrase,
          ),
          revisions: ordered,
          origin: entry.origin === 'document' ? ('document' as const) : ('manual' as const),
        };
      });

      const synced = syncGuidanceSummaryFromEntries({
        ...existing,
        entries: updatedEntries,
        extractedAt: new Date().toISOString(),
        isUserCustomized: true,
      });
      persistGuidanceToServer(ticker, synced);
      return {
        ...prev,
        [ticker]: synced,
      };
    });
  };

  const handleDeleteGuidanceEntry = (ticker: string, entryId: string) => {
    if (activeTrailSelection?.ticker === ticker && activeTrailSelection?.entryId === entryId) {
      setActiveTrailSelection(null);
    }
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const remaining = existing.entries.filter((e) => e.id !== entryId);
      const nextGuidance = syncGuidanceSummaryFromEntries({
        ...existing,
        entries: remaining,
        ...(remaining.length === 0
          ? {
              targets: {
                salesGrowthPct: null,
                opmPct: null,
                netProfitGrowthPct: null,
                epsTarget: null,
              },
            }
          : {}),
      });

      persistGuidanceToServer(ticker, nextGuidance);
      return { ...prev, [ticker]: nextGuidance };
    });
  };

  const handleAddGuidanceDriver = (
    peer: CompanyPeerData,
    input: NewGuidanceDriverInput,
  ) => {
    const newDriver: GuidanceDriverReference = {
      id: `drv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...input,
      origin: 'manual',
    };

    setGuidanceByTicker((prev) => {
      const existing = prev[peer.ticker];
      const base: ManagementGuidance = existing
        ? {
            ...existing,
            drivers: [...existing.drivers, newDriver],
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          }
        : {
            ticker: peer.ticker,
            companyName: peer.companyName,
            horizonLabel: 'FY27E',
            targets: {
              salesGrowthPct: null,
              opmPct: null,
              netProfitGrowthPct: null,
              epsTarget: null,
            },
            entries: [],
            drivers: [newDriver],
            statements: [],
            sources: [],
            sourceSummary: `${input.sourceTitle} (${input.sourceDate})`,
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          };

      const synced = syncGuidanceSummaryFromEntries(base);
      persistGuidanceToServer(peer.ticker, synced);
      return {
        ...prev,
        [peer.ticker]: synced,
      };
    });
  };

  const handleDeleteGuidanceDriver = (ticker: string, driverId: string) => {
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const nextDrivers = existing.drivers.filter((d) => d.id !== driverId);
      const nextEntries = existing.entries.map((entry) => ({
        ...entry,
        derivedFromDriverIds: entry.derivedFromDriverIds.filter((id) => id !== driverId),
      }));

      const synced = syncGuidanceSummaryFromEntries({
        ...existing,
        drivers: nextDrivers,
        entries: nextEntries,
      });
      persistGuidanceToServer(ticker, synced);
      return {
        ...prev,
        [ticker]: synced,
      };
    });
  };

  const handleSaveWorkspaceJson = () => {
    const mergedPeersByTicker: Record<string, CompanyPeerData> = {};
    for (const [ticker, peer] of Object.entries(localCacheByTickerRef.current)) {
      if (isFullCachedPeer(peer)) {
        mergedPeersByTicker[ticker] = peer;
      }
    }
    for (const peer of peersRef.current) {
      mergedPeersByTicker[peer.ticker] = peer;
    }

    const jsonText = createWorkspaceExportJson({
      activeTickers: tickers,
      peersByTicker: mergedPeersByTicker,
      guidanceByTicker,
      savedPeerLists,
    });
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `equitypeerpace-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    const peerCount = Object.keys(mergedPeersByTicker).length;
    setPeerImportNotice({
      kind: 'success',
      message: `Saved EquityPeerPace workspace JSON (${peerCount} ${
        peerCount === 1 ? 'stock' : 'stocks'
      }, ${savedPeerLists.length} peer ${
        savedPeerLists.length === 1 ? 'list' : 'lists'
      }, and guidance history) to your computer.`,
    });
  };

  const handleExportHtmlSnapshot = () => {
    const activePeers = peersRef.current;
    if (activePeers.length === 0) return;

    const exportedAt = new Date().toISOString();
    const html = generateReadOnlySnapshotHtml({
      peers: activePeers,
      panes,
      timeframe,
      fairComparison,
      multiYAxis,
      reportingLagDays,
      focalTicker,
      soloTicker: activeSoloTicker,
      hiddenTickers: Array.from(hiddenTickers),
      showGuidanceOverlay,
      guidanceByTicker,
      customMetrics,
      exportedAt,
    });

    const filename = getSnapshotExportFilename(
      activePeers.map((p) => p.ticker),
      exportedAt,
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setPeerImportNotice({
      kind: 'success',
      message: `Exported self-contained read-only HTML snapshot (${filename}) for ${activePeers.length} ${
        activePeers.length === 1 ? 'stock' : 'stocks'
      } and ${panes.length} interactive chart panes.`,
    });
  };

  const handleLoadWorkspaceJson = (rawJsonText: string) => {
    try {
      const parsed = parseWorkspaceImportJson(rawJsonText);
      setValidationError(null);

      let nextSavedListsCount = savedPeerLists.length;
      if (parsed.savedListCount > 0) {
        const mergedById = new Map<string, SavedPeerList>();
        for (const existing of savedPeerLists) {
          mergedById.set(existing.id, existing);
        }
        for (const importedList of parsed.savedPeerLists) {
          mergedById.set(importedList.id, importedList);
        }
        const mergedLists = sortSavedPeerLists(Array.from(mergedById.values()));
        nextSavedListsCount = mergedLists.length;
        setSavedPeerLists(mergedLists);
        void saveAllPeerListsToLocalDb(parsed.savedPeerLists);
      }

      // Merge imported stocks into local IndexedDB cache
      if (parsed.peerCount > 0) {
        const mergedCache: Record<string, CompanyPeerData> = {
          ...localCacheByTickerRef.current,
          ...parsed.peersByTicker,
        };
        localCacheByTickerRef.current = mergedCache;
        setCachedPeersByTicker(mergedCache);

        const nextTickers =
          parsed.activeTickers.length > 0 ? parsed.activeTickers : Object.keys(parsed.peersByTicker);
        const orderedPeers = orderPeersByTickers(Object.values(mergedCache), nextTickers);

        abortControllerRef.current?.abort();
        activeRequestIdRef.current++;
        setIsLoadingPeers(false);
        setFetchProgress(IDLE_PROGRESS_STATE);
        setFetchErrors([]);
        setHiddenTickers(new Set());
        setSoloTicker(null);
        setTickers(nextTickers);
        peersRef.current = orderedPeers;
        setPeers(orderedPeers);
        setFocalTicker(orderedPeers[0]?.ticker ?? nextTickers[0] ?? null);
        setIsLauncherOpen(false);

        const totalCached = Object.keys(mergedCache).length;
        void Promise.all([
          savePeersToLocalDb(Object.values(parsed.peersByTicker)),
          saveActiveTickersToLocalDb(nextTickers),
        ]).then(([savedAt]) => {
          setLocalCacheStatus({
            cachedPeerCount: totalCached,
            savedListCount: nextSavedListsCount,
            lastSavedAt: savedAt ?? new Date().toISOString(),
            source: 'imported',
          });
        });
      } else if (parsed.savedListCount > 0) {
        setLocalCacheStatus((prev) => ({
          ...prev,
          savedListCount: nextSavedListsCount,
          lastSavedAt: new Date().toISOString(),
          source: 'imported',
        }));
      }

      if (parsed.guidanceCount > 0) {
        setGuidanceByTicker((prev) => ({
          ...prev,
          ...parsed.guidanceByTicker,
        }));
      }

      const parts: string[] = [];
      if (parsed.peerCount > 0) {
        parts.push(`${parsed.peerCount} ${parsed.peerCount === 1 ? 'stock' : 'stocks'}`);
      }
      if (parsed.savedListCount > 0) {
        parts.push(
          `${parsed.savedListCount} saved peer ${parsed.savedListCount === 1 ? 'list' : 'lists'}`,
        );
      }
      if (parsed.guidanceCount > 0) {
        parts.push(
          `${parsed.guidanceCount} guidance ${parsed.guidanceCount === 1 ? 'record' : 'records'}`,
        );
      }

      setPeerImportNotice({
        kind: 'success',
        message: `Loaded EquityPeerPace workspace: ${parts.join(', ')} saved locally.`,
      });
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to load workspace JSON file.',
      );
    }
  };

  const handleExportGuidanceJson = () => {
    const jsonText = createGuidanceExportJson(guidanceByTicker);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `equitypeerpace-guidance-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportGuidancePdf = async (
    peer: CompanyPeerData,
  ): Promise<{ filename: string; snapshotCount: number }> => {
    const freshSnapshots = await handleLoadGuidanceSnapshots(peer.ticker);
    const archivedSnapshots = freshSnapshots ?? snapshotsByTicker[peer.ticker] ?? [];
    const { exportGuidanceToPdf } = await import('./utils/guidancePdfExport.ts');
    const filename = exportGuidanceToPdf({
      peer,
      guidance: guidanceByTicker[peer.ticker] ?? null,
      credibility: credibilityByTicker[peer.ticker] ?? null,
      archivedSnapshots,
    });
    return { filename, snapshotCount: archivedSnapshots.length };
  };

  const applyParsedGuidanceImport = (result: ParsedExternalGuidanceResult) => {
    setGuidanceByTicker((prev) => {
      const next = { ...prev };
      for (const [ticker, incoming] of Object.entries(result.guidanceByTicker)) {
        const taggedIncoming: ManagementGuidance = {
          ...incoming,
          entries: incoming.entries.map((e) => ({ ...e, origin: e.origin ?? 'document' })),
          drivers: incoming.drivers.map((d) => ({ ...d, origin: d.origin ?? 'document' })),
        };
        const merged = mergeManagementGuidance(prev[ticker], taggedIncoming);
        next[ticker] = merged;
        persistGuidanceToServer(ticker, merged);
      }
      return next;
    });
    setGuidanceErrors((prev) => {
      const next = { ...prev };
      for (const ticker of Object.keys(result.guidanceByTicker)) {
        delete next[ticker];
      }
      return next;
    });
    const tickersImported = Object.keys(result.guidanceByTicker);
    const firstMatched = tickersImported.find((t) => peers.some((p) => p.ticker === t));
    if (firstMatched) {
      handleFocusPeer(firstMatched);
    }
  };

  const handleImportGuidanceJson = (rawJsonText: string): { importedCount: number } => {
    const result = parseExternalLlmGuidanceText(rawJsonText, {
      fallbackTicker: focalTicker ?? peers[0]?.ticker,
      peers,
    });
    applyParsedGuidanceImport(result);
    return { importedCount: result.importedCount };
  };

  const handleConfirmExternalLlmImport = (result: ParsedExternalGuidanceResult) => {
    applyParsedGuidanceImport(result);
    const tickerList = result.summaries.map((s) => s.ticker).join(', ');
    setExternalImportNotice({
      kind: 'success',
      message: `Imported guidance for ${result.importedCount} ${
        result.importedCount === 1 ? 'stock' : 'stocks'
      } (${tickerList}) into shared database (protected as document entries on AI refetch).`,
    });
  };

  const isExtractingAny = Object.values(guidanceLoading).some(Boolean);
  const activeSoloTicker =
    soloTicker && peers.length > 1 && peers.some((p) => p.ticker === soloTicker)
      ? soloTicker
      : null;
  const visiblePeerCount = activeSoloTicker
    ? 1
    : peers.filter((p) => !hiddenTickers.has(p.ticker)).length;
  const isSingleVisible = visiblePeerCount === 1;

  // Resolve active slide-over drawer context
  const drawerContext = useMemo(() => {
    if (!activeTrailSelection) return null;
    const peer = peers.find((p) => p.ticker === activeTrailSelection.ticker) ?? null;
    const guidance = guidanceByTicker[activeTrailSelection.ticker] ?? null;
    if (!peer || !guidance) return null;
    const entry = guidance.entries.find((e) => e.id === activeTrailSelection.entryId) ?? null;
    if (!entry) return null;

    const linkedDriverIdSet = new Set(entry.derivedFromDriverIds);
    const linkedDrivers = guidance.drivers.filter(
      (d) => linkedDriverIdSet.has(d.id) || d.targetMetrics.includes(entry.metric),
    );
    return { peer, guidance, entry, linkedDrivers };
  }, [activeTrailSelection, peers, guidanceByTicker]);

  const activeGuidanceTicker = focalTicker ?? peers[0]?.ticker ?? '';

  const handleOpenTickerFromNotesHub = (ticker: string) => {
    setIsNotesHubOpen(false);
    setIsScreenerOpen(false);
    const inCurrentStudy = peersRef.current.some((p) => p.ticker === ticker);
    if (inCurrentStudy) {
      setIsLauncherOpen(false);
      setFocalTicker(ticker);
      setRequestedPeerMatrixTab({ tab: 'thesis', nonce: Date.now() });
      window.requestAnimationFrame(() => {
        document.getElementById('comparison')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return;
    }
    handleOpenStudyList({ tickers: [ticker], listId: null, mode: 'cached-only' });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col overflow-x-clip transition-colors pb-16 md:pb-0">
      <TopBar
        onExtractAllGuidance={() => void handleExtractAllGuidance()}
        onOpenDocs={() => setIsDocsOpen(true)}
        onOpenFeedback={() =>
          setFeedbackModal({
            open: true,
            tab: 'submit',
            category: 'feature_request',
            ticker: null,
          })
        }
        onOpenAdminModal={() =>
          setAdminModal({ open: true, reason: null, pendingAction: null })
        }
        onGoHome={handleGoHome}
        onOpenNotesHub={() => handleOpenNotesHub(null)}
        onOpenScreener={handleOpenScreener}
        onNavigateSection={handleNavigateToSection}
        onSignOut={() => void handleSignOutAndGoHome()}
        isLauncherOpen={!isNotesHubOpen && !isScreenerOpen && (isLauncherOpen || peers.length === 0)}
        isNotesHubOpen={isNotesHubOpen}
        isScreenerOpen={isScreenerOpen}
        noteCount={notesSummary.totalNoted}
        inBuyZoneCount={notesSummary.inBuyZoneCount}
        adminStatus={adminStatus}
        isExtractingAny={isExtractingAny}
        peerCount={peers.length}
      />

      <PeerBasketBar
        tickers={tickers}
        peers={peers}
        cachedPeersByTicker={cachedPeersByTicker}
        guidanceByTicker={guidanceByTicker}
        savedPeerLists={effectivePeerLists}
        activeListId={activeListId}
        isLauncherOpen={isLauncherOpen || isNotesHubOpen || isScreenerOpen}
        fetchErrors={fetchErrors}
        validationError={validationError}
        importNotice={peerImportNotice}
        isLoading={isLoadingPeers}
        refetchingScope={refetchingScope}
        adminStatus={adminStatus}
        unsyncedLocalCount={unsyncedLocalCount}
        timeframe={timeframe}
        fairComparison={fairComparison}
        multiYAxis={multiYAxis}
        isSingleVisible={isSingleVisible}
        reportingLagEnabled={reportingLagEnabled}
        focalTicker={focalTicker}
        localCacheStatus={localCacheStatus}
        onAddTickers={handleAddTickers}
        onRemoveTicker={handleRemoveTicker}
        onClearAll={handleClearAll}
        onOpenStudyList={handleOpenStudyList}
        onToggleLauncher={() => setIsLauncherOpen((v) => !v)}
        onOpenScreenerMarket={(initialTickers) =>
          setMarketExplorerModal({ open: true, initialTickers })
        }
        onSaveCurrentBasketAsList={handleSaveCurrentBasketAsList}
        onFetchMissingTickers={handleFetchMissingTickers}
        onGranularRefetch={handleGranularRefetch}
        onSyncLocalToDb={handleSyncLocalToDb}
        onOpenImportHtml={handleOpenImportHtml}
        onOpenImportPriceCsv={handleOpenImportPriceCsv}
        onRetryTicker={handleRetryTicker}
        onDismissImportNotice={() => setPeerImportNotice(null)}
        onTimeframeChange={setTimeframe}
        onToggleFairComparison={handleToggleFairComparison}
        onToggleMultiYAxis={handleToggleMultiYAxis}
        onToggleReportingLag={() => setReportingLagEnabled((v) => !v)}
        onFocalTickerChange={handleFocusPeer}
        onSaveWorkspaceJson={handleSaveWorkspaceJson}
        onLoadWorkspaceJson={handleLoadWorkspaceJson}
        onExportHtmlSnapshot={handleExportHtmlSnapshot}
        onRequestStockFetch={(requestedTicker) =>
          setFeedbackModal({
            open: true,
            tab: 'submit',
            category: 'stock_request',
            ticker: requestedTicker ?? null,
          })
        }
      />

      {!isNotesHubOpen && !isScreenerOpen && !isLauncherOpen && peers.length > 0 && (
        <SectionJumpBar
          paneCount={panes.length}
          peerCount={peers.length}
          guidedPeerCount={
            peers.filter((p) => (guidanceByTicker[p.ticker]?.entries?.length ?? 0) > 0).length
          }
          focalTicker={focalTicker}
          collapsedSections={collapsedSections}
          onJumpToSection={handleNavigateToSection}
          onExpandAll={handleExpandAllSections}
          onCollapseAll={handleCollapseAllSections}
        />
      )}

      <main className="flex-1 w-full py-6 space-y-8">
        {(authError || fetchProgress) && (
          <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 space-y-4">
            {authError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 rounded-md"
              >
                <span>{authError}</span>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-xs font-semibold underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <FetchProgressBanner progress={fetchProgress} onStop={handleStopFetching} />
          </div>
        )}

        {isScreenerOpen ? (
          <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6">
            <Suspense
              fallback={
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-16 text-center text-xs text-slate-500 dark:text-slate-400">
                  Loading Guidance Screener…
                </div>
              }
            >
              <GuidanceScreenerHub
                notes={thesisNotes}
                activePeerCount={peers.length}
                onBackHome={handleGoHome}
                onBackToStudy={() => {
                  setIsScreenerOpen(false);
                  setIsLauncherOpen(false);
                }}
                onOpenTickerInStudy={handleOpenTickerFromNotesHub}
                onAddTickerToNotes={(ticker) => handleOpenNotesHub(ticker)}
              />
            </Suspense>
          </div>
        ) : isNotesHubOpen ? (
          <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6">
            <Suspense
              fallback={
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-16 text-center text-xs text-slate-500 dark:text-slate-400">
                  Loading Notes &amp; Buy-Zone Hub…
                </div>
              }
            >
              <GlobalNotesHub
                notes={thesisNotes}
                cachedPeersByTicker={cachedPeersByTicker}
                guidanceByTicker={guidanceByTicker}
                credibilityByTicker={credibilityByTicker}
                syncStatus={notesSyncStatus}
                onUpdateNote={handleUpdateThesisNote}
                onClearNote={handleClearThesisNote}
                onOpenTickerInStudy={handleOpenTickerFromNotesHub}
                onBackHome={handleGoHome}
                activePeerCount={peers.length}
                initialSelectedTicker={notesHubInitialTicker}
                onBackToStudy={() => {
                  setIsNotesHubOpen(false);
                  setIsLauncherOpen(false);
                }}
              />
            </Suspense>
          </div>
        ) : !isLauncherOpen && isLoadingPeers && peers.length === 0 ? (
          /* Clean Skeleton Loading State shown only while an explicitly triggered study fetch resolves its first stock */
          <div
            className="w-full px-2 sm:px-3 lg:px-4 space-y-6"
            aria-busy="true"
            aria-label="Loading live peer financial data"
          >
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 space-y-3">
              <div className="h-5 w-64 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-[360px] w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse" />
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 space-y-3">
              <div className="h-5 w-52 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-[340px] w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse" />
            </div>
            <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="h-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 animate-pulse" />
              <div className="h-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 animate-pulse" />
            </div>
          </div>
        ) : isLauncherOpen || peers.length === 0 ? (
          <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6">
            <PeerStudyLauncher
              savedPeerLists={effectivePeerLists}
              publicPeerLists={publicPeerLists}
              publicGalleryLoaded={publicGalleryLoaded}
              isSignedIn={Boolean(user)}
              isAdminAuthenticated={adminStatus.authenticated}
              currentUserId={user?.uid ?? null}
              currentUserName={user?.displayName || user?.email?.split('@')[0] || null}
              isSigningIn={isSigningIn}
              localOnlyListCount={localOnlyLists.length}
              cachedPeersByTicker={cachedPeersByTicker}
              guidanceByTicker={guidanceByTicker}
              activeStudyPeerCount={peers.length}
              fetchProgress={fetchProgress}
              onReturnToActiveStudy={peers.length > 0 ? () => setIsLauncherOpen(false) : undefined}
              onOpenScreenerMarket={(initialTickers) =>
                setMarketExplorerModal({ open: true, initialTickers })
              }
              onOpenStudyList={handleOpenStudyList}
              onFetchPeerList={handleFetchPeerList}
              onRefetchPeerList={handleRefetchPeerList}
              onStopFetching={handleStopFetching}
              onRequestStockFetch={(requestedTicker) =>
                setFeedbackModal({
                  open: true,
                  tab: 'submit',
                  category: 'stock_request',
                  ticker: requestedTicker ?? null,
                })
              }
              onCreatePeerList={handleCreatePeerList}
              onUpdatePeerList={handleUpdatePeerList}
              onDeletePeerList={handleDeletePeerList}
              onDuplicatePeerList={handleDuplicatePeerList}
              onTogglePinPeerList={handleTogglePinPeerList}
              onClonePublicPeerList={handleClonePublicPeerList}
              onSignInWithGoogle={() => void signInWithGoogle()}
              onSyncLocalListsToCloud={handleSyncLocalListsToCloud}
              onLoadWorkspaceJson={handleLoadWorkspaceJson}
              onOpenImportHtml={() => handleOpenImportHtml()}
            />
          </div>
        ) : (
          <>
            <div className="w-full px-2 sm:px-3 lg:px-4" data-testid="charts-full-width-container">
              <MultiPaneCharts
                peers={peers}
                panes={panes}
                timeframe={timeframe}
                fairComparison={fairComparison}
                multiYAxis={multiYAxis}
                reportingLagDays={reportingLagDays}
                focalTicker={focalTicker}
                soloTicker={activeSoloTicker}
                hiddenTickers={hiddenTickers}
                guidanceByTicker={guidanceByTicker}
                showGuidanceOverlay={showGuidanceOverlay}
                onToggleGuidanceOverlay={() => setShowGuidanceOverlay((v) => !v)}
                onOpenGuidanceTrail={(ticker, entryId) =>
                  setActiveTrailSelection({ ticker, entryId })
                }
                onTogglePeerVisibility={handleTogglePeerVisibility}
                onSelectSolo={handleSelectSolo}
                onPaneMetricChange={handlePaneMetricChange}
                onAddPane={handleAddPane}
                onRemovePane={handleRemovePane}
                onMovePane={handleMovePane}
                onReorderPanes={handleReorderPanes}
                isDefaultPanes={isDefaultPanes}
                onResetDefaultPanes={handleResetDefaultPanes}
                customMetrics={customMetrics}
                onSaveCustomMetric={handleSaveCustomMetric}
                onDeleteCustomMetric={handleDeleteCustomMetric}
                onAddPaneWithMetric={handleAddPaneWithMetric}
                savedLayouts={savedLayouts}
                onApplyLayout={handleApplyLayout}
                onSaveLayout={handleSaveLayout}
                onDeleteLayout={handleDeleteLayout}
                isCollapsed={Boolean(collapsedSections.charts)}
                onToggleCollapse={() => handleToggleSectionCollapse('charts')}
              />
            </div>

            <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 space-y-8">
              <PeerComparisonMatrix
                peers={peers}
                credibilityByTicker={credibilityByTicker}
                guidanceByTicker={guidanceByTicker}
                focalTicker={focalTicker}
                reportingLagDays={reportingLagDays}
                onFocusPeer={handleFocusPeer}
                thesisNotes={thesisNotes}
                notesSyncStatus={user ? researchSyncStatus : 'local'}
                onUpdateThesisNote={handleUpdateThesisNote}
                onClearThesisNote={handleClearThesisNote}
                requestedTab={requestedPeerMatrixTab}
                isCollapsed={Boolean(collapsedSections.comparison)}
                onToggleCollapse={() => handleToggleSectionCollapse('comparison')}
              />

              <GuidanceSection
                peers={peers}
                guidanceByTicker={guidanceByTicker}
                credibilityByTicker={credibilityByTicker}
                guidanceLoading={guidanceLoading}
                guidanceErrors={guidanceErrors}
                focalTicker={focalTicker}
                onFocusPeer={handleFocusPeer}
                onFetchGuidance={(peer, refresh) => void handleFetchGuidance(peer, refresh)}
                onAddGuidanceEntry={handleAddGuidanceEntry}
                onDeleteGuidanceEntry={handleDeleteGuidanceEntry}
                onAddGuidanceDriver={handleAddGuidanceDriver}
                onDeleteGuidanceDriver={handleDeleteGuidanceDriver}
                onOpenGuidanceTrail={(ticker, entryId) =>
                  setActiveTrailSelection({ ticker, entryId })
                }
                onExportGuidanceJson={handleExportGuidanceJson}
                onExportGuidancePdf={handleExportGuidancePdf}
                onImportGuidanceJson={handleImportGuidanceJson}
                onOpenExternalPrompt={(ticker, reason) =>
                  handleOpenExternalPrompt(ticker, reason, 'single')
                }
                externalNotice={externalImportNotice}
                onDismissExternalNotice={() => setExternalImportNotice(null)}
                archivedSnapshots={snapshotsByTicker[activeGuidanceTicker] ?? []}
                onLoadSnapshots={(ticker) => void handleLoadGuidanceSnapshots(ticker)}
                onRestoreSnapshot={handleRestoreGuidanceSnapshot}
                isAdmin={adminStatus.authenticated}
                isCollapsed={Boolean(collapsedSections.guidance)}
                onToggleCollapse={() => handleToggleSectionCollapse('guidance')}
              />

              <ScreenerTables
                peers={peers}
                activeTicker={focalTicker}
                projectedColumnsByTicker={projectedColumnsByTicker}
                onSelectTicker={handleFocusPeer}
                isCollapsed={Boolean(collapsedSections.financials)}
                onToggleCollapse={() => handleToggleSectionCollapse('financials')}
              />
            </div>
          </>
        )}
      </main>

      <Suspense fallback={null}>
        {drawerContext && (
          <GuidanceTrailDrawer
            peer={drawerContext.peer}
            entry={drawerContext.entry}
            allEntries={drawerContext.guidance.entries}
            linkedDrivers={drawerContext.linkedDrivers}
            onClose={() => setActiveTrailSelection(null)}
            onAppendRevision={handleAppendRevision}
          />
        )}

        {externalPromptModal.open && (
          <ExternalLlmPromptModal
            isOpen={externalPromptModal.open}
            peers={peers}
            initialTicker={externalPromptModal.ticker}
            initialScope={externalPromptModal.scope}
            apiErrorReason={externalPromptModal.apiErrorReason}
            existingGuidanceByTicker={guidanceByTicker}
            onClose={() =>
              setExternalPromptModal((prev) => ({
                ...prev,
                open: false,
                apiErrorReason: null,
              }))
            }
            onConfirmImport={handleConfirmExternalLlmImport}
          />
        )}

        {htmlImportModal.open && (
          <ImportScreenerHtmlModal
            isOpen={htmlImportModal.open}
            targetTicker={htmlImportModal.targetTicker}
            onClose={() => setHtmlImportModal({ open: false, targetTicker: null })}
            onImportSuccess={handleHtmlImportSuccess}
          />
        )}

        {priceCsvModal.open && (
          <ImportPriceCsvModal
            isOpen={priceCsvModal.open}
            peers={peers}
            targetTicker={priceCsvModal.targetTicker}
            onClose={() => setPriceCsvModal({ open: false, targetTicker: null })}
            onImportSuccess={handlePriceCsvImportSuccess}
          />
        )}

        {marketExplorerModal.open && (
          <ScreenerMarketExplorerModal
            isOpen={marketExplorerModal.open}
            cachedPeersByTicker={cachedPeersByTicker}
            initialTickers={marketExplorerModal.initialTickers}
            adminToken={adminToken}
            onRequireAdmin={(reason) =>
              setAdminModal({ open: true, reason, pendingAction: null })
            }
            onGoHome={handleGoHome}
            onClose={() => setMarketExplorerModal({ open: false })}
            onSavePeerList={handleSaveFromMarketExplorer}
          />
        )}

        {adminModal.open && (
          <AdminAccessModal
            open={adminModal.open}
            adminStatus={adminStatus}
            adminToken={adminToken}
            reason={adminModal.reason}
            onClose={() => setAdminModal({ open: false, reason: null, pendingAction: null })}
            onAuthenticated={(token, nextStatus) => {
              setAdminTokenState(token);
              setAdminStatus(nextStatus);
              const pending = adminModal.pendingAction;
              setAdminModal({ open: false, reason: null, pendingAction: null });
              if (pending) {
                pending(token);
              }
            }}
            onLogout={() => {
              setAdminTokenState(null);
              setAdminStatus((prev) => ({
                ...prev,
                authenticated: false,
                unreadInboxCount: undefined,
                pendingStockRequestCount: undefined,
              }));
              void refreshAdminStatusFromServer(null);
              handleGoHome();
            }}
            onInboxCountsChange={(counts) => {
              setAdminStatus((prev) => ({
                ...prev,
                unreadInboxCount: counts.unreadInboxCount,
                pendingStockRequestCount: counts.pendingStockRequestCount,
              }));
            }}
            onStockFetchedFromInbox={(fetchedPeer) => {
              const nextCache = {
                ...localCacheByTickerRef.current,
                [fetchedPeer.ticker]: fetchedPeer,
              };
              localCacheByTickerRef.current = nextCache;
              setCachedPeersByTicker(nextCache);
              void savePeersToLocalDb([fetchedPeer]);
              setLocalCacheStatus((prev) => ({
                ...prev,
                cachedPeerCount: Object.keys(nextCache).length,
                lastSavedAt: fetchedPeer.fetchedAt,
              }));
              if (tickers.includes(fetchedPeer.ticker)) {
                const nextList = orderPeersByTickers(
                  [...peersRef.current.filter((p) => p.ticker !== fetchedPeer.ticker), fetchedPeer],
                  tickers,
                );
                peersRef.current = nextList;
                setPeers(nextList);
              }
            }}
          />
        )}

        {feedbackModal.open && (
          <CommunityFeedbackModal
            isOpen={feedbackModal.open}
            initialTab={feedbackModal.tab}
            initialCategory={feedbackModal.category}
            initialTicker={feedbackModal.ticker}
            activeTickers={tickers}
            focalTicker={focalTicker}
            peerCount={peers.length}
            cachedPeersByTicker={cachedPeersByTicker}
            isAdminAuthenticated={adminStatus.authenticated}
            adminToken={adminToken}
            onOpenAdminLogin={() => {
              setFeedbackModal((prev) => ({ ...prev, open: false }));
              setAdminModal({
                open: true,
                reason: 'Sign in with Google or unlock Admin to submit requests or fetch missing stocks.',
                pendingAction: null,
              });
            }}
            onGoHome={handleGoHome}
            onClose={() => setFeedbackModal((prev) => ({ ...prev, open: false }))}
            onOpenTickerInStudy={(selectedTicker) => {
              const nextTickers = [
                selectedTicker,
                ...tickers.filter((t) => t !== selectedTicker),
              ];
              handleOpenStudyList({
                tickers: nextTickers,
                listId: null,
                mode: 'cached-only',
              });
            }}
            onFeedbackSubmitted={() => {
              if (adminStatus.authenticated) {
                void refreshAdminStatusFromServer();
              }
            }}
          />
        )}

        {isDocsOpen && (
          <DocumentationModal
            isOpen={isDocsOpen}
            onGoHome={handleGoHome}
            onClose={() => setIsDocsOpen(false)}
          />
        )}
      </Suspense>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-12 transition-colors">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            EquityPeerPace · Shared {adminStatus.driver === 'turso' ? 'Turso Cloud' : 'SQLite'} DB
            + Firebase Auth &amp; Firestore · Admin-only upstream refetches
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                setFeedbackModal({
                  open: true,
                  tab: 'roadmap',
                  category: 'feature_request',
                  ticker: null,
                })
              }
              className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
            >
              Feedback &amp; Roadmap
            </button>
            <span aria-hidden="true">·</span>
            <span>
              Data sources: Yahoo Finance (Moneycontrol / Groww backup) · Screener.in (1st-level
              financials)
            </span>
          </div>
        </div>
      </footer>

      <MobileBottomBar
        mode={
          isScreenerOpen
            ? 'screener'
            : isNotesHubOpen
              ? 'notes'
              : isLauncherOpen || peers.length === 0
                ? 'home'
                : 'study'
        }
        hasActiveStudy={peers.length > 0}
        noteCount={notesSummary.totalNoted}
        inBuyZoneCount={notesSummary.inBuyZoneCount}
        onGoHome={handleGoHome}
        onJumpCharts={() => handleNavigateToSection('charts')}
        onJumpMatrix={() => handleNavigateToSection('comparison')}
        onOpenScreener={handleOpenScreener}
        onOpenNotes={() => {
          if (!isNotesHubOpen && !isScreenerOpen && !isLauncherOpen && peers.length > 0) {
            setRequestedPeerMatrixTab({ tab: 'thesis', nonce: Date.now() });
            handleNavigateToSection('comparison');
            return;
          }
          handleOpenNotesHub(null);
        }}
      />
    </div>
  );
}
