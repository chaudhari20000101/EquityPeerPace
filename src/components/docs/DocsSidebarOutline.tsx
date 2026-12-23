import type { MarkdownBlock } from './markdownParser.ts';

interface DocsSidebarOutlineProps {
  fileName: string;
  headings: Array<Extract<MarkdownBlock, { type: 'heading' }>>;
  onJumpToHeading: (id: string) => void;
}

export function DocsSidebarOutline({
  fileName,
  headings,
  onJumpToHeading,
}: DocsSidebarOutlineProps) {
  return (
    <aside
      aria-label="Document section outline"
      className="hidden lg:block w-60 border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60 overflow-y-auto p-4 shrink-0"
    >
      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
        On This Page ({fileName})
      </div>
      <nav aria-label="Section links" className="space-y-1">
        {headings.map((h) => {
          const cleanHeading = h.text.replace(/`/g, '').replace(/\*\*/g, '');
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => onJumpToHeading(h.id)}
              className={`block w-full text-left text-xs py-1 rounded hover:text-blue-700 dark:hover:text-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors truncate cursor-pointer ${
                h.level === 3
                  ? 'pl-3 text-slate-500 dark:text-slate-400'
                  : 'font-medium text-slate-700 dark:text-slate-300'
              }`}
              title={cleanHeading}
            >
              {cleanHeading}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
