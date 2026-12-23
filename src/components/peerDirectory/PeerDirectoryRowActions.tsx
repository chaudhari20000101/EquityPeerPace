import {
  Copy,
  DownloadCloud,
  EyeOff,
  Globe,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import type { PeerFetchProgressState, SavedPeerList } from '../../types/financial.ts';
import type { PeerListWithStats } from '../../utils/peerListCatalog.ts';

interface PeerDirectoryRowActionsProps {
  mode: 'my' | 'public';
  entry: PeerListWithStats;
  isDeleting: boolean;
  canModify: boolean;
  isOwnList: boolean;
  isCloning: boolean;
  isThisListFetching: boolean;
  fetchProgress?: PeerFetchProgressState;
  isAnyFetchActive: boolean;
  onSetConfirmDeleteId: (id: string | null) => void;
  onOpenStudyList: (opts: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onTriggerFetchList: (list: SavedPeerList) => void;
  onRefetchPeerList?: (opts: {
    tickers: string[];
    listId?: string | null;
    listName?: string | null;
  }) => void;
  onStopFetching?: () => void;
  onUpdatePeerList?: (list: SavedPeerList) => void;
  onEditPeerList?: (list: SavedPeerList) => void;
  onCopyAndCustomizeList?: (list: SavedPeerList) => void;
  onDeletePeerList?: (id: string) => void;
  onDuplicatePeerList?: (id: string) => void;
  onClonePublicPeerList?: (list: SavedPeerList) => Promise<void>;
}

export function PeerDirectoryRowActions({
  mode,
  entry,
  isDeleting,
  canModify,
  isOwnList,
  isCloning,
  isThisListFetching,
  fetchProgress,
  isAnyFetchActive,
  onSetConfirmDeleteId,
  onOpenStudyList,
  onTriggerFetchList,
  onRefetchPeerList,
  onStopFetching,
  onUpdatePeerList,
  onEditPeerList,
  onCopyAndCustomizeList,
  onDeletePeerList,
  onDuplicatePeerList,
  onClonePublicPeerList,
}: PeerDirectoryRowActionsProps) {
  const { list, stats } = entry;

  if (isDeleting && canModify && mode === 'my' && onDeletePeerList) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <span className="text-[11px] text-red-700 dark:text-red-300 font-medium">
          Delete?
        </span>
        <button
          type="button"
          onClick={() => onSetConfirmDeleteId(null)}
          className="h-7 px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onDeletePeerList(list.id);
            onSetConfirmDeleteId(null);
          }}
          className="h-7 px-2 text-[11px] font-semibold bg-red-700 text-white rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          Confirm
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center justify-end gap-1">
      {isThisListFetching && fetchProgress ? (
        <button
          type="button"
          onClick={() => onStopFetching?.()}
          data-testid={`stop-fetching-list-${list.id}`}
          aria-label={`Stop fetching ${list.name}`}
          className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-800 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
          <span>Stop</span>
        </button>
      ) : stats.missingCount === 0 ? (
        <>
          <button
            type="button"
            onClick={() =>
              onOpenStudyList({
                tickers: list.tickers,
                listId: list.id,
                mode: 'cached-only',
              })
            }
            data-testid={
              mode === 'my'
                ? `open-saved-list-instant-${list.id}`
                : `open-public-list-${list.id}`
            }
            className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <Play className="w-3 h-3" aria-hidden="true" />
            <span>Open</span>
          </button>
          {mode === 'my' && onRefetchPeerList && (
            <button
              type="button"
              disabled={isAnyFetchActive}
              onClick={() =>
                onRefetchPeerList({
                  tickers: list.tickers,
                  listId: list.id,
                  listName: list.name,
                })
              }
              data-testid={`refetch-saved-list-${list.id}`}
              aria-label={`Refetch ${list.name}`}
              title={
                isAnyFetchActive
                  ? 'Wait for the current fetch to finish or click Stop'
                  : `Refetch fresh fundamentals & weekly prices for all ${list.tickers.length} ${
                      list.tickers.length === 1 ? 'stock' : 'stocks'
                    }`
              }
              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Refetch</span>
            </button>
          )}
        </>
      ) : stats.cachedCount > 0 ? (
        <>
          <button
            type="button"
            onClick={() =>
              onOpenStudyList({
                tickers: list.tickers,
                listId: list.id,
                mode: 'cached-only',
              })
            }
            data-testid={
              mode === 'my'
                ? `open-saved-list-cached-${list.id}`
                : `open-public-list-${list.id}`
            }
            title={`Open ${stats.cachedCount} already-fetched stocks`}
            className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <Play className="w-3 h-3" aria-hidden="true" />
            <span>Open ({stats.cachedCount})</span>
          </button>
          {mode === 'my' && (
            <button
              type="button"
              disabled={isAnyFetchActive}
              onClick={() => onTriggerFetchList(list)}
              data-testid={`open-saved-list-fetch-${list.id}`}
              title={
                isAnyFetchActive
                  ? 'Wait for the current fetch to finish or click Stop'
                  : `Fetch ${stats.missingCount} remaining stocks`
              }
              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <DownloadCloud className="w-3 h-3" aria-hidden="true" />
              <span>Fetch {stats.missingCount}</span>
            </button>
          )}
          {mode === 'my' && onRefetchPeerList && (
            <button
              type="button"
              disabled={isAnyFetchActive}
              onClick={() =>
                onRefetchPeerList({
                  tickers: list.tickers,
                  listId: list.id,
                  listName: list.name,
                })
              }
              data-testid={`refetch-saved-list-${list.id}`}
              aria-label={`Refetch all stocks in ${list.name}`}
              title={
                isAnyFetchActive
                  ? 'Wait for the current fetch to finish or click Stop'
                  : `Refetch fresh fundamentals & weekly prices for all ${list.tickers.length} stocks`
              }
              className="inline-flex items-center justify-center h-7 w-7 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </>
      ) : (
        <button
          type="button"
          disabled={isAnyFetchActive}
          onClick={() => onTriggerFetchList(list)}
          data-testid={
            mode === 'my'
              ? `open-saved-list-fetch-${list.id}`
              : `open-public-list-${list.id}`
          }
          title={
            isAnyFetchActive
              ? 'Wait for the current fetch to finish or click Stop'
              : `Fetch ${list.tickers.length} ${list.tickers.length === 1 ? 'stock' : 'stocks'}`
          }
          className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <DownloadCloud className="w-3 h-3" aria-hidden="true" />
          <span>Fetch</span>
        </button>
      )}

      {mode === 'my' ? (
        canModify ? (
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
                className="p-1.5 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : onCopyAndCustomizeList ? (
          <button
            type="button"
            onClick={() => onCopyAndCustomizeList(list)}
            data-testid={`copy-custom-list-${list.id}`}
            aria-label={`Copy and customize ${list.name}`}
            title="Copy this Admin list to modify and save as your own custom peer list"
            className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Copy className="w-3 h-3" aria-hidden="true" />
            <span>Copy &amp; Edit</span>
          </button>
        ) : null
      ) : (
        !isOwnList && (
          <div className="inline-flex items-center gap-1">
            {onCopyAndCustomizeList && (
              <button
                type="button"
                onClick={() => onCopyAndCustomizeList(list)}
                data-testid={`copy-custom-list-${list.id}`}
                aria-label={`Copy and customize ${list.name}`}
                title="Copy this list to modify and save as your own custom peer list"
                className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
        )
      )}
    </div>
  );
}
