import { DownloadCloud, Play, RefreshCw, Square } from 'lucide-react';
import type { PeerFetchProgressState, SavedPeerList } from '../../types/financial.ts';
import type { PeerListWithStats } from '../../utils/peerListCatalog.ts';
import { PeerDirectoryRowMetaButtons } from './PeerDirectoryRowMetaButtons.tsx';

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
          className="min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 sm:px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onDeletePeerList(list.id);
            onSetConfirmDeleteId(null);
          }}
          className="min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 sm:px-2 text-[11px] font-semibold bg-red-700 text-white rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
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
          className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-800 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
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
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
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
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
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
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 sm:h-7 sm:w-7 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
          className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <DownloadCloud className="w-3 h-3" aria-hidden="true" />
          <span>Fetch</span>
        </button>
      )}

      <PeerDirectoryRowMetaButtons
        mode={mode}
        list={list}
        canModify={canModify}
        isOwnList={isOwnList}
        isCloning={isCloning}
        onSetConfirmDeleteId={onSetConfirmDeleteId}
        onUpdatePeerList={onUpdatePeerList}
        onEditPeerList={onEditPeerList}
        onCopyAndCustomizeList={onCopyAndCustomizeList}
        onDeletePeerList={onDeletePeerList}
        onDuplicatePeerList={onDuplicatePeerList}
        onClonePublicPeerList={onClonePublicPeerList}
      />
    </div>
  );
}
