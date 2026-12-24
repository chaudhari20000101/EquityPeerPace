import { memo, useRef, type ChangeEvent } from 'react';
import { CheckCircle2, Upload } from 'lucide-react';
import type { CompanyPeerData, ManagementGuidance } from '../../types/financial.ts';
import type { ParsedExternalGuidanceResult } from '../../utils/guidancePrompt.ts';

export interface LastLlmImportFeedback {
  tickers: string[];
  importedCount: number;
  autoAdvancedTo: string | null;
  remainingUnguided: number;
}

interface LlmPromptRightPanelProps {
  peers: CompanyPeerData[];
  rawJsonInput: string;
  onChangeRawJsonInput: (value: string) => void;
  uploadedFileName: string | null;
  onUploadFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onClearJson: () => void;
  lastImportFeedback: LastLlmImportFeedback | null;
  parseState: {
    result: ParsedExternalGuidanceResult | null;
    error: string | null;
  };
  existingGuidanceByTicker: Record<string, ManagementGuidance>;
  nextPeer: CompanyPeerData | null;
  onJumpToTicker: (ticker: string) => void;
}

export const LlmPromptRightPanel = memo(function LlmPromptRightPanel({
  peers,
  rawJsonInput,
  onChangeRawJsonInput,
  uploadedFileName,
  onUploadFile,
  onClearJson,
  lastImportFeedback,
  parseState,
  existingGuidanceByTicker,
  nextPeer,
  onJumpToTicker,
}: LlmPromptRightPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    onUploadFile(e);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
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
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upload .json</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.txt,application/json,text/plain"
            data-testid="llm-upload-json-input"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload external LLM guidance JSON file"
          />

          {rawJsonInput.trim().length > 0 && (
            <button
              type="button"
              data-testid="llm-clear-json-btn"
              onClick={onClearJson}
              className="min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {uploadedFileName && (
        <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
          Loaded file:{' '}
          <strong className="text-slate-900 dark:text-slate-100">{uploadedFileName}</strong>
        </div>
      )}

      <textarea
        value={rawJsonInput}
        onChange={(e) => onChangeRawJsonInput(e.target.value)}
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
              aria-live="polite"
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
                    <span className="font-mono">{lastImportFeedback.tickers.join(', ')}</span> (
                    {lastImportFeedback.importedCount}{' '}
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
                      onClick={() => onJumpToTicker(lastImportFeedback.tickers[0])}
                      className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 rounded-md transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      Back to {lastImportFeedback.tickers[0]}
                    </button>
                  )}
                {!lastImportFeedback.autoAdvancedTo && nextPeer && (
                  <button
                    type="button"
                    data-testid="llm-import-next-stock-btn"
                    onClick={() => onJumpToTicker(nextPeer.ticker)}
                    className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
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
              Accepts compact JSON (
              <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200">src</code>{' '}
              source IDs, flat entries, omitted defaults) and full revision-trail payloads. Verifies
              primary disclosure URLs,{' '}
              <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200">
                direct
              </code>{' '}
              vs.{' '}
              <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200">
                estimated
              </code>{' '}
              math, and feeds Forward P/E &amp; EV/EBITDA multiples automatically.
            </div>
          )
        ) : parseState.error ? (
          <div
            role="alert"
            data-testid="llm-json-parse-error"
            className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md text-xs text-red-800 dark:text-red-300 leading-relaxed"
          >
            <div className="font-semibold text-red-900 dark:text-red-200 mb-0.5">
              Invalid JSON Output
            </div>
            <div>{parseState.error}</div>
          </div>
        ) : parseState.result ? (
          <div
            data-testid="llm-json-preview"
            aria-live="polite"
            className="border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-md overflow-hidden"
          >
            <div className="px-3.5 py-2 border-b border-emerald-200/80 dark:border-emerald-800/80 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-900 dark:text-emerald-200">
                <CheckCircle2
                  className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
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
                      <span className="text-slate-600 dark:text-slate-400 ml-1.5">
                        {item.companyName}
                      </span>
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
  );
});
