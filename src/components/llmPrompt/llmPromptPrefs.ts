import type { PromptSectorArchetype } from '../../utils/guidancePrompt.ts';

export const PROMPT_PREFS_STORAGE_KEY = 'equitypeerpace.promptPrefs.v1';
export const AUTO_ADVANCE_STORAGE_KEY = 'equitypeerpace.llmAutoAdvance.v1';

export interface SavedPromptPrefs {
  sectorOverride: PromptSectorArchetype | 'auto';
  includeSimpleMath: boolean;
  includePast4Q: boolean;
  horizonYears: 2 | 3;
  customFocus: string;
}

export const DEFAULT_PROMPT_PREFS: SavedPromptPrefs = {
  sectorOverride: 'auto',
  includeSimpleMath: true,
  includePast4Q: true,
  horizonYears: 2,
  customFocus: '',
};

export function loadAutoAdvancePref(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_ADVANCE_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveAutoAdvancePref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_ADVANCE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPromptPrefs(): SavedPromptPrefs {
  if (typeof window === 'undefined') return DEFAULT_PROMPT_PREFS;
  try {
    const raw = window.localStorage.getItem(PROMPT_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PROMPT_PREFS;
    const p = JSON.parse(raw) as Partial<SavedPromptPrefs>;
    return {
      sectorOverride:
        typeof p.sectorOverride === 'string'
          ? (p.sectorOverride as PromptSectorArchetype | 'auto')
          : 'auto',
      includeSimpleMath: p.includeSimpleMath !== false,
      includePast4Q: p.includePast4Q !== false,
      horizonYears: p.horizonYears === 3 ? 3 : 2,
      customFocus: typeof p.customFocus === 'string' ? p.customFocus : '',
    };
  } catch {
    return DEFAULT_PROMPT_PREFS;
  }
}

export function savePromptPrefs(prefs: SavedPromptPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROMPT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
