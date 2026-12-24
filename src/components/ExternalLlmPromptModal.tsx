import { AlertTriangle, FileCode2, X } from 'lucide-react';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import type { ParsedExternalGuidanceResult } from '../utils/guidancePrompt.ts';
import { LlmPromptLeftPanel } from './llmPrompt/LlmPromptLeftPanel.tsx';
import { LlmPromptRightPanel } from './llmPrompt/LlmPromptRightPanel.tsx';
import { useExternalLlmPrompt } from '../hooks/useExternalLlmPrompt.ts';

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
  const state = useExternalLlmPrompt({
    isOpen,
    peers,
    initialTicker,
    initialScope,
    existingGuidanceByTicker,
    onClose,
    onConfirmImport,
  });

  if (!isOpen || peers.length === 0) return null;

  const importCount = state.parseState.result?.importedCount ?? 0;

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
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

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

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          <LlmPromptLeftPanel
            peers={peers}
            scope={state.scope}
            onChangeScope={state.setScope}
            selectedPeer={state.selectedPeer}
            selectedPeerContext={state.selectedPeerContext}
            onSelectTicker={state.handleSelectTicker}
            sessionImportedTickers={state.sessionImportedTickers}
            existingGuidanceByTicker={existingGuidanceByTicker}
            guidedCount={state.guidedCount}
            remainingUnguidedCount={state.remainingUnguidedCount}
            autoAdvance={state.autoAdvance}
            onToggleAutoAdvance={state.handleToggleAutoAdvance}
            activeSectorLabel={state.activeSectorLabel}
            promptPrefs={state.promptPrefs}
            onUpdatePromptPrefs={state.updatePromptPrefs}
            promptText={state.promptText}
            copied={state.copied}
            onCopyPrompt={() => void state.handleCopyPrompt()}
            onDownloadPromptTxt={state.handleDownloadPromptTxt}
          />
          <LlmPromptRightPanel
            peers={peers}
            rawJsonInput={state.rawJsonInput}
            onChangeRawJsonInput={state.handleChangeRawJsonInput}
            uploadedFileName={state.uploadedFileName}
            onUploadFile={state.handleUploadFile}
            onClearJson={state.handleClearJson}
            lastImportFeedback={state.lastImportFeedback}
            parseState={state.parseState}
            existingGuidanceByTicker={existingGuidanceByTicker}
            nextPeer={state.nextPeer}
            onJumpToTicker={state.handleSelectTicker}
          />
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Imported guidance merges non-destructively into chart overlays, Forward P/E &amp; EV/EBITDA
            multiples, Q1→Q4 revision trails, and Screener projections immediately.
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded-md cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {state.sessionImportedTickers.length > 0 ? 'Done' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={!state.parseState.result}
              data-testid="confirm-llm-import-btn"
              onClick={state.handleCommitImport}
              className="min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-4 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
