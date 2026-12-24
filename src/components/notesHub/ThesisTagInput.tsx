import { memo, useState, type KeyboardEvent } from 'react';
import { Plus, Tag, X } from 'lucide-react';
import {
  MAX_THESIS_TAG_LENGTH,
  MAX_THESIS_TAGS,
  normalizeThesisTags,
  SUGGESTED_THESIS_TAGS,
} from '../../utils/researchThesis.ts';

interface ThesisTagInputProps {
  idPrefix: string;
  tags: readonly string[] | undefined;
  onChange: (nextTags: string[]) => void;
  testIdPrefix?: string;
}

export const ThesisTagInput = memo(function ThesisTagInput({
  idPrefix,
  tags,
  onChange,
  testIdPrefix = 'thesis-tag',
}: ThesisTagInputProps) {
  const [draft, setDraft] = useState('');
  const current = normalizeThesisTags(tags);
  const atLimit = current.length >= MAX_THESIS_TAGS;

  const commitTag = (raw: string) => {
    const clean = raw.replace(/,/g, '').replace(/\s+/g, ' ').trim();
    if (!clean || atLimit) {
      setDraft('');
      return;
    }
    const next = normalizeThesisTags([...current, clean]);
    onChange(next);
    setDraft('');
  };

  const handleRemove = (tagToRemove: string) => {
    const key = tagToRemove.toLowerCase();
    onChange(current.filter((t) => t.toLowerCase() !== key));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitTag(draft);
    } else if (e.key === 'Backspace' && !draft && current.length > 0) {
      onChange(current.slice(0, -1));
    }
  };

  const unusedSuggestions = SUGGESTED_THESIS_TAGS.filter(
    (s) => !current.some((t) => t.toLowerCase() === s.toLowerCase()),
  ).slice(0, 5);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`${idPrefix}-tag-input`}
          className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          <Tag className="w-3 h-3" aria-hidden="true" />
          <span>Research Tags</span>
        </label>
        <span className="font-mono tabular-nums text-[10px] text-slate-400">
          {current.length}/{MAX_THESIS_TAGS}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {current.map((tag) => (
          <span
            key={tag}
            data-testid={`${testIdPrefix}-chip-${tag.toLowerCase().replace(/\s+/g, '-')}`}
            className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 rounded"
          >
            <span>{tag}</span>
            <button
              type="button"
              onClick={() => handleRemove(tag)}
              aria-label={`Remove tag ${tag}`}
              className="inline-flex items-center justify-center w-4 h-4 rounded hover:bg-indigo-200/70 dark:hover:bg-indigo-800/70 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
            >
              <X className="w-2.5 h-2.5" aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <input
          id={`${idPrefix}-tag-input`}
          data-testid={`${testIdPrefix}-input`}
          type="text"
          value={draft}
          disabled={atLimit}
          maxLength={MAX_THESIS_TAG_LENGTH}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={atLimit ? 'Max 8 tags reached' : 'Add tag (Enter or comma)...'}
          className="flex-1 min-w-0 h-8 sm:h-7 px-2 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <button
          type="button"
          disabled={atLimit || !draft.trim()}
          data-testid={`${testIdPrefix}-add-btn`}
          onClick={() => commitTag(draft)}
          className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 rounded cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
          <span>Add</span>
        </button>
      </div>

      {!atLimit && unusedSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {unusedSuggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => commitTag(tag)}
              data-testid={`${testIdPrefix}-suggest-${tag.toLowerCase().replace(/\s+/g, '-')}`}
              className="inline-flex items-center h-6 px-2 text-[10px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-600"
            >
              + {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
