import { ALPHABET_BUCKETS, type AlphabetBucket } from '../../utils/peerListCatalog.ts';

interface DirectoryAlphabetBarProps {
  startsWithLetter: AlphabetBucket | null;
  alphabetCounts: Record<string, number>;
  onSelectLetter: (letter: AlphabetBucket | null) => void;
}

export function DirectoryAlphabetBar({
  startsWithLetter,
  alphabetCounts,
  onSelectLetter,
}: DirectoryAlphabetBarProps) {
  return (
    <div
      role="group"
      aria-label="Jump to peer group by starting letter"
      data-testid="alphabet-jump-bar"
      className="px-3.5 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center gap-0.5 overflow-x-auto"
    >
      <button
        type="button"
        onClick={() => onSelectLetter(null)}
        aria-pressed={startsWithLetter === null}
        className={`min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 sm:h-6 px-2.5 sm:px-2 text-[11px] font-semibold rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer shrink-0 ${
          startsWithLetter === null
            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
        }`}
      >
        All
      </button>
      {ALPHABET_BUCKETS.map((letter) => {
        const count = alphabetCounts[letter] ?? 0;
        const isActive = startsWithLetter === letter;
        return (
          <button
            key={letter}
            type="button"
            disabled={count === 0 && !isActive}
            onClick={() => onSelectLetter(isActive ? null : letter)}
            aria-pressed={isActive}
            title={
              count > 0
                ? `${letter} — ${count} ${count === 1 ? 'peer group' : 'peer groups'}`
                : `No peer groups starting with ${letter}`
            }
            className={`min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 sm:w-6 sm:h-6 text-[11px] font-mono font-semibold rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors shrink-0 ${
              isActive
                ? 'bg-blue-700 dark:bg-blue-600 text-white cursor-pointer'
                : count > 0
                  ? 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer'
                  : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
            }`}
          >
            {letter}
          </button>
        );
      })}
    </div>
  );
}
