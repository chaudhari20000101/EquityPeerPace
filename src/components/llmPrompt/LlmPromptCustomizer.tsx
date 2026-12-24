import {
  SECTOR_TEMPLATE_OPTIONS,
  type PromptSectorArchetype,
} from '../../utils/guidancePrompt.ts';
import type { SavedPromptPrefs } from './llmPromptPrefs.ts';

interface LlmPromptCustomizerProps {
  promptPrefs: SavedPromptPrefs;
  onUpdatePromptPrefs: (patch: Partial<SavedPromptPrefs>) => void;
}

export function LlmPromptCustomizer({
  promptPrefs,
  onUpdatePromptPrefs,
}: LlmPromptCustomizerProps) {
  return (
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
          className="min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-medium bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              className={`min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-0.5 text-[10px] font-mono font-semibold rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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
            className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          <span>Allow simple math (Sales × OPM)</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={promptPrefs.includePast4Q}
            onChange={(e) => onUpdatePromptPrefs({ includePast4Q: e.target.checked })}
            className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600"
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
        className="w-full min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      />
    </div>
  );
}
