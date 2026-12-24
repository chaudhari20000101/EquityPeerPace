import { CheckCircle2, Clock, Loader2 } from 'lucide-react';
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
import { PeerDirectoryCardActions } from './PeerDirectoryCardActions.tsx';
import { PeerDirectoryCardHeader } from './PeerDirectoryCardHeader.tsx';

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
              <PeerDirectoryCardHeader
                mode={mode}
                entry={entry}
                isAdminAuthenticated={isAdminAuthenticated}
                isAdminList={isAdminList}
                canModify={canModify}
                isOwnList={isOwnList}
                isDeleting={isDeleting}
                onSetConfirmDeleteId={onSetConfirmDeleteId}
                onUpdatePeerList={onUpdatePeerList}
                onEditPeerList={onEditPeerList}
                onCopyAndCustomizeList={onCopyAndCustomizeList}
                onDeletePeerList={onDeletePeerList}
                onDuplicatePeerList={onDuplicatePeerList}
                onTogglePinPeerList={onTogglePinPeerList}
              />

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

              <PeerDirectoryCardActions
                mode={mode}
                list={list}
                missingCount={stats.missingCount}
                cachedCount={stats.cachedCount}
                isOwnList={isOwnList}
                isCloning={isCloning}
                isThisListFetching={isThisListFetching}
                isAnyFetchActive={isAnyFetchActive}
                fetchProgress={fetchProgress}
                onOpenStudyList={onOpenStudyList}
                onTriggerFetchList={onTriggerFetchList}
                onRefetchPeerList={onRefetchPeerList}
                onStopFetching={onStopFetching}
                onCopyAndCustomizeList={onCopyAndCustomizeList}
                onClonePublicPeerList={onClonePublicPeerList}
              />
            </div>
          </article>
        );
      })}
    </div>
  );
}
