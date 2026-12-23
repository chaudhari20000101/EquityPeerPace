import { memo } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { CompanyPeerData, ManagementGuidance } from '../../types/financial.ts';
import {
  SECTOR_TEMPLATE_OPTIONS,
  type PeerPromptContext,
  type PromptSectorArchetype,
} from '../../utils/guidancePrompt.ts';
import type { SavedPromptPrefs } from './llmPromptPrefs.ts';

interface LlmPromptLeftPanelProps {
  peers: CompanyPeerData[];
  scope: 'single' | 'batch';
  onChangeScope: (scope: 'single' | 'batch') => void;
  selectedPeer: CompanyPeerData | null;
  selectedPeerContext: PeerPromptContext | null;
  onSelectTicker: (ticker: string) => void;
  sessionImportedTickers: string[];
  existingGuidanceByTicker: Record<string, ManagementGuidance>;
  guidedCount: number;
  remainingUnguidedCount: number;
  autoAdvance: boolean;
  onToggleAutoAdvance: (checked: boolean) => void;
  activeSectorLabel: string;
  promptPrefs: SavedPromptPrefs;
  onUpdatePromptPrefs: (patch: Partial<SavedPromptPrefs>) => void;
  promptText: string;
  copied: boolean;
  onCopyPrompt: () => void;
  onDownloadPromptTxt: () => void;
}

export const LlmPromptLeftPanel = memo(function LlmPromptLeftPanel({
  peers,
  scope,
  onChangeScope,
  selectedPeer,
  selectedPeerContext,
  onSelectTicker,
  sessionImportedTickers,
  existingGuidanceByTicker,
  guidedCount,
  remainingUnguidedCount,
  autoAdvance,
  onToggleAutoAdvance,
  activeSectorLabel,
  promptPrefs,
  onUpdatePromptPrefs,
  promptText,
  copied,
  onCopyPrompt,
  onDownloadPromptTxt,
}: LlmPromptLeftPanelProps) {
  return (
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
            onClick={() => onChangeScope('single')}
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
            onClick={() => onChangeScope('batch')}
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
              onChange={(e) => onSelectTicker(e.target.value)}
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
              aria-live="polite"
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
                onChange={(e) => onToggleAutoAdvance(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
              />
              <span>Auto-advance to next unguided peer after import</span>
            </label>
          )}

          <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 leading-relaxed">
            <span>
              Sector:{' '}
              <strong className="text-slate-900 dark:text-slate-100">{activeSectorLabel}</strong>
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
          Batch prompt injects Screener TTM baselines, sector profiles, &amp; last 4 quarters for
          all{' '}
          <strong className="text-slate-900 dark:text-slate-100">
            {peers.length} loaded peers
          </strong>
          :{' '}
          <span className="text-slate-800 dark:text-slate-200">
            {peers.map((p) => p.ticker).join(' · ')}
          </span>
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
              onUpdatePromptPrefs({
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

          <div
            className="inline-flex items-center p-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded ml-auto"
            role="group"
            aria-label="Guidance projection horizon"
          >
            {([2, 3] as const).map((yr) => (
              <button
                key={yr}
                type="button"
                aria-pressed={promptPrefs.horizonYears === yr}
                onClick={() => onUpdatePromptPrefs({ horizonYears: yr })}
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
              onChange={(e) => onUpdatePromptPrefs({ includeSimpleMath: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <span>Allow simple math (Sales × OPM)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={promptPrefs.includePast4Q}
              onChange={(e) => onUpdatePromptPrefs({ includePast4Q: e.target.checked })}
              className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <span>Include last 4Q Promise vs Delivery</span>
          </label>
        </div>

        <input
          type="text"
          aria-label="Optional analyst focus note"
          data-testid="llm-prompt-custom-focus"
          value={promptPrefs.customFocus}
          onChange={(e) => onUpdatePromptPrefs({ customFocus: e.target.value })}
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
            onClick={onCopyPrompt}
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
            onClick={onDownloadPromptTxt}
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
        <strong className="text-slate-800 dark:text-slate-200">Step 2 · Run externally:</strong>{' '}
        Paste into{' '}
        <span className="font-medium text-slate-800 dark:text-slate-200">
          ChatGPT, Perplexity, Gemini, or Claude
        </span>{' '}
        with <strong className="text-slate-800 dark:text-slate-200">Web Search</strong> enabled,
        then paste or upload the JSON block on the right.
      </div>
    </div>
  );
});
