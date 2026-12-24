import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import type { PromptSectorArchetype } from '../utils/guidancePrompt.ts';
import {
  loadPromptPrefs,
  savePromptPrefs,
  type SavedPromptPrefs,
} from '../components/llmPrompt/llmPromptPrefs.ts';

export function useExternalLlmPromptPrefsSync() {
  const {
    user,
    cloudResearchState,
    cloudResearchLoaded,
    patchUserResearchStateInCloud,
  } = useAuth();
  const [promptPrefs, setPromptPrefs] = useState<SavedPromptPrefs>(() => loadPromptPrefs());
  const appliedCloudPromptUidRef = useRef<string | null>(null);
  const promptPatchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user) {
      appliedCloudPromptUidRef.current = null;
      return;
    }
    if (!cloudResearchLoaded || !cloudResearchState) return;
    if (appliedCloudPromptUidRef.current === user.uid) return;
    appliedCloudPromptUidRef.current = user.uid;
    const p = cloudResearchState.promptPrefs;
    const hydrated: SavedPromptPrefs = {
      sectorOverride: (p.sectorOverride || 'auto') as PromptSectorArchetype | 'auto',
      includeSimpleMath: p.includeSimpleMath !== false,
      includePast4Q: p.includePast4Q !== false,
      horizonYears: p.horizonYears === 3 ? 3 : 2,
      customFocus: p.customFocus || '',
    };
    setPromptPrefs(hydrated);
    savePromptPrefs(hydrated);
  }, [user, cloudResearchLoaded, cloudResearchState]);

  useEffect(() => {
    return () => {
      if (promptPatchTimerRef.current !== null) {
        window.clearTimeout(promptPatchTimerRef.current);
      }
    };
  }, []);

  const updatePromptPrefs = useCallback(
    (patch: Partial<SavedPromptPrefs>) => {
      setPromptPrefs((prev) => {
        const next = { ...prev, ...patch };
        savePromptPrefs(next);
        if (user) {
          if (promptPatchTimerRef.current !== null) {
            window.clearTimeout(promptPatchTimerRef.current);
          }
          promptPatchTimerRef.current = window.setTimeout(() => {
            void patchUserResearchStateInCloud({ promptPrefs: next });
          }, 1000);
        }
        return next;
      });
    },
    [user, patchUserResearchStateInCloud],
  );

  return { promptPrefs, updatePromptPrefs };
}
