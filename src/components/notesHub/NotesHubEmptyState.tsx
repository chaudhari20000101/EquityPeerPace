import { Plus, StickyNote } from 'lucide-react';

interface NotesHubEmptyStateProps {
  onAddFirstNote: () => void;
}

export function NotesHubEmptyState({ onAddFirstNote }: NotesHubEmptyStateProps) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-10 text-center space-y-3">
      <div className="w-10 h-10 mx-auto rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center">
        <StickyNote className="w-5 h-5" aria-hidden="true" />
      </div>
      <div>
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
          No stock notes saved yet
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
          Add your first conviction rating, buy zone, exit target, or research memo for any cached stock right here—or click the note icon next to any company inside Peer Matrix.
        </p>
      </div>
      <button
        type="button"
        onClick={onAddFirstNote}
        className="inline-flex items-center gap-1.5 min-h-[36px] h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Add First Stock Note</span>
      </button>
    </div>
  );
}
