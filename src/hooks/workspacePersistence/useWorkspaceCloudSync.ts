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
import { shouldAdoptSavedChartPanes } from '../../utils/valuation.ts';
import { saveStoredGuidanceMap } from '../../utils/guidance.ts';
import type { RadarMatrixPillarWeights } from '../../utils/peerRadarMatrix.ts';
import { getInitialStudyUrlParams } from '../../utils/studyUrlParams.ts';
import type { SyncedUserResearchState } from '../../lib/firebase.ts';
import { useCloudResearchSync } from './useCloudResearchSync.ts';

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
  radarWeights: RadarMatrixPillarWeights;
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
  setRadarWeights: Dispatch<SetStateAction<RadarMatrixPillarWeights>>;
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
}: UseWorkspaceCloudSyncParams) {
  const appliedCloudSettingsUidRef = useRef<string | null>(null);

  useCloudResearchSync({
    user,
    cloudResearchState,
    cloudResearchLoaded,
    customMetrics,
    savedLayouts,
    collapsedSections,
    radarWeights,
    patchUserResearchStateInCloud,
    setCustomMetrics,
    setSavedLayouts,
    setCollapsedSections,
    setRadarWeights,
  });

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
    const urlOverrides = getInitialStudyUrlParams();
    if (urlOverrides.timeframe === null) setTimeframe(cloudChartSettings.timeframe);
    if (urlOverrides.fairComparison === null) {
      setFairComparison(cloudChartSettings.fairComparison);
    }
    if (urlOverrides.multiYAxis === null) setMultiYAxis(cloudChartSettings.multiYAxis);
    if (urlOverrides.reportingLagEnabled === null) {
      setReportingLagEnabled(cloudChartSettings.reportingLagEnabled);
    }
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
