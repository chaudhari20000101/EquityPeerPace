import {
  DEFAULT_RADAR_PILLAR_WEIGHTS,
  type RadarMatrixPillarWeights,
} from './radarMatrixTypes.ts';
import { sanitizePillarWeights } from './radarMatrixScoring.ts';

export const RADAR_WEIGHTS_STORAGE_KEY = 'equitypeerpace.radarWeights.v1';

export function loadStoredRadarWeights(): RadarMatrixPillarWeights {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_RADAR_PILLAR_WEIGHTS };
  }
  try {
    const raw = window.localStorage.getItem(RADAR_WEIGHTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RADAR_PILLAR_WEIGHTS };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_RADAR_PILLAR_WEIGHTS };
    }
    return sanitizePillarWeights(parsed as Partial<RadarMatrixPillarWeights>);
  } catch {
    return { ...DEFAULT_RADAR_PILLAR_WEIGHTS };
  }
}

export function saveStoredRadarWeights(weights: Partial<RadarMatrixPillarWeights>): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizePillarWeights(weights);
    window.localStorage.setItem(RADAR_WEIGHTS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / private mode failures
  }
}
