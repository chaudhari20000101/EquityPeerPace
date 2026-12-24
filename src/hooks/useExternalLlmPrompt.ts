import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import {
  buildBatchPeersGuidancePrompt,
  buildSingleStockGuidancePrompt,
  extractPeerPromptContext,
  getSectorProfileByArchetype,
  parseExternalLlmGuidanceText,
  type ParsedExternalGuidanceResult,
  type PromptTemplateOptions,
} from '../utils/guidancePrompt.ts';
import type { LastLlmImportFeedback } from '../components/llmPrompt/LlmPromptRightPanel.tsx';
import {
  loadAutoAdvancePref,
  saveAutoAdvancePref,
} from '../components/llmPrompt/llmPromptPrefs.ts';
import { useExternalLlmPromptPrefsSync } from './useExternalLlmPromptPrefsSync.ts';
import {
  copyPromptTextToClipboard,
  downloadPromptTextFile,
  findAutoAdvancePeerTicker,
  findNextGuidancePeer,
  isPeerGuidedForList,
} from './externalLlmPromptHelpers.ts';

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
  const { promptPrefs, updatePromptPrefs } = useExternalLlmPromptPrefsSync();
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
    const success = await copyPromptTextToClipboard(promptText);
    if (success) {
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2500);
    }
  }, [promptText]);

  const handleDownloadPromptTxt = useCallback(() => {
    downloadPromptTextFile({
      promptText,
      scope,
      peersLength: peers.length,
      selectedTicker: selectedPeer?.ticker,
    });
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
      isPeerGuidedForList(ticker, existingGuidanceByTicker, sessionImportedTickers, extraImported),
    [existingGuidanceByTicker, sessionImportedTickers],
  );

  const guidedCount = useMemo(
    () => peers.filter((p) => isPeerGuided(p.ticker)).length,
    [peers, isPeerGuided],
  );
  const remainingUnguidedCount = Math.max(0, peers.length - guidedCount);

  const nextPeer = useMemo(
    () =>
      findNextGuidancePeer({
        scope,
        peers,
        selectedPeer,
        sessionImportedTickers,
        existingGuidanceByTicker,
      }),
    [scope, peers, selectedPeer, sessionImportedTickers, existingGuidanceByTicker],
  );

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

    const autoAdvancedTo =
      scope === 'single' && autoAdvance
        ? findAutoAdvancePeerTicker({
            peers,
            startTicker: selectedPeer?.ticker || importedTickers[0] || '',
            selectedTicker,
            existingGuidanceByTicker,
            nextSessionImported,
          })
        : null;
    if (autoAdvancedTo) {
      setSelectedTicker(autoAdvancedTo);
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
