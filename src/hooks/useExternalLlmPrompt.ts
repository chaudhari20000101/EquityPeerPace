import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import {
  buildBatchPeersGuidancePrompt,
  buildSingleStockGuidancePrompt,
  extractPeerPromptContext,
  getSectorProfileByArchetype,
  parseExternalLlmGuidanceText,
  type ParsedExternalGuidanceResult,
  type PromptSectorArchetype,
  type PromptTemplateOptions,
} from '../utils/guidancePrompt.ts';
import { useAuth } from '../context/AuthContext.tsx';
import type { LastLlmImportFeedback } from '../components/llmPrompt/LlmPromptRightPanel.tsx';
import {
  loadAutoAdvancePref,
  loadPromptPrefs,
  saveAutoAdvancePref,
  savePromptPrefs,
  type SavedPromptPrefs,
} from '../components/llmPrompt/llmPromptPrefs.ts';

interface UseExternalLlmPromptOptions {
  isOpen: boolean;
  peers: CompanyPeerData[];
  initialTicker: string | null;
  initialScope: 'single' | 'batch';
  existingGuidanceByTicker: Record<string, ManagementGuidance>;
  onClose: () => void;
  onConfirmImport: (result: ParsedExternalGuidanceResult) => void;
}

export function useExternalLlmPrompt({
  isOpen,
  peers,
  initialTicker,
  initialScope,
  existingGuidanceByTicker,
  onClose,
  onConfirmImport,
}: UseExternalLlmPromptOptions) {
  const [scope, setScope] = useState<'single' | 'batch'>(initialScope);
  const [selectedTicker, setSelectedTicker] = useState<string>(
    initialTicker || peers[0]?.ticker || '',
  );
  const [copied, setCopied] = useState(false);
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [lastImportFeedback, setLastImportFeedback] = useState<LastLlmImportFeedback | null>(null);
  const [sessionImportedTickers, setSessionImportedTickers] = useState<string[]>([]);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(() => loadAutoAdvancePref());
  const {
    user,
    cloudResearchState,
    cloudResearchLoaded,
    patchUserResearchStateInCloud,
  } = useAuth();
  const [promptPrefs, setPromptPrefs] = useState<SavedPromptPrefs>(() => loadPromptPrefs());
  const appliedCloudPromptUidRef = useRef<string | null>(null);
  const promptPatchTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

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
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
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

  useEffect(() => {
    if (!isOpen) return;
    setScope(initialScope === 'batch' && peers.length > 1 ? 'batch' : 'single');
    const resolved =
      initialTicker && peers.some((p) => p.ticker === initialTicker)
        ? initialTicker
        : peers[0]?.ticker || '';
    setSelectedTicker(resolved);
    setCopied(false);
    setRawJsonInput('');
    setUploadedFileName(null);
    setLastImportFeedback(null);
    setSessionImportedTickers([]);
  }, [isOpen, initialTicker, initialScope, peers]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const selectedPeer = useMemo(
    () => peers.find((p) => p.ticker === selectedTicker) ?? peers[0] ?? null,
    [peers, selectedTicker],
  );

  const selectedPeerContext = useMemo(
    () => (selectedPeer ? extractPeerPromptContext(selectedPeer) : null),
    [selectedPeer],
  );

  const activeTemplateOptions = useMemo<PromptTemplateOptions>(
    () => ({
      sectorOverride: promptPrefs.sectorOverride,
      includeSimpleMath: promptPrefs.includeSimpleMath,
      includePast4Q: promptPrefs.includePast4Q,
      horizonYears: promptPrefs.horizonYears,
      customFocus: promptPrefs.customFocus,
    }),
    [promptPrefs],
  );

  const activeSectorLabel = useMemo(() => {
    if (promptPrefs.sectorOverride !== 'auto') {
      return getSectorProfileByArchetype(promptPrefs.sectorOverride).label;
    }
    return selectedPeerContext?.sectorProfile.label ?? 'Auto-Detect';
  }, [promptPrefs.sectorOverride, selectedPeerContext]);

  const promptText = useMemo(() => {
    if (peers.length === 0) return '';
    if (scope === 'batch' && peers.length > 1) {
      return buildBatchPeersGuidancePrompt(peers, activeTemplateOptions);
    }
    return selectedPeer ? buildSingleStockGuidancePrompt(selectedPeer, activeTemplateOptions) : '';
  }, [peers, scope, selectedPeer, activeTemplateOptions]);

  const parseState = useMemo<{
    result: ParsedExternalGuidanceResult | null;
    error: string | null;
  }>(() => {
    if (!rawJsonInput.trim()) {
      return { result: null, error: null };
    }
    try {
      const result = parseExternalLlmGuidanceText(rawJsonInput, {
        fallbackTicker: scope === 'single' ? selectedPeer?.ticker : undefined,
        peers,
      });
      return { result, error: null };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : 'Unable to parse pasted JSON.',
      };
    }
  }, [rawJsonInput, scope, selectedPeer, peers]);

  const handleSelectTicker = useCallback((ticker: string) => {
    setSelectedTicker(ticker);
    setCopied(false);
  }, []);

  const handleToggleAutoAdvance = useCallback((checked: boolean) => {
    setAutoAdvance(checked);
    saveAutoAdvancePref(checked);
  }, []);

  const handleCopyPrompt = useCallback(async () => {
    if (!promptText) return;
    let success = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(promptText);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success) {
      try {
        const temp = document.createElement('textarea');
        temp.value = promptText;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
        success = true;
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2500);
    }
  }, [promptText]);

  const handleDownloadPromptTxt = useCallback(() => {
    if (!promptText) return;
    const slug =
      scope === 'batch' && peers.length > 1
        ? `all-${peers.length}-peers`
        : (selectedPeer?.ticker || 'stock').toLowerCase();
    const blob = new Blob([promptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `equitypeerpace-llm-prompt-${slug}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [promptText, scope, peers.length, selectedPeer]);

  const handleUploadFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawJsonInput(text);
      setUploadedFileName(file.name);
    };
    reader.readAsText(file);
  }, []);

  const handleChangeRawJsonInput = useCallback((value: string) => {
    setRawJsonInput(value);
    setUploadedFileName(null);
    setLastImportFeedback(null);
  }, []);

  const handleClearJson = useCallback(() => {
    setRawJsonInput('');
    setUploadedFileName(null);
  }, []);

  const isPeerGuided = useCallback(
    (ticker: string, extraImported: string[] = []): boolean =>
      (existingGuidanceByTicker[ticker]?.entries?.length ?? 0) > 0 ||
      sessionImportedTickers.includes(ticker) ||
      extraImported.includes(ticker),
    [existingGuidanceByTicker, sessionImportedTickers],
  );

  const guidedCount = useMemo(
    () => peers.filter((p) => isPeerGuided(p.ticker)).length,
    [peers, isPeerGuided],
  );
  const remainingUnguidedCount = Math.max(0, peers.length - guidedCount);

  const nextPeer = useMemo(() => {
    if (scope !== 'single' || peers.length <= 1 || !selectedPeer) return null;
    const idx = peers.findIndex((p) => p.ticker === selectedPeer.ticker);
    if (idx < 0) return null;
    for (let offset = 1; offset < peers.length; offset++) {
      const candidate = peers[(idx + offset) % peers.length];
      const hasEntries = (existingGuidanceByTicker[candidate.ticker]?.entries?.length ?? 0) > 0;
      if (!hasEntries && !sessionImportedTickers.includes(candidate.ticker)) {
        return candidate;
      }
    }
    for (let offset = 1; offset < peers.length; offset++) {
      const candidate = peers[(idx + offset) % peers.length];
      if (!sessionImportedTickers.includes(candidate.ticker)) {
        return candidate;
      }
    }
    return peers[(idx + 1) % peers.length] ?? null;
  }, [scope, peers, selectedPeer, sessionImportedTickers, existingGuidanceByTicker]);

  const handleCommitImport = () => {
    if (!parseState.result) return;
    const importedResult = parseState.result;
    const importedTickers = importedResult.summaries.map((s) => s.ticker);
    const nextSessionImported = Array.from(
      new Set([...sessionImportedTickers, ...importedTickers]),
    );
    const remainingAfter = peers.filter(
      (p) => !isPeerGuided(p.ticker, nextSessionImported),
    ).length;

    let autoAdvancedTo: string | null = null;
    if (scope === 'single' && autoAdvance && peers.length > 1) {
      const startIdx = Math.max(
        0,
        peers.findIndex((p) => p.ticker === (selectedPeer?.ticker || importedTickers[0] || '')),
      );
      let nextUnguided: CompanyPeerData | null = null;
      for (let offset = 1; offset < peers.length; offset++) {
        const candidate = peers[(startIdx + offset) % peers.length];
        if (!isPeerGuided(candidate.ticker, nextSessionImported)) {
          nextUnguided = candidate;
          break;
        }
      }
      if (nextUnguided && nextUnguided.ticker !== selectedTicker) {
        setSelectedTicker(nextUnguided.ticker);
        autoAdvancedTo = nextUnguided.ticker;
      }
    }

    onConfirmImport(importedResult);
    setSessionImportedTickers(nextSessionImported);
    setLastImportFeedback({
      tickers: importedTickers,
      importedCount: importedResult.importedCount,
      autoAdvancedTo,
      remainingUnguided: remainingAfter,
    });
    setRawJsonInput('');
    setUploadedFileName(null);
    setCopied(false);
  };

  return {
    scope,
    setScope,
    copied,
    rawJsonInput,
    uploadedFileName,
    lastImportFeedback,
    sessionImportedTickers,
    autoAdvance,
    promptPrefs,
    updatePromptPrefs,
    selectedPeer,
    selectedPeerContext,
    activeSectorLabel,
    promptText,
    parseState,
    guidedCount,
    remainingUnguidedCount,
    nextPeer,
    handleSelectTicker,
    handleToggleAutoAdvance,
    handleCopyPrompt,
    handleDownloadPromptTxt,
    handleUploadFile,
    handleChangeRawJsonInput,
    handleClearJson,
    handleCommitImport,
  };
}
