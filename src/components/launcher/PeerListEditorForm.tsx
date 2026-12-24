import { type FormEvent, type RefObject } from 'react';
import { EyeOff, Globe, X } from 'lucide-react';
import type { PeerListVisibility, SavedPeerList } from '../../types/financial.ts';

interface PeerListEditorFormProps {
  editorFormRef: RefObject<HTMLFormElement | null>;
  editorMode: 'create' | 'edit' | 'copy';
  editingList: SavedPeerList | null;
  copySourceName: string | null;
  isSignedIn: boolean;
  formName: string;
  formSector: string;
  formTickers: string;
  formNotes: string;
  formVisibility: PeerListVisibility;
  formError: string | null;
  onNameChange: (v: string) => void;
  onSectorChange: (v: string) => void;
  onTickersChange: (v: string) => void;
  onNotesChange: (v: string) => void;
  onVisibilityChange: (v: PeerListVisibility) => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export function PeerListEditorForm({
  editorFormRef,
  editorMode,
  editingList,
  copySourceName,
  isSignedIn,
  formName,
  formSector,
  formTickers,
  formNotes,
  formVisibility,
  formError,
  onNameChange,
  onSectorChange,
  onTickersChange,
  onNotesChange,
  onVisibilityChange,
  onSubmit,
  onClose,
}: PeerListEditorFormProps) {
  return (
    <form
      ref={editorFormRef}
      onSubmit={onSubmit}
      data-testid="peer-list-editor-form"
      className="mt-4 p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-md space-y-3"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            {editorMode === 'edit'
              ? `Edit Peer List — ${editingList?.name}`
              : editorMode === 'copy'
                ? `Copy & Customize Peer List — ${copySourceName}`
                : 'Create Custom Peer List'}
          </h2>
          {editorMode === 'copy' && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Original Admin peer list stays unchanged. Customize tickers, name, or notes below and
              save as your own {isSignedIn ? 'Google cloud' : 'browser-local'} custom list.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          aria-label="Close list editor"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            List Name *
          </label>
          <input
            type="text"
            value={formName}
            onChange={(e) => onNameChange(e.target.value)}
            maxLength={140}
            placeholder="e.g. Value Retail Core"
            data-testid="list-editor-name"
            className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Sector / Industry Tag
          </label>
          <input
            type="text"
            value={formSector}
            onChange={(e) => onSectorChange(e.target.value)}
            maxLength={100}
            placeholder="e.g. Diversified Retail"
            data-testid="list-editor-sector"
            className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Tickers (comma or space separated) *
          </label>
          <input
            type="text"
            value={formTickers}
            onChange={(e) => onTickersChange(e.target.value)}
            placeholder="TRENT, V2RETAIL, VMART, STYLEBAAZA"
            data-testid="list-editor-tickers"
            className="w-full h-9 px-3 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 space-y-1">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Research Notes (optional)
          </label>
          <input
            type="text"
            value={formNotes}
            onChange={(e) => onNotesChange(e.target.value)}
            maxLength={400}
            placeholder="Key thesis, store expansion watch, or margin comparison notes"
            data-testid="list-editor-notes"
            className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Gallery Visibility
          </label>
          <div className="grid grid-cols-2 gap-1.5 min-h-[36px]">
            <button
              type="button"
              onClick={() => onVisibilityChange('public')}
              data-testid="list-editor-vis-public"
              className={`inline-flex items-center justify-center gap-1.5 h-9 text-xs font-semibold rounded-md border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                formVisibility === 'public'
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 dark:border-blue-500 text-blue-800 dark:text-blue-200'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Public</span>
            </button>
            <button
              type="button"
              onClick={() => onVisibilityChange('private')}
              data-testid="list-editor-vis-private"
              className={`inline-flex items-center justify-center gap-1.5 h-9 text-xs font-semibold rounded-md border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                formVisibility === 'private'
                  ? 'bg-slate-200 dark:bg-slate-800 border-slate-700 dark:border-slate-400 text-slate-900 dark:text-slate-100'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Private</span>
            </button>
          </div>
        </div>
      </div>

      {formError && (
        <p className="text-xs text-red-700 dark:text-red-300 font-medium">{formError}</p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="h-9 sm:h-8 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="list-editor-save-btn"
          className="h-9 sm:h-8 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          {editorMode === 'edit'
            ? 'Update Peer List'
            : editorMode === 'copy'
              ? 'Save Custom Peer List'
              : 'Save Peer List'}
        </button>
      </div>
    </form>
  );
}
