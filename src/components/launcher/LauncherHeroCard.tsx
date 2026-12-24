import { lazy, Suspense, useRef, type ChangeEvent } from 'react';
import { ArrowLeft, Compass, FolderOpen, Plus, Upload } from 'lucide-react';
import type { usePeerListEditor } from '../../hooks/usePeerListEditor.ts';

const PeerListEditorForm = lazy(() =>
  import('./PeerListEditorForm.tsx').then((m) => ({
    default: m.PeerListEditorForm,
  })),
);

type PeerListEditorState = ReturnType<typeof usePeerListEditor>;

interface LauncherHeroCardProps {
  activeStudyPeerCount: number;
  isSignedIn: boolean;
  editor: PeerListEditorState;
  onReturnToActiveStudy?: () => void;
  onOpenScreenerMarket: (initialTickers?: string[]) => void;
  onLoadWorkspaceJson: (rawJsonText: string) => void;
  onOpenImportHtml: () => void;
}

export function LauncherHeroCard({
  activeStudyPeerCount,
  isSignedIn,
  editor,
  onReturnToActiveStudy,
  onOpenScreenerMarket,
  onLoadWorkspaceJson,
  onOpenImportHtml,
}: LauncherHeroCardProps) {
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const handleWorkspaceFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      onLoadWorkspaceJson(text);
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 sm:p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          {activeStudyPeerCount > 0 && onReturnToActiveStudy && (
            <button
              type="button"
              onClick={onReturnToActiveStudy}
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-1 sm:px-0 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline mb-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Return to Active Study ({activeStudyPeerCount} stocks loaded)</span>
            </button>
          )}
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Choose a Peer Group to Study
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Nothing is fetched automatically on load. Pick one of your saved peer lists, explore
            the Public Community Gallery, build a custom list from Screener.in industries, or open
            cached stocks instantly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenScreenerMarket()}
            data-testid="launcher-explore-market-btn"
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>Explore Screener Market</span>
          </button>
          <button
            type="button"
            onClick={() => editor.openCreateForm()}
            data-testid="launcher-new-list-btn"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Custom List</span>
          </button>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load JSON</span>
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleWorkspaceFileChange}
            className="hidden"
            aria-label="Load workspace JSON backup"
          />
          <button
            type="button"
            onClick={onOpenImportHtml}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import HTML</span>
          </button>
        </div>
      </div>

      {editor.editorMode !== 'closed' && (
        <Suspense
          fallback={
            <div className="h-36 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
          }
        >
          <PeerListEditorForm
            editorFormRef={editor.editorFormRef}
            editorMode={editor.editorMode}
            editingList={editor.editingList}
            copySourceName={editor.copySourceName}
            isSignedIn={isSignedIn}
            formName={editor.formName}
            formSector={editor.formSector}
            formTickers={editor.formTickers}
            formNotes={editor.formNotes}
            formVisibility={editor.formVisibility}
            formError={editor.formError}
            onNameChange={editor.setFormName}
            onSectorChange={editor.setFormSector}
            onTickersChange={editor.setFormTickers}
            onNotesChange={editor.setFormNotes}
            onVisibilityChange={editor.setFormVisibility}
            onSubmit={editor.handleFormSubmit}
            onClose={editor.closeForm}
          />
        </Suspense>
      )}
    </section>
  );
}
