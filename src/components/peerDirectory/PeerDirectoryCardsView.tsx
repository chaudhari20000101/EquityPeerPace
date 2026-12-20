import {
  CheckCircle2,
  Clock,
  Copy,
  DownloadCloud,
  Loader2,
  Lock,
  Pencil,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import { formatFetchDateShort, formatLocalSaveTimestamp } from '../../utils/localWorkspaceDb.ts';
import {
  canModifyPeerList,
  isAdminManagedPeerList,
} from '../../utils/peerListPermissions.ts';
import {
  computeListFetchProgress,
  formatUpdatedTooltip,
  type PeerDirectoryItemActionsProps,
} from './peerDirectoryHelpers.ts';

export function PeerDirectoryCardsView({
  mode,
  items,
  isAdminAuthenticated,
  currentUserId,
  cachedPeersByTicker,
  cloningListId,
  fetchProgress,
  isAnyFetchActive,
  confirmDeleteId,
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
  onTogglePinPeerList,
  onClonePublicPeerList,
}: Omit<PeerDirectoryItemActionsProps, 'onOpenListPrimary'>) {
  return (
    <div
      className={`p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 ${
        items.length > 6 ? 'max-h-[580px] overflow-y-auto' : ''
      }`}
      data-testid={mode === 'my' ? 'saved-peer-lists-grid' : 'public-gallery-grid'}
    >
      {items.map((entry) => {
        const { list, stats } = entry;
        const isDeleting = confirmDeleteId === list.id;
        const isOwnList = Boolean(currentUserId && list.ownerId === currentUserId);
        const isCloning = cloningListId === list.id;
        const { isThisListFetching, fetchPct, fetchScaleX } = computeListFetchProgress(
          list.id,
          fetchProgress,
        );
        const isAdminList = isAdminManagedPeerList(list);
        const canModify =
          mode === 'my' &&
          canModifyPeerList(list, { isAdminAuthenticated, currentUserId });

        return (
          <article
            key={list.id}
            data-testid={
              mode === 'my' ? `saved-list-card-${list.id}` : `public-list-card-${list.id}`
            }
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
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
                        <span className="text-blue-700 dark:text-blue-400 font-semibold">
                          Pinned
                        </span>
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
                              visibility:
                                list.visibility === 'private' ? 'public' : 'private',
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          data-testid={`toggle-visibility-${list.id}`}
                          className="hover:underline font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          {list.visibility === 'private' ? 'Private' : 'Public'}
                        </button>
                      </>
                    )}
                    {mode === 'public' && isOwnList && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-blue-700 dark:text-blue-400 font-semibold">
                          Yours
                        </span>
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
                            className="p-1 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer"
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
                            className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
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
                            className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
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
                            className="p-1 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer"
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
                        className="inline-flex items-center gap-1 h-6 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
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
                      className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeletePeerList(list.id);
                        onSetConfirmDeleteId(null);
                      }}
                      className="px-2 py-0.5 text-[11px] font-semibold bg-red-700 text-white rounded cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}

              {list.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {list.notes}
                </p>
              )}

              <div
                className="flex flex-wrap items-center gap-y-0.5 text-[11px] font-mono leading-relaxed text-slate-700 dark:text-slate-300"
                title={list.tickers.join(', ')}
              >
                {list.tickers.slice(0, 10).map((ticker, idx) => {
                  const cached = cachedPeersByTicker[ticker];
                  return (
                    <span key={ticker} className="inline-flex items-center">
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className="text-slate-300 dark:text-slate-600 mx-1"
                        >
                          ·
                        </span>
                      )}
                      <span
                        title={
                          cached
                            ? `${cached.companyName} · Cached ${formatFetchDateShort(cached.fetchedAt)}`
                            : `${ticker} · Not fetched yet`
                        }
                        className={
                          cached
                            ? 'font-semibold text-slate-900 dark:text-slate-100'
                            : 'text-slate-400 dark:text-slate-500'
                        }
                      >
                        {ticker}
                      </span>
                    </span>
                  );
                })}
                {list.tickers.length > 10 && (
                  <span className="ml-1.5 text-[10px] font-sans font-medium text-slate-500 dark:text-slate-400">
                    +{list.tickers.length - 10} more
                  </span>
                )}
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              {isThisListFetching && fetchProgress ? (
                <div data-testid={`card-fetch-progress-${list.id}`} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-blue-700 dark:text-blue-400">
                    <span className="inline-flex items-center gap-1 font-semibold truncate">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {fetchProgress.phase === 'pacing'
                          ? `Next ${fetchProgress.currentTicker ?? ''}…`
                          : `Fetching ${fetchProgress.currentTicker ?? ''}…`}
                      </span>
                    </span>
                    <span className="font-semibold shrink-0 ml-2">
                      {fetchProgress.completed}/{fetchProgress.total} ({fetchPct}%)
                    </span>
                  </div>
                  <div
                    className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-sm overflow-hidden"
                    role="progressbar"
                    aria-valuenow={fetchProgress.completed}
                    aria-valuemin={0}
                    aria-valuemax={fetchProgress.total}
                    aria-label={`Fetching ${list.name}`}
                  >
                    <div
                      className="h-full w-full bg-blue-600 dark:bg-blue-400 origin-left transition-transform duration-200"
                      style={{ transform: `scaleX(${fetchScaleX})` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    {stats.missingCount === 0 ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    )}
                    <span className="font-mono tabular-nums">
                      {stats.cachedCount}/{stats.totalCount} cached
                      {stats.missingCount > 0 ? ` · ${stats.missingCount} missing` : ' · Ready'}
                    </span>
                  </span>
                  <span
                    data-testid={`card-updated-${list.id}`}
                    title={formatUpdatedTooltip(entry)}
                    className="font-mono tabular-nums"
                  >
                    {formatLocalSaveTimestamp(entry.effectiveUpdatedAt)}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {isThisListFetching && fetchProgress ? (
                  <button
                    type="button"
                    onClick={() => onStopFetching?.()}
                    data-testid={`stop-fetching-list-${list.id}`}
                    aria-label={`Stop fetching ${list.name}`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>Stop Fetching</span>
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
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md transition-colors cursor-pointer whitespace-nowrap"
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
                        className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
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
                      className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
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
                        className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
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
                        className="inline-flex items-center justify-center h-8 w-8 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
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
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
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
                        className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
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
                        className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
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
            </div>
          </article>
        );
      })}
    </div>
  );
}
