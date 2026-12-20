import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Upload,
  X,
} from 'lucide-react';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import {
  buildBatchPeersGuidancePrompt,
  buildSingleStockGuidancePrompt,
  extractPeerPromptContext,
  getSectorProfileByArchetype,
  parseExternalLlmGuidanceText,
  SECTOR_TEMPLATE_OPTIONS,
  type ParsedExternalGuidanceResult,
  type PromptSectorArchetype,
  type PromptTemplateOptions,
} from '../utils/guidancePrompt.ts';
import { useAuth } from '../context/AuthContext.tsx';

const PROMPT_PREFS_STORAGE_KEY = 'equitypeerpace.promptPrefs.v1';
const AUTO_ADVANCE_STORAGE_KEY = 'equitypeerpace.llmAutoAdvance.v1';

function loadAutoAdvancePref(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_ADVANCE_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function saveAutoAdvancePref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_ADVANCE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

interface SavedPromptPrefs {
  sectorOverride: PromptSectorArchetype | 'auto';
  includeSimpleMath: boolean;
  includePast4Q: boolean;
  horizonYears: 2 | 3;
  customFocus: string;
}

const DEFAULT_PROMPT_PREFS: SavedPromptPrefs = {
  sectorOverride: 'auto',
  includeSimpleMath: true,
  includePast4Q: true,
  horizonYears: 2,
  customFocus: '',
};

function loadPromptPrefs(): SavedPromptPrefs {
  if (typeof window === 'undefined') return DEFAULT_PROMPT_PREFS;
  try {
    const raw = window.localStorage.getItem(PROMPT_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PROMPT_PREFS;
    const p = JSON.parse(raw) as Partial<SavedPromptPrefs>;
    return {
      sectorOverride: typeof p.sectorOverride === 'string' ? (p.sectorOverride as PromptSectorArchetype | 'auto') : 'auto',
      includeSimpleMath: p.includeSimpleMath !== false,
      includePast4Q: p.includePast4Q !== false,
      horizonYears: p.horizonYears === 3 ? 3 : 2,
      customFocus: typeof p.customFocus === 'string' ? p.customFocus : '',
    };
  } catch {
    return DEFAULT_PROMPT_PREFS;
  }
}

function savePromptPrefs(prefs: SavedPromptPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROMPT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

interface ExternalLlmPromptModalProps {
  isOpen: boolean;
  peers: CompanyPeerData[];
  initialTicker: string | null;
  initialScope?: 'single' | 'batch';
  apiErrorReason: string | null;
  existingGuidanceByTicker: Record<string, ManagementGuidance>;
  onClose: () => void;
  onConfirmImport: (result: ParsedExternalGuidanceResult) => void;
}

export function ExternalLlmPromptModal({
  isOpen,
  peers,
  initialTicker,
  initialScope = 'single',
  apiErrorReason,
  existingGuidanceByTicker,
  onClose,
  onConfirmImport,
}: ExternalLlmPromptModalProps) {
  const [scope, setScope] = useState<'single' | 'batch'>(initialScope);
  const [selectedTicker, setSelectedTicker] = useState<string>(
    initialTicker || peers[0]?.ticker || '',
  );
  const [copied, setCopied] = useState(false);
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [lastImportFeedback, setLastImportFeedback] = useState<{
    tickers: string[];
    importedCount: number;
    autoAdvancedTo: string | null;
    remainingUnguided: number;
  } | null>(null);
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
    };
  }, []);

  const updatePromptPrefs = (patch: Partial<SavedPromptPrefs>) => {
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
  };

  // Sync defaults whenever the modal opens or target stock changes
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

  // Close cleanly on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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

  // Live validation & preview of pasted/uploaded JSON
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

  if (!isOpen || peers.length === 0) return null;

  const handleCopyPrompt = async () => {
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
      // Fallback for restricted iframe clipboard permissions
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
  };

  const handleDownloadPromptTxt = () => {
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
  };

  const handleUploadFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawJsonInput(text);
      setUploadedFileName(file.name);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const isPeerGuided = (ticker: string, extraImported: string[] = []): boolean =>
    (existingGuidanceByTicker[ticker]?.entries?.length ?? 0) > 0 ||
    sessionImportedTickers.includes(ticker) ||
    extraImported.includes(ticker);

  const guidedCount = peers.filter((p) => isPeerGuided(p.ticker)).length;
  const remainingUnguidedCount = Math.max(0, peers.length - guidedCount);

  const findNextUnguidedPeer = (
    fromTicker: string,
    extraImported: string[] = [],
  ): CompanyPeerData | null => {
    if (peers.length <= 1) return null;
    const startIdx = Math.max(
      0,
      peers.findIndex((p) => p.ticker === fromTicker),
    );
    for (let offset = 1; offset < peers.length; offset++) {
      const candidate = peers[(startIdx + offset) % peers.length];
      if (!isPeerGuided(candidate.ticker, extraImported)) {
        return candidate;
      }
    }
    return null;
  };

  const handleToggleAutoAdvance = (checked: boolean) => {
    setAutoAdvance(checked);
    saveAutoAdvancePref(checked);
  };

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
      const nextUnguided = findNextUnguidedPeer(
        selectedPeer?.ticker || importedTickers[0] || '',
        nextSessionImported,
      );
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

  const importCount = parseState.result?.importedCount ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/45 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="external-llm-modal-title"
      data-testid="external-llm-prompt-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <h2
                id="external-llm-modal-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                External LLM Guidance Prompt &amp; JSON Import
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Generate a zero-API research prompt grounded in your Screener actuals, run it in any
              web-search LLM (ChatGPT, Perplexity, Gemini, Claude), and import the JSON straight back.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close External LLM Prompt modal"
            data-testid="close-llm-prompt-modal-btn"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contextual Auto-Open Banner when triggered by API limit / error */}
        {apiErrorReason && (
          <div
            role="alert"
            data-testid="llm-modal-api-error-banner"
            className="px-5 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/80 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2.5 shrink-0"
          >
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 leading-relaxed">
              <span className="font-semibold">Live API guidance search unavailable:</span>{' '}
              <span>{apiErrorReason}</span>{' '}
              <span className="text-amber-800 dark:text-amber-300">
                Use the ready-to-copy prompt below with any web-search LLM, then paste or upload
                the returned JSON on the right.
              </span>
            </div>
          </div>
        )}

        {/* Two-Column Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          {/* LEFT COLUMN: Step 1 & Step 2 — Scope & Prompt Generator */}
          <div className="p-5 flex flex-col gap-3.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Step 1 · Generate &amp; Copy Prompt
              </div>

              {/* Scope Switcher: Single Stock vs. All Peers */}
              <div
                className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                role="tablist"
                aria-label="Prompt scope"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === 'single'}
                  data-testid="prompt-scope-single-btn"
                  onClick={() => setScope('single')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    scope === 'single'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Single Stock
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === 'batch'}
                  disabled={peers.length < 2}
                  data-testid="prompt-scope-batch-btn"
                  onClick={() => setScope('batch')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    scope === 'batch'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  All Peers ({peers.length})
                </button>
              </div>
            </div>

            {/* Target Stock Selector & Embedded Screener Context */}
            {scope === 'single' && selectedPeer && selectedPeerContext ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="llm-prompt-stock-select"
                    className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                  >
                    Target Stock:
                  </label>
                  <select
                    id="llm-prompt-stock-select"
                    data-testid="llm-prompt-stock-select"
                    value={selectedPeer.ticker}
                    onChange={(e) => {
                      setSelectedTicker(e.target.value);
                      setCopied(false);
                    }}
                    className="h-8 px-2.5 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {peers.map((p) => {
                      const importedHere = sessionImportedTickers.includes(p.ticker);
                      const alreadyGuided =
                        (existingGuidanceByTicker[p.ticker]?.entries?.length ?? 0) > 0;
                      const suffix = importedHere
                        ? ' (imported)'
                        : alreadyGuided
                          ? ' (guided)'
                          : '';
                      return (
                        <option key={p.ticker} value={p.ticker}>
                          {p.ticker} — {p.companyName}
                          {suffix}
                        </option>
                      );
                    })}
                  </select>
                  <span
                    data-testid="llm-guided-progress"
                    className={`text-[11px] font-mono tabular-nums font-semibold whitespace-nowrap ${
                      remainingUnguidedCount === 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {remainingUnguidedCount === 0
                      ? `All ${peers.length} guided`
                      : `${guidedCount} / ${peers.length} guided`}
                  </span>
                </div>

                {peers.length > 1 && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoAdvance}
                      data-testid="llm-auto-advance-toggle"
                      onChange={(e) => handleToggleAutoAdvance(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
                    />
                    <span>Auto-advance to next unguided peer after import</span>
                  </label>
                )}

                <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 leading-relaxed">
                  <span>
                    Sector:{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {activeSectorLabel}
                    </strong>
                  </span>
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    TTM Sales:{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {selectedPeerContext.ttmSalesCr != null
                        ? `₹${selectedPeerContext.ttmSalesCr.toLocaleString('en-IN')} Cr`
                        : '—'}
                    </strong>
                  </span>
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    OPM:{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {selectedPeerContext.ttmOpmPct != null
                        ? `${selectedPeerContext.ttmOpmPct}%`
                        : '—'}
                    </strong>
                  </span>
                  <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    Window:{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      Last {selectedPeerContext.recentQuarters.length}Q +{' '}
                      {selectedPeerContext.primaryForwardYears[0]}–
                      {selectedPeerContext.primaryForwardYears[1]}
                    </strong>
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 leading-relaxed">
                Batch prompt injects Screener TTM baselines, sector profiles, &amp; last 4 quarters
                for all{' '}
                <strong className="text-slate-900 dark:text-slate-100">{peers.length} loaded peers</strong>:{' '}
                <span className="text-slate-800 dark:text-slate-200">{peers.map((p) => p.ticker).join(' · ')}</span>
              </div>
            )}

            {/* Sector Template & Prompt Rule Customizer */}
            <div className="p-2.5 bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-md space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="llm-prompt-sector-select"
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                >
                  Sector Template:
                </label>
                <select
                  id="llm-prompt-sector-select"
                  data-testid="llm-prompt-sector-select"
                  value={promptPrefs.sectorOverride}
                  onChange={(e) =>
                    updatePromptPrefs({
                      sectorOverride: e.target.value as PromptSectorArchetype | 'auto',
                    })
                  }
                  className="h-7 px-2 text-[11px] font-medium bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-blue-600"
                >
                  {SECTOR_TEMPLATE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center p-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded ml-auto">
                  {([2, 3] as const).map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => updatePromptPrefs({ horizonYears: yr })}
                      className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded cursor-pointer ${
                        promptPrefs.horizonYears === yr
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {yr}Y
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={promptPrefs.includeSimpleMath}
                    onChange={(e) => updatePromptPrefs({ includeSimpleMath: e.target.checked })}
                    className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
                  />
                  <span>Allow simple math (Sales × OPM)</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={promptPrefs.includePast4Q}
                    onChange={(e) => updatePromptPrefs({ includePast4Q: e.target.checked })}
                    className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
                  />
                  <span>Include last 4Q Promise vs Delivery</span>
                </label>
              </div>

              <input
                type="text"
                data-testid="llm-prompt-custom-focus"
                value={promptPrefs.customFocus}
                onChange={(e) => updatePromptPrefs({ customFocus: e.target.value })}
                placeholder="Optional analyst focus (e.g., store expansion payback, USFDA status, co-location racks)"
                className="w-full h-7 px-2.5 text-[11px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            {/* Prompt Monospace Viewer */}
            <textarea
              readOnly
              value={promptText}
              data-testid="llm-prompt-textarea"
              aria-label="Generated external LLM prompt"
              rows={13}
              className="w-full flex-1 min-h-[240px] p-3 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            {/* Copy / Download Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="copy-llm-prompt-btn"
                  onClick={() => void handleCopyPrompt()}
                  className={`inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    copied
                      ? 'bg-emerald-700 dark:bg-emerald-600 text-white'
                      : 'bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 text-white'
                  }`}
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copied ? 'Copied Prompt' : 'Copy Prompt'}</span>
                </button>

                <button
                  type="button"
                  data-testid="download-llm-prompt-btn"
                  onClick={handleDownloadPromptTxt}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download .txt</span>
                </button>
              </div>

              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {promptText.length.toLocaleString('en-IN')} chars
              </span>
            </div>

            {/* Step 2 Short Instruction */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <strong className="text-slate-800 dark:text-slate-200">Step 2 · Run externally:</strong> Paste into{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">
                ChatGPT, Perplexity, Gemini, or Claude
              </span>{' '}
              with <strong className="text-slate-800 dark:text-slate-200">Web Search</strong> enabled, then paste or upload the JSON block on the
              right.
            </div>
          </div>

          {/* RIGHT COLUMN: Step 3 — Paste JSON or Upload .json File */}
          <div className="p-5 flex flex-col gap-3.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Step 3 · Paste JSON or Upload File
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="llm-upload-json-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload .json</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.txt,application/json,text/plain"
                  data-testid="llm-upload-json-input"
                  onChange={handleUploadFile}
                  className="hidden"
                  aria-label="Upload external LLM guidance JSON file"
                />

                {rawJsonInput.trim().length > 0 && (
                  <button
                    type="button"
                    data-testid="llm-clear-json-btn"
                    onClick={() => {
                      setRawJsonInput('');
                      setUploadedFileName(null);
                    }}
                    className="h-8 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {uploadedFileName && (
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                Loaded file: <strong className="text-slate-900 dark:text-slate-100">{uploadedFileName}</strong>
              </div>
            )}

            <textarea
              value={rawJsonInput}
              onChange={(e) => {
                setRawJsonInput(e.target.value);
                if (uploadedFileName) setUploadedFileName(null);
                if (lastImportFeedback) setLastImportFeedback(null);
              }}
              data-testid="llm-paste-json-textarea"
              aria-label="Paste external LLM JSON response"
              placeholder={
                'Paste the LLM response here (```json ... ``` blocks are extracted automatically), or click Upload .json above.\n\nSupports compact & full formats:\n• Compact single-stock ({ "ticker": "BSE", "sources": [{ "id": "s1", ... }], "entries": [{ "metric": "sales", "period": "FY27E", "src": "s1", ... }] })\n• Batch multi-stock ({ "guidanceByTicker": { ... } } or [ { "ticker": "...", ... } ])\n• Legacy PeerLens v2 JSON exports'
              }
              rows={11}
              className="w-full min-h-[200px] p-3 font-mono text-[11px] leading-relaxed text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-md resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            {/* Live Validation & Structured Preview */}
            <div className="flex-1 min-h-[116px]">
              {!rawJsonInput.trim() ? (
                lastImportFeedback ? (
                  <div
                    role="status"
                    data-testid="llm-import-success-banner"
                    className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-md text-xs text-emerald-950 dark:text-emerald-100 flex flex-wrap items-center justify-between gap-3 leading-relaxed"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold">
                          Imported guidance for{' '}
                          <span className="font-mono">{lastImportFeedback.tickers.join(', ')}</span>{' '}
                          ({lastImportFeedback.importedCount}{' '}
                          {lastImportFeedback.importedCount === 1 ? 'stock' : 'stocks'})
                        </div>
                        <div className="text-emerald-800 dark:text-emerald-300 mt-0.5">
                          {lastImportFeedback.autoAdvancedTo ? (
                            <>
                              Switched to{' '}
                              <span className="font-mono font-semibold">
                                {lastImportFeedback.autoAdvancedTo}
                              </span>{' '}
                              ({lastImportFeedback.remainingUnguided}{' '}
                              {lastImportFeedback.remainingUnguided === 1 ? 'peer' : 'peers'} left
                              unguided). Copy its prompt and paste the next JSON, or click Done.
                            </>
                          ) : lastImportFeedback.remainingUnguided === 0 ? (
                            'All peers in this study now have guidance. Click Done when finished.'
                          ) : (
                            'Select the next stock on the left to copy its prompt and import again, or click Done when finished.'
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {lastImportFeedback.autoAdvancedTo &&
                        lastImportFeedback.tickers[0] &&
                        peers.some((p) => p.ticker === lastImportFeedback.tickers[0]) && (
                          <button
                            type="button"
                            data-testid="llm-import-back-btn"
                            onClick={() => {
                              setSelectedTicker(lastImportFeedback.tickers[0]);
                              setCopied(false);
                            }}
                            className="h-7 px-2.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Back to {lastImportFeedback.tickers[0]}
                          </button>
                        )}
                      {!lastImportFeedback.autoAdvancedTo && nextPeer && (
                        <button
                          type="button"
                          data-testid="llm-import-next-stock-btn"
                          onClick={() => {
                            setSelectedTicker(nextPeer.ticker);
                            setCopied(false);
                          }}
                          className="h-7 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Next: {nextPeer.ticker}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                      Primary-Source Citations &amp; Non-Destructive Merge
                    </div>
                    Accepts compact JSON (<code className="font-mono text-[11px] text-slate-800 dark:text-slate-200">src</code>{' '}
                    source IDs, flat entries, omitted defaults) and full revision-trail payloads. Verifies
                    primary disclosure URLs,{' '}
                    <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200">direct</code>{' '}
                    vs.{' '}
                    <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200">estimated</code>{' '}
                    math, and feeds Forward P/E &amp; EV/EBITDA multiples automatically.
                  </div>
                )
              ) : parseState.error ? (
                <div
                  role="alert"
                  data-testid="llm-json-parse-error"
                  className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md text-xs text-red-800 dark:text-red-300 leading-relaxed"
                >
                  <div className="font-semibold text-red-900 dark:text-red-200 mb-0.5">Invalid JSON Output</div>
                  <div>{parseState.error}</div>
                </div>
              ) : parseState.result ? (
                <div
                  data-testid="llm-json-preview"
                  className="border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-md overflow-hidden"
                >
                  <div className="px-3.5 py-2 border-b border-emerald-200/80 dark:border-emerald-800/80 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      <span>
                        Ready to import {parseState.result.importedCount}{' '}
                        {parseState.result.importedCount === 1 ? 'stock' : 'stocks'}
                      </span>
                    </div>
                    <span className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      Merges non-destructively with existing records
                    </span>
                  </div>

                  <div className="divide-y divide-emerald-200/60 dark:divide-emerald-900/60 max-h-40 overflow-y-auto">
                    {parseState.result.summaries.map((item) => {
                      const willUpdate = Boolean(existingGuidanceByTicker[item.ticker]);
                      return (
                        <div
                          key={item.ticker}
                          className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs bg-white/80 dark:bg-slate-900/80"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                              {item.ticker}
                            </span>
                            <span className="text-slate-600 dark:text-slate-400 ml-1.5">{item.companyName}</span>
                            <span className="text-slate-300 dark:text-slate-600 mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span
                              className={
                                willUpdate
                                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                                  : 'text-emerald-700 dark:text-emerald-400 font-medium'
                              }
                            >
                              {willUpdate ? 'Merges into existing' : 'New record'}
                            </span>
                            {!item.matchedLoadedPeer && (
                              <span className="text-slate-500 dark:text-slate-400 ml-1.5">
                                (not in current basket — saved for later)
                              </span>
                            )}
                          </div>

                          <div className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {item.historicalEntryCount} past · {item.forwardEntryCount} fwd ·{' '}
                            {item.directCount} direct
                            {item.estimatedCount > 0 ? ` · ${item.estimatedCount} math` : ''} ·{' '}
                            {item.driverCount} drv · {item.verifiedCitationCount} cited
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {parseState.result.warnings.length > 0 && (
                    <div className="px-3.5 py-2 border-t border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/40 text-[11px] text-amber-900 dark:text-amber-200 space-y-0.5">
                      {parseState.result.warnings.slice(0, 3).map((w, i) => (
                        <div key={i}>Note: {w}</div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Imported guidance merges non-destructively into chart overlays, Forward P/E &amp; EV/EBITDA
            multiples, Q1→Q4 revision trails, and Screener projections immediately.
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded-md cursor-pointer whitespace-nowrap"
            >
              {sessionImportedTickers.length > 0 ? 'Done' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={!parseState.result}
              data-testid="confirm-llm-import-btn"
              onClick={handleCommitImport}
              className="h-8 px-4 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {importCount > 0
                ? `Import ${importCount} ${importCount === 1 ? 'Stock' : 'Stocks'}`
                : 'Import Guidance'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
