import { Copy, DownloadCloud, Loader2, Play, RefreshCw, Square } from 'lucide-react';
import type { PeerFetchProgressState, SavedPeerList } from '../../types/financial.ts';
import type { PeerDirectoryItemActionsProps } from './peerDirectoryHelpers.ts';

interface PeerDirectoryCardActionsProps {
  mode: 'my' | 'public';
  list: SavedPeerList;
  missingCount: number;
  cachedCount: number;
  isOwnList: boolean;
  isCloning: boolean;
  isThisListFetching: boolean;
  isAnyFetchActive: boolean;
  fetchProgress?: PeerFetchProgressState;
  onOpenStudyList: PeerDirectoryItemActionsProps['onOpenStudyList'];
  onTriggerFetchList: (list: SavedPeerList) => void;
  onRefetchPeerList?: PeerDirectoryItemActionsProps['onRefetchPeerList'];
  onStopFetching?: () => void;
  onCopyAndCustomizeList?: (list: SavedPeerList) => void;
  onClonePublicPeerList?: (list: SavedPeerList) => Promise<void>;
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900';

export function PeerDirectoryCardActions({
  mode,
  list,
  missingCount,
  cachedCount,
  isOwnList,
  isCloning,
  isThisListFetching,
  isAnyFetchActive,
  fetchProgress,
  onOpenStudyList,
  onTriggerFetchList,
  onRefetchPeerList,
  onStopFetching,
  onCopyAndCustomizeList,
  onClonePublicPeerList,
}: PeerDirectoryCardActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {isThisListFetching && fetchProgress ? (
        <button
          type="button"
          onClick={() => onStopFetching?.()}
          data-testid={`stop-fetching-list-${list.id}`}
          aria-label={`Stop fetching ${list.name}`}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-800 rounded-md transition-colors cursor-pointer whitespace-nowrap ${focusRing}`}
        >
          <Square className="w-3 h-3 fill-current" aria-hidden="true" />
          <span>Stop Fetching</span>
        </button>
      ) : missingCount === 0 ? (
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
            className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md transition-colors cursor-pointer whitespace-nowrap ${focusRing}`}
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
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
              className={`inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${focusRing}`}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Refetch</span>
            </button>
          )}
        </>
      ) : cachedCount > 0 ? (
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
            className={`flex-1 inline-flex items-center justify-center gap-1 h-9 sm:h-8 px-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 rounded-md transition-colors cursor-pointer whitespace-nowrap ${focusRing}`}
          >
            <Play className="w-3 h-3" aria-hidden="true" />
            <span>Open ({cachedCount})</span>
          </button>
          {mode === 'my' && (
            <button
              type="button"
              disabled={isAnyFetchActive}
              onClick={() => onTriggerFetchList(list)}
              data-testid={`open-saved-list-fetch-${list.id}`}
              className={`flex-1 inline-flex items-center justify-center gap-1 h-9 sm:h-8 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${focusRing}`}
            >
              <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fetch {missingCount}</span>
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
              className={`inline-flex items-center justify-center h-9 w-9 sm:h-8 sm:w-8 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0 ${focusRing}`}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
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
          className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${focusRing}`}
        >
          <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Fetch</span>
        </button>
      )}

      {mode === 'public' && !isOwnList && (
        <>
          {onCopyAndCustomizeList && (
            <button
              type="button"
              onClick={() => onCopyAndCustomizeList(list)}
              data-testid={`copy-custom-list-${list.id}`}
              className={`inline-flex items-center justify-center gap-1 h-9 sm:h-8 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap ${focusRing}`}
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy &amp; Edit</span>
            </button>
          )}
          {onClonePublicPeerList && (
            <button
              type="button"
              onClick={() => void onClonePublicPeerList(list)}
              disabled={isCloning}
              data-testid={`clone-public-list-${list.id}`}
              className={`inline-flex items-center justify-center gap-1 h-9 sm:h-8 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${focusRing}`}
            >
              {isCloning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isCloning ? 'Cloning…' : 'Clone'}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
