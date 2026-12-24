import type {
  CustomFormulaMetric,
  MetricKey,
  SavedChartLayout,
  SavedPeerList,
} from '../../types/financial.ts';
import { sortSavedPeerLists } from '../../utils/localWorkspaceDb.ts';
import {
  loadStoredRadarWeights,
  sanitizePillarWeights,
  type RadarMatrixPillarWeights,
} from '../../utils/peerRadarMatrix.ts';
import type { SyncedUserResearchState } from '../../lib/firebase.ts';

const VALID_CUSTOM_UNITS = new Set(['INR', 'Cr', '%', 'x', 'days', 'count']);

export function hydrateCloudResearchPayload(cloudResearchState: SyncedUserResearchState): {
  customMetrics: CustomFormulaMetric[];
  savedLayouts: SavedChartLayout[];
  radarWeights: RadarMatrixPillarWeights | null;
} {
  const customMetrics: CustomFormulaMetric[] = cloudResearchState.customMetrics
    .filter((m) => typeof m.key === 'string' && m.key.startsWith('custom_'))
    .map((m) => ({
      id: m.id,
      key: m.key as CustomFormulaMetric['key'],
      label: m.label,
      shortLabel: m.shortLabel,
      formula: m.formula,
      unit: (VALID_CUSTOM_UNITS.has(m.unit) ? m.unit : 'x') as CustomFormulaMetric['unit'],
      ...(m.description ? { description: m.description } : {}),
      createdAt: m.createdAt,
    }));

  const savedLayouts: SavedChartLayout[] = cloudResearchState.savedLayouts.map((l) => ({
    id: l.id,
    name: l.name,
    metrics: l.metrics as MetricKey[],
    ...(l.timeframe ? { timeframe: l.timeframe } : {}),
    ...(typeof l.fairComparison === 'boolean' ? { fairComparison: l.fairComparison } : {}),
    ...(typeof l.multiYAxis === 'boolean' ? { multiYAxis: l.multiYAxis } : {}),
    ...(l.description ? { description: l.description } : {}),
    updatedAt: l.updatedAt,
  }));

  const radarWeights = cloudResearchState.radarWeights
    ? sanitizePillarWeights(cloudResearchState.radarWeights)
    : null;

  return { customMetrics, savedLayouts, radarWeights };
}

export function readLocalResearchFallback() {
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
    // ignore storage errors
  }
  try {
    const rawSc = window.localStorage.getItem('equitypeerpace.scenarios.v1');
    if (rawSc) {
      const parsed = JSON.parse(rawSc);
      if (parsed && typeof parsed === 'object') localScenarios = parsed;
    }
  } catch {
    // ignore storage errors
  }
  try {
    const rawPp = window.localStorage.getItem('equitypeerpace.promptPrefs.v1');
    if (rawPp) {
      const parsed = JSON.parse(rawPp);
      if (parsed && typeof parsed === 'object') {
        localPromptPrefs = {
          sectorOverride:
            typeof parsed.sectorOverride === 'string' ? parsed.sectorOverride : 'auto',
          includeSimpleMath: parsed.includeSimpleMath !== false,
          includePast4Q: parsed.includePast4Q !== false,
          horizonYears: parsed.horizonYears === 3 ? 3 : 2,
          customFocus: typeof parsed.customFocus === 'string' ? parsed.customFocus : '',
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    localShowEvents,
    localScenarios,
    localPromptPrefs,
    localRadarWeights: loadStoredRadarWeights(),
  };
}

export function mergeLocalAndAdminPeerLists(
  localLists: SavedPeerList[],
  serverLists: SavedPeerList[],
): SavedPeerList[] {
  const mergedById = new Map<string, SavedPeerList>();
  for (const l of localLists) {
    mergedById.set(l.id, {
      ...l,
      source: 'local',
      visibility: l.visibility ?? 'public',
    });
  }
  for (const l of serverLists) {
    mergedById.set(l.id, {
      ...l,
      source: 'admin',
      ownerLabel: l.ownerLabel || 'Admin',
      visibility: l.visibility ?? 'public',
    });
  }
  return sortSavedPeerLists(Array.from(mergedById.values()));
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
