import { Copy, Lock, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import type { SavedPeerList } from '../../types/financial.ts';
import type { PeerListWithStats } from '../../utils/peerListCatalog.ts';

interface PeerDirectoryCardHeaderProps {
  mode: 'my' | 'public';
  entry: PeerListWithStats;
  isAdminAuthenticated: boolean;
  isAdminList: boolean;
  canModify: boolean;
  isOwnList: boolean;
  isDeleting: boolean;
  onSetConfirmDeleteId: (id: string | null) => void;
  onUpdatePeerList?: (list: SavedPeerList) => void;
  onEditPeerList?: (list: SavedPeerList) => void;
  onCopyAndCustomizeList?: (list: SavedPeerList) => void;
  onDeletePeerList?: (id: string) => void;
  onDuplicatePeerList?: (id: string) => void;
  onTogglePinPeerList?: (id: string) => void;
}

export function PeerDirectoryCardHeader({
  mode,
  entry,
  isAdminAuthenticated,
  isAdminList,
  canModify,
  isOwnList,
  isDeleting,
  onSetConfirmDeleteId,
  onUpdatePeerList,
  onEditPeerList,
  onCopyAndCustomizeList,
  onDeletePeerList,
  onDuplicatePeerList,
  onTogglePinPeerList,
}: PeerDirectoryCardHeaderProps) {
  const { list } = entry;

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            {list.name}
          </h3>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap mt-0.5">
            {mode === 'my' && isAdminList && !isAdminAuthenticated && (
              <>
                <span
                  data-testid={`admin-readonly-tag-${list.id}`}
                  className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300"
                >
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  <span>Admin · Read-only</span>
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {mode === 'public' && (
              <>
                <span>by {list.ownerName || 'Community Member'}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{entry.normalizedSectorLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {list.tickers.length} {list.tickers.length === 1 ? 'stock' : 'stocks'}
            </span>
            {mode === 'my' && list.pinned && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-700 dark:text-blue-400 font-semibold">Pinned</span>
              </>
            )}
            {mode === 'my' && canModify && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePeerList?.({
                      ...list,
                      visibility: list.visibility === 'private' ? 'public' : 'private',
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  data-testid={`toggle-visibility-${list.id}`}
                  className="inline-flex items-center min-h-[36px] sm:min-h-0 px-1 sm:px-0 hover:underline font-medium text-slate-700 dark:text-slate-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  {list.visibility === 'private' ? 'Private' : 'Public'}
                </button>
              </>
            )}
            {mode === 'public' && isOwnList && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-700 dark:text-blue-400 font-semibold">Yours</span>
              </>
            )}
          </div>
        </div>

        {mode === 'my' && (
          <div className="flex items-center gap-0.5 shrink-0">
            {canModify ? (
              <>
                {onTogglePinPeerList && (
                  <button
                    type="button"
                    onClick={() => onTogglePinPeerList(list.id)}
                    aria-label={list.pinned ? `Unpin ${list.name}` : `Pin ${list.name}`}
                    title={list.pinned ? 'Unpin list' : 'Pin list to top'}
                    className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    {list.pinned ? (
                      <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
                {onEditPeerList && (
                  <button
                    type="button"
                    onClick={() => onEditPeerList(list)}
                    aria-label={`Edit ${list.name}`}
                    title="Edit list"
                    className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                    className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
                {onDeletePeerList && (
                  <button
                    type="button"
                    onClick={() => onSetConfirmDeleteId(isDeleting ? null : list.id)}
                    aria-label={`Delete ${list.name}`}
                    title="Delete list"
                    className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </>
            ) : onCopyAndCustomizeList ? (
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
            ) : null}
          </div>
        )}
      </div>

      {isDeleting && canModify && onDeletePeerList && (
        <div className="p-2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded flex items-center justify-between gap-2 text-xs">
          <span className="text-red-800 dark:text-red-200 font-medium">
            Delete this saved list?
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSetConfirmDeleteId(null)}
              className="min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onDeletePeerList(list.id);
                onSetConfirmDeleteId(null);
              }}
              className="min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 sm:py-0.5 text-[11px] font-semibold bg-red-700 text-white rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </>
  );
}
