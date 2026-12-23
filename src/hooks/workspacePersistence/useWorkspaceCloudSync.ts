import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { User } from 'firebase/auth';
import type {
  ChartPaneConfig,
  CustomFormulaMetric,
  ManagementGuidance,
  SavedChartLayout,
  StudySectionId,
  TimeframeRange,
  UserChartSettings,
} from '../../types/financial.ts';
import {
  saveChartLayoutsToStorage,
  saveCollapsedSectionsToStorage,
  saveCustomMetricsToStorage,
} from '../../utils/chartEnhancements.ts';
import { shouldAdoptSavedChartPanes } from '../../utils/valuation.ts';
import { saveStoredGuidanceMap } from '../../utils/guidance.ts';
import type { SyncedUserResearchState } from '../../lib/firebase.ts';
import {
  hydrateCloudResearchPayload,
  readLocalResearchFallback,
} from './persistenceHelpers.ts';

interface UseWorkspaceCloudSyncParams {
  user: User | null;
  isFirebaseAdmin: boolean;
  cloudChartSettings: UserChartSettings | null;
  cloudResearchState: SyncedUserResearchState | null;
  cloudResearchLoaded: boolean;
  hasHydratedSettingsRef: MutableRefObject<boolean>;
  adminTokenRef: MutableRefObject<string | null>;
  defaultPanes: ChartPaneConfig[];
  panes: ChartPaneConfig[];
  hasCustomizedPanes: boolean;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagEnabled: boolean;
  showGuidanceOverlay: boolean;
  customMetrics: CustomFormulaMetric[];
  savedLayouts: SavedChartLayout[];
  collapsedSections: Partial<Record<StudySectionId, boolean>>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  getFreshIdToken: () => Promise<string | null>;
  saveUserChartSettingsInCloud: (settings: UserChartSettings) => Promise<void>;
  patchUserResearchStateInCloud: (patch: Partial<SyncedUserResearchState>) => Promise<void>;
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
  setAdminTokenState: (nextToken: string | null) => void;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
}

export function useWorkspaceCloudSync({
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
  setAdminTokenState,
  refreshAdminStatusFromServer,
}: UseWorkspaceCloudSyncParams) {
  const appliedCloudSettingsUidRef = useRef<string | null>(null);
  const appliedCloudResearchUidRef = useRef<string | null>(null);
  const skipNextResearchPatchRef = useRef<boolean>(false);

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
  }, [
    isFirebaseAdmin,
    user,
    getFreshIdToken,
    setAdminTokenState,
    refreshAdminStatusFromServer,
    adminTokenRef,
  ]);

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
  }, [
    user,
    cloudChartSettings,
    setPanes,
    setHasCustomizedPanes,
    setTimeframe,
    setFairComparison,
    setMultiYAxis,
    setReportingLagEnabled,
    setShowGuidanceOverlay,
  ]);

  useEffect(() => {
    if (!user) {
      appliedCloudResearchUidRef.current = null;
      return;
    }
    if (!cloudResearchLoaded) return;
    if (appliedCloudResearchUidRef.current === user.uid) return;
    appliedCloudResearchUidRef.current = user.uid;

    if (cloudResearchState) {
      skipNextResearchPatchRef.current = true;
      const hydrated = hydrateCloudResearchPayload(cloudResearchState);
      setCustomMetrics(hydrated.customMetrics);
      saveCustomMetricsToStorage(hydrated.customMetrics);
      setSavedLayouts(hydrated.savedLayouts);
      saveChartLayoutsToStorage(hydrated.savedLayouts);
      setCollapsedSections(cloudResearchState.collapsedSections);
      saveCollapsedSectionsToStorage(cloudResearchState.collapsedSections);
    } else {
      const { localShowEvents, localScenarios, localPromptPrefs } = readLocalResearchFallback();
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
    setCustomMetrics,
    setSavedLayouts,
    setCollapsedSections,
  ]);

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

  useEffect(() => {
    saveStoredGuidanceMap(guidanceByTicker);
  }, [guidanceByTicker]);

  useEffect(() => {
    if (!hasHydratedSettingsRef.current) return;
    const timer = window.setTimeout(() => {
      const persistedPanes = hasCustomizedPanes ? panes : defaultPanes;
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
    hasHydratedSettingsRef,
    saveUserChartSettingsInCloud,
    defaultPanes,
    panes,
    hasCustomizedPanes,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagEnabled,
    showGuidanceOverlay,
  ]);
}
