import { useRef, useState } from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  GuidanceArchiveSnapshot,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerFetchError,
  PeerFetchProgressState,
  RefetchScope,
  SavedChartLayout,
  SavedPeerList,
  StudySectionId,
  TimeframeRange,
} from '../types/financial.ts';
import {
  loadCollapsedSectionsFromStorage,
  loadCustomMetricsFromStorage,
  loadSavedChartLayoutsFromStorage,
} from '../utils/chartEnhancements.ts';
import { loadStoredGuidanceMap } from '../utils/guidance.ts';
import {
  loadStoredRadarWeights,
  type RadarMatrixPillarWeights,
} from '../utils/peerRadarMatrix.ts';
import { IDLE_PROGRESS_STATE } from '../utils/appWorkspaceHelpers.ts';

/**
 * Core workspace state atoms and imperative refs owned at the App root.
 */
export function useAppWorkspaceState(defaultPanes: ChartPaneConfig[]) {
  const [tickers, setTickers] = useState<string[]>([]);
  const [peers, setPeers] = useState<CompanyPeerData[]>([]);
  const [cachedPeersByTicker, setCachedPeersByTicker] = useState<Record<string, CompanyPeerData>>(
    {},
  );
  const [savedPeerLists, setSavedPeerLists] = useState<SavedPeerList[]>([]);
  const [activeListId, setActiveListId] = useState<string | null>(null);

  const [fetchErrors, setFetchErrors] = useState<PeerFetchError[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isLoadingPeers, setIsLoadingPeers] = useState<boolean>(false);

  const [timeframe, setTimeframe] = useState<TimeframeRange>('3y');
  const [fairComparison, setFairComparison] = useState<boolean>(true);
  const [multiYAxis, setMultiYAxis] = useState<boolean>(false);
  const [reportingLagEnabled, setReportingLagEnabled] = useState<boolean>(true);
  const [focalTicker, setFocalTicker] = useState<string | null>(null);

  const [panes, setPanes] = useState<ChartPaneConfig[]>(defaultPanes);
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
  const [radarWeights, setRadarWeights] = useState<RadarMatrixPillarWeights>(() =>
    loadStoredRadarWeights(),
  );
  const [hiddenTickers, setHiddenTickers] = useState<Set<string>>(() => new Set());
  const [soloTicker, setSoloTicker] = useState<string | null>(null);

  const [guidanceByTicker, setGuidanceByTicker] = useState<Record<string, ManagementGuidance>>(
    () => loadStoredGuidanceMap(),
  );
  const serverGuidanceTickersRef = useRef<Set<string>>(new Set());
  const hydratedGuidanceTickersRef = useRef<Set<string>>(new Set());
  const [guidanceLoading, setGuidanceLoading] = useState<Record<string, boolean>>({});
  const [guidanceErrors, setGuidanceErrors] = useState<Record<string, string>>({});
  const [showGuidanceOverlay, setShowGuidanceOverlay] = useState<boolean>(true);

  const [externalImportNotice, setExternalImportNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [peerImportNotice, setPeerImportNotice] = useState<{
    kind: 'success' | 'warning';
    message: string;
  } | null>(null);
  const [fetchProgress, setFetchProgress] = useState<PeerFetchProgressState>(IDLE_PROGRESS_STATE);
  const [localCacheStatus, setLocalCacheStatus] = useState<LocalCacheStatusSummary>({
    cachedPeerCount: 0,
    savedListCount: 0,
    lastSavedAt: null,
    source: 'sqlite',
  });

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

  return {
    tickers,
    setTickers,
    peers,
    setPeers,
    cachedPeersByTicker,
    setCachedPeersByTicker,
    savedPeerLists,
    setSavedPeerLists,
    activeListId,
    setActiveListId,
    fetchErrors,
    setFetchErrors,
    validationError,
    setValidationError,
    isLoadingPeers,
    setIsLoadingPeers,
    timeframe,
    setTimeframe,
    fairComparison,
    setFairComparison,
    multiYAxis,
    setMultiYAxis,
    reportingLagEnabled,
    setReportingLagEnabled,
    focalTicker,
    setFocalTicker,
    panes,
    setPanes,
    hasCustomizedPanes,
    setHasCustomizedPanes,
    customMetrics,
    setCustomMetrics,
    savedLayouts,
    setSavedLayouts,
    collapsedSections,
    setCollapsedSections,
    radarWeights,
    setRadarWeights,
    hiddenTickers,
    setHiddenTickers,
    soloTicker,
    setSoloTicker,
    guidanceByTicker,
    setGuidanceByTicker,
    serverGuidanceTickersRef,
    hydratedGuidanceTickersRef,
    guidanceLoading,
    setGuidanceLoading,
    guidanceErrors,
    setGuidanceErrors,
    showGuidanceOverlay,
    setShowGuidanceOverlay,
    externalImportNotice,
    setExternalImportNotice,
    peerImportNotice,
    setPeerImportNotice,
    fetchProgress,
    setFetchProgress,
    localCacheStatus,
    setLocalCacheStatus,
    refetchingScope,
    setRefetchingScope,
    snapshotsByTicker,
    setSnapshotsByTicker,
    unsyncedLocalCount,
    setUnsyncedLocalCount,
    activeRequestIdRef,
    abortControllerRef,
    peersRef,
    localCacheByTickerRef,
    localOnlyDataRef,
  };
}
