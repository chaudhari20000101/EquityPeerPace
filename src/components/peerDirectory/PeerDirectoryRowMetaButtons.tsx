import { Copy, EyeOff, Globe, Loader2, Pencil, Trash2 } from 'lucide-react';
import type { SavedPeerList } from '../../types/financial.ts';

interface PeerDirectoryRowMetaButtonsProps {
  mode: 'my' | 'public';
  list: SavedPeerList;
  canModify: boolean;
  isOwnList: boolean;
  isCloning: boolean;
  onSetConfirmDeleteId: (id: string | null) => void;
  onUpdatePeerList?: (list: SavedPeerList) => void;
  onEditPeerList?: (list: SavedPeerList) => void;
  onCopyAndCustomizeList?: (list: SavedPeerList) => void;
  onDeletePeerList?: (id: string) => void;
  onDuplicatePeerList?: (id: string) => void;
  onClonePublicPeerList?: (list: SavedPeerList) => Promise<void>;
}

export function PeerDirectoryRowMetaButtons({
  mode,
  list,
  canModify,
  isOwnList,
  isCloning,
  onSetConfirmDeleteId,
  onUpdatePeerList,
  onEditPeerList,
  onCopyAndCustomizeList,
  onDeletePeerList,
  onDuplicatePeerList,
  onClonePublicPeerList,
}: PeerDirectoryRowMetaButtonsProps) {
  if (mode === 'my') {
    if (canModify) {
      return (
        <div className="inline-flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-800 ml-0.5">
          {onUpdatePeerList && (
            <button
              type="button"
              onClick={() =>
                onUpdatePeerList({
                  ...list,
                  visibility: list.visibility === 'private' ? 'public' : 'private',
                  updatedAt: new Date().toISOString(),
                })
              }
              data-testid={`toggle-visibility-${list.id}`}
              aria-label={`Toggle visibility for ${list.name}`}
              title={
                list.visibility === 'private'
                  ? 'Private — click to make Public'
                  : 'Public — click to make Private'
              }
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {list.visibility === 'private' ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          {onEditPeerList && (
            <button
              type="button"
              onClick={() => onEditPeerList(list)}
              aria-label={`Edit ${list.name}`}
              title="Edit list"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {onDuplicatePeerList && (
            <button
              type="button"
              onClick={() => onDuplicatePeerList(list.id)}
              aria-label={`Duplicate ${list.name}`}
              title="Duplicate list"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {onDeletePeerList && (
            <button
              type="button"
              onClick={() => onSetConfirmDeleteId(list.id)}
              aria-label={`Delete ${list.name}`}
              title="Delete list"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      );
    }

    if (onCopyAndCustomizeList) {
      return (
        <button
          type="button"
          onClick={() => onCopyAndCustomizeList(list)}
          data-testid={`copy-custom-list-${list.id}`}
          aria-label={`Copy and customize ${list.name}`}
          title="Copy this Admin list to modify and save as your own custom peer list"
          className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Copy className="w-3 h-3" aria-hidden="true" />
          <span>Copy &amp; Edit</span>
        </button>
      );
    }
    return null;
  }

  if (isOwnList) return null;

  return (
    <div className="inline-flex items-center gap-1">
      {onCopyAndCustomizeList && (
        <button
          type="button"
          onClick={() => onCopyAndCustomizeList(list)}
          data-testid={`copy-custom-list-${list.id}`}
          aria-label={`Copy and customize ${list.name}`}
          title="Copy this list to modify and save as your own custom peer list"
          className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Copy className="w-3 h-3" aria-hidden="true" />
          <span>Copy &amp; Edit</span>
        </button>
      )}
      {onClonePublicPeerList && (
        <button
          type="button"
          onClick={() => void onClonePublicPeerList(list)}
          disabled={isCloning}
          data-testid={`clone-public-list-${list.id}`}
          aria-label={`Clone ${list.name}`}
          className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {isCloning ? (
            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
          ) : (
            <Copy className="w-3 h-3" aria-hidden="true" />
          )}
          <span>{isCloning ? 'Cloning…' : 'Clone'}</span>
        </button>
      )}
    </div>
  );
}
