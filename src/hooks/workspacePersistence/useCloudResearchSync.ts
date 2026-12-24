import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { User } from 'firebase/auth';
import type {
  CustomFormulaMetric,
  SavedChartLayout,
  StudySectionId,
} from '../../types/financial.ts';
import {
  saveChartLayoutsToStorage,
  saveCollapsedSectionsToStorage,
  saveCustomMetricsToStorage,
} from '../../utils/chartEnhancements.ts';
import {
  DEFAULT_RADAR_PILLAR_WEIGHTS,
  saveStoredRadarWeights,
  type RadarMatrixPillarWeights,
} from '../../utils/peerRadarMatrix.ts';
import type { SyncedUserResearchState } from '../../lib/firebase.ts';
import {
  hydrateCloudResearchPayload,
  readLocalResearchFallback,
} from './persistenceHelpers.ts';

interface UseCloudResearchSyncParams {
  user: User | null;
  cloudResearchState: SyncedUserResearchState | null;
  cloudResearchLoaded: boolean;
  customMetrics: CustomFormulaMetric[];
  savedLayouts: SavedChartLayout[];
  collapsedSections: Partial<Record<StudySectionId, boolean>>;
  radarWeights: RadarMatrixPillarWeights;
  patchUserResearchStateInCloud: (patch: Partial<SyncedUserResearchState>) => Promise<void>;
  setCustomMetrics: Dispatch<SetStateAction<CustomFormulaMetric[]>>;
  setSavedLayouts: Dispatch<SetStateAction<SavedChartLayout[]>>;
  setCollapsedSections: Dispatch<SetStateAction<Partial<Record<StudySectionId, boolean>>>>;
  setRadarWeights: Dispatch<SetStateAction<RadarMatrixPillarWeights>>;
}

export function useCloudResearchSync({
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
}: UseCloudResearchSyncParams) {
  const appliedCloudResearchUidRef = useRef<string | null>(null);
  const skipNextResearchPatchRef = useRef<boolean>(false);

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
      if (hydrated.radarWeights) {
        setRadarWeights(hydrated.radarWeights);
        saveStoredRadarWeights(hydrated.radarWeights);
      }
    } else {
      const { localShowEvents, localScenarios, localPromptPrefs, localRadarWeights } =
        readLocalResearchFallback();
      const hasCustomWeights =
        localRadarWeights.valuation !== DEFAULT_RADAR_PILLAR_WEIGHTS.valuation ||
        localRadarWeights.capital_return !== DEFAULT_RADAR_PILLAR_WEIGHTS.capital_return ||
        localRadarWeights.margin_trend !== DEFAULT_RADAR_PILLAR_WEIGHTS.margin_trend ||
        localRadarWeights.guidance !== DEFAULT_RADAR_PILLAR_WEIGHTS.guidance;
      const hasAnyLocal =
        customMetrics.length > 0 ||
        savedLayouts.length > 0 ||
        Object.keys(collapsedSections).length > 0 ||
        Object.keys(localScenarios).length > 0 ||
        !localShowEvents ||
        hasCustomWeights ||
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
          radarWeights: localRadarWeights,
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
    setRadarWeights,
  ]);

  useEffect(() => {
    saveStoredRadarWeights(radarWeights);
  }, [radarWeights]);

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
        radarWeights,
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    user,
    cloudResearchLoaded,
    customMetrics,
    savedLayouts,
    collapsedSections,
    radarWeights,
    patchUserResearchStateInCloud,
  ]);
}
