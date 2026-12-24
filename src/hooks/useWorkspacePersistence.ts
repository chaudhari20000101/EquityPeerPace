import { useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { User } from 'firebase/auth';
import type {
  AdminAuthStatus,
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerFetchError,
  PeerFetchProgressState,
  SavedChartLayout,
  SavedPeerList,
  StudySectionId,
  TimeframeRange,
  UserChartSettings,
} from '../types/financial.ts';
import type { RadarMatrixPillarWeights } from '../utils/peerRadarMatrix.ts';
import type { ThesisNotesMap } from '../utils/researchThesis.ts';
import type { SyncedUserResearchState } from '../lib/firebase.ts';
import { createWorkspaceImportExportHandlers } from './workspacePersistence/useWorkspaceImportExport.ts';
import { useWorkspaceCloudSync } from './workspacePersistence/useWorkspaceCloudSync.ts';
import { useWorkspaceBootstrap } from './workspacePersistence/useWorkspaceBootstrap.ts';

interface UseWorkspacePersistenceParams {
  user: User | null;
  isFirebaseAdmin: boolean;
  cloudChartSettings: UserChartSettings | null;
  cloudResearchState: SyncedUserResearchState | null;
  cloudResearchLoaded: boolean;
  getFreshIdToken: () => Promise<string | null>;
  saveUserChartSettingsInCloud: (settings: UserChartSettings) => Promise<void>;
  patchUserResearchStateInCloud: (patch: Partial<SyncedUserResearchState>) => Promise<void>;
  defaultPanes: ChartPaneConfig[];
  tickers: string[];
  panes: ChartPaneConfig[];
  hasCustomizedPanes: boolean;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagEnabled: boolean;
  reportingLagDays: number;
  showGuidanceOverlay: boolean;
  focalTicker: string | null;
  soloTicker: string | null;
  hiddenTickers: Set<string>;
  customMetrics: CustomFormulaMetric[];
  savedLayouts: SavedChartLayout[];
  collapsedSections: Partial<Record<StudySectionId, boolean>>;
  radarWeights: RadarMatrixPillarWeights;
  thesisNotes?: ThesisNotesMap;
  savedPeerLists: SavedPeerList[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  adminStatus: AdminAuthStatus;
  adminTokenRef: MutableRefObject<string | null>;
  activeRequestIdRef: MutableRefObject<number>;
  abortControllerRef: MutableRefObject<AbortController | null>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  serverGuidanceTickersRef: MutableRefObject<Set<string>>;
  hydratedGuidanceTickersRef: MutableRefObject<Set<string>>;
  localOnlyDataRef: MutableRefObject<{
    peers: Record<string, CompanyPeerData>;
    guidance: Record<string, ManagementGuidance>;
    lists: SavedPeerList[];
  }>;
  setTickers: Dispatch<SetStateAction<string[]>>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setSavedPeerLists: Dispatch<SetStateAction<SavedPeerList[]>>;
  setGuidanceByTicker: Dispatch<SetStateAction<Record<string, ManagementGuidance>>>;
  setPanes: Dispatch<SetStateAction<ChartPaneConfig[]>>;
  setHasCustomizedPanes: Dispatch<SetStateAction<boolean>>;
  setTimeframe: Dispatch<SetStateAction<TimeframeRange>>;
  setFairComparison: Dispatch<SetStateAction<boolean>>;
  setMultiYAxis: Dispatch<SetStateAction<boolean>>;
  setReportingLagEnabled: Dispatch<SetStateAction<boolean>>;
  setShowGuidanceOverlay: Dispatch<SetStateAction<boolean>>;
  setCustomMetrics: Dispatch<SetStateAction<CustomFormulaMetric[]>>;
  setSavedLayouts: Dispatch<SetStateAction<SavedChartLayout[]>>;
  setCollapsedSections: Dispatch<SetStateAction<Partial<Record<StudySectionId, boolean>>>>;
  setRadarWeights: Dispatch<SetStateAction<RadarMatrixPillarWeights>>;
  setHiddenTickers: Dispatch<SetStateAction<Set<string>>>;
  setSoloTicker: Dispatch<SetStateAction<string | null>>;
  setFocalTicker: Dispatch<SetStateAction<string | null>>;
  setIsLauncherOpen: Dispatch<SetStateAction<boolean>>;
  setIsLoadingPeers: Dispatch<SetStateAction<boolean>>;
  setFetchProgress: Dispatch<SetStateAction<PeerFetchProgressState>>;
  setFetchErrors: Dispatch<SetStateAction<PeerFetchError[]>>;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setAdminStatus: Dispatch<SetStateAction<AdminAuthStatus>>;
  setAdminTokenState: (nextToken: string | null) => void;
  setUnsyncedLocalCount: Dispatch<SetStateAction<number>>;
  resolveActiveAdminToken: () => Promise<string | null>;
  requireAdminThen: (reason: string, action: (token: string) => void) => void;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
}

export function useWorkspacePersistence({
  user,
  isFirebaseAdmin,
  cloudChartSettings,
  cloudResearchState,
  cloudResearchLoaded,
  getFreshIdToken,
  saveUserChartSettingsInCloud,
  patchUserResearchStateInCloud,
  defaultPanes,
  tickers,
  panes,
  hasCustomizedPanes,
  timeframe,
  fairComparison,
  multiYAxis,
  reportingLagEnabled,
  reportingLagDays,
  showGuidanceOverlay,
  focalTicker,
  soloTicker,
  hiddenTickers,
  customMetrics,
  savedLayouts,
  collapsedSections,
  radarWeights,
  thesisNotes,
  savedPeerLists,
  guidanceByTicker,
  adminStatus,
  adminTokenRef,
  activeRequestIdRef,
  abortControllerRef,
  peersRef,
  localCacheByTickerRef,
  serverGuidanceTickersRef,
  hydratedGuidanceTickersRef,
  localOnlyDataRef,
  setTickers,
  setPeers,
  setCachedPeersByTicker,
  setSavedPeerLists,
  setGuidanceByTicker,
  setPanes,
  setHasCustomizedPanes,
  setTimeframe,
  setFairComparison,
  setMultiYAxis,
  setReportingLagEnabled,
  setShowGuidanceOverlay,
  setCustomMetrics,
  setSavedLayouts,
  setCollapsedSections,
  setRadarWeights,
  setHiddenTickers,
  setSoloTicker,
  setFocalTicker,
  setIsLauncherOpen,
  setIsLoadingPeers,
  setFetchProgress,
  setFetchErrors,
  setValidationError,
  setPeerImportNotice,
  setLocalCacheStatus,
  setAdminStatus,
  setAdminTokenState,
  setUnsyncedLocalCount,
  resolveActiveAdminToken,
  requireAdminThen,
  refreshAdminStatusFromServer,
}: UseWorkspacePersistenceParams) {
  const hasHydratedSettingsRef = useRef<boolean>(false);

  useWorkspaceCloudSync({
    user,
    isFirebaseAdmin,
    cloudChartSettings,
    cloudResearchState,
    cloudResearchLoaded,
    hasHydratedSettingsRef,
    adminTokenRef,
    defaultPanes,
    panes,
    hasCustomizedPanes,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagEnabled,
    showGuidanceOverlay,
    customMetrics,
    savedLayouts,
    collapsedSections,
    radarWeights,
    guidanceByTicker,
    getFreshIdToken,
    saveUserChartSettingsInCloud,
    patchUserResearchStateInCloud,
    setPanes,
    setHasCustomizedPanes,
    setTimeframe,
    setFairComparison,
    setMultiYAxis,
    setReportingLagEnabled,
    setShowGuidanceOverlay,
    setCustomMetrics,
    setSavedLayouts,
    setCollapsedSections,
    setRadarWeights,
    setAdminTokenState,
    refreshAdminStatusFromServer,
  });

  useWorkspaceBootstrap({
    adminStatus,
    defaultPanes,
    hasHydratedSettingsRef,
    localCacheByTickerRef,
    serverGuidanceTickersRef,
    hydratedGuidanceTickersRef,
    localOnlyDataRef,
    setCachedPeersByTicker,
    setSavedPeerLists,
    setGuidanceByTicker,
    setPanes,
    setHasCustomizedPanes,
    setTimeframe,
    setFairComparison,
    setMultiYAxis,
    setReportingLagEnabled,
    setShowGuidanceOverlay,
    setLocalCacheStatus,
    setAdminStatus,
    setUnsyncedLocalCount,
    resolveActiveAdminToken,
  });

  return createWorkspaceImportExportHandlers({
    tickers,
    panes,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagDays,
    showGuidanceOverlay,
    focalTicker,
    soloTicker,
    hiddenTickers,
    customMetrics,
    radarWeights,
    thesisNotes,
    savedPeerLists,
    guidanceByTicker,
    activeRequestIdRef,
    abortControllerRef,
    peersRef,
    localCacheByTickerRef,
    localOnlyDataRef,
    setTickers,
    setPeers,
    setCachedPeersByTicker,
    setSavedPeerLists,
    setGuidanceByTicker,
    setHiddenTickers,
    setSoloTicker,
    setFocalTicker,
    setIsLauncherOpen,
    setIsLoadingPeers,
    setFetchProgress,
    setFetchErrors,
    setValidationError,
    setPeerImportNotice,
    setLocalCacheStatus,
    setAdminStatus,
    setUnsyncedLocalCount,
    requireAdminThen,
  });
}
