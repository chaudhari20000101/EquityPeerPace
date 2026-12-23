import { CheckCircle2, Clock, Loader2, Lock, Pin } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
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
import { PeerDirectoryRowActions } from './PeerDirectoryRowActions.tsx';

interface PeerDirectoryTableRowProps {
  mode: PeerDirectoryItemActionsProps['mode'];
  entry: PeerDirectoryItemActionsProps['items'][number];
  isAdminAuthenticated: boolean;
  currentUserId: string | null;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  cloningListId: string | null;
  fetchProgress: PeerDirectoryItemActionsProps['fetchProgress'];
  isAnyFetchActive: boolean;
  confirmDeleteId: string | null;
  onSetConfirmDeleteId: PeerDirectoryItemActionsProps['onSetConfirmDeleteId'];
  onOpenStudyList: PeerDirectoryItemActionsProps['onOpenStudyList'];
  onTriggerFetchList: PeerDirectoryItemActionsProps['onTriggerFetchList'];
  onOpenListPrimary: PeerDirectoryItemActionsProps['onOpenListPrimary'];
  onRefetchPeerList: PeerDirectoryItemActionsProps['onRefetchPeerList'];
  onStopFetching: PeerDirectoryItemActionsProps['onStopFetching'];
  onUpdatePeerList: PeerDirectoryItemActionsProps['onUpdatePeerList'];
  onEditPeerList: PeerDirectoryItemActionsProps['onEditPeerList'];
  onCopyAndCustomizeList: PeerDirectoryItemActionsProps['onCopyAndCustomizeList'];
  onDeletePeerList: PeerDirectoryItemActionsProps['onDeletePeerList'];
  onDuplicatePeerList: PeerDirectoryItemActionsProps['onDuplicatePeerList'];
  onTogglePinPeerList?: PeerDirectoryItemActionsProps['onTogglePinPeerList'];
  onClonePublicPeerList?: PeerDirectoryItemActionsProps['onClonePublicPeerList'];
}

export function PeerDirectoryTableRow({
  mode,
  entry,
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
  onOpenListPrimary,
  onRefetchPeerList,
  onStopFetching,
  onUpdatePeerList,
  onEditPeerList,
  onCopyAndCustomizeList,
  onDeletePeerList,
  onDuplicatePeerList,
  onTogglePinPeerList,
  onClonePublicPeerList,
}: PeerDirectoryTableRowProps) {
  const { list, stats } = entry;
  const isDeleting = confirmDeleteId === list.id;
  const isOwnList = Boolean(currentUserId && list.ownerId === currentUserId);
  const isCloning = cloningListId === list.id;
  const { isThisListFetching, fetchPct, fetchScaleX } = computeListFetchProgress(
    list.id,
    fetchProgress,
  );
  const visibleTickers = list.tickers.slice(0, 5);
  const hiddenTickerCount = Math.max(0, list.tickers.length - visibleTickers.length);
  const isAdminList = isAdminManagedPeerList(list);
  const canModify =
    mode === 'my' &&
    canModifyPeerList(list, { isAdminAuthenticated, currentUserId });

  return (
    <tr
      data-testid={mode === 'my' ? `saved-list-row-${list.id}` : `public-list-row-${list.id}`}
      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
    >
      <td className="px-3.5 py-2.5 align-middle max-w-[300px]">
        <div className="flex items-start gap-2 min-w-0">
          {canModify && onTogglePinPeerList ? (
            <button
              type="button"
              onClick={() => onTogglePinPeerList(list.id)}
              aria-label={list.pinned ? `Unpin ${list.name}` : `Pin ${list.name}`}
              title={list.pinned ? 'Unpin list' : 'Pin list to top'}
              className={`mt-0.5 p-1 sm:p-0.5 rounded cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                list.pinned
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
            >
              {list.pinned ? (
                <Pin className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Pin className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          ) : mode === 'my' && isAdminList ? (
            <span
              title="Admin curated list (read-only) — use Copy & Edit to save a custom peer list"
              className="mt-0.5 p-0.5 text-slate-400 dark:text-slate-500 shrink-0"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          ) : null}

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpenListPrimary(entry)}
              className="text-left font-display text-[13px] font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 truncate block max-w-full cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {list.name}
            </button>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap leading-tight mt-0.5">
              {mode === 'my' && isAdminList && !isAdminAuthenticated && (
                <>
                  <span
                    data-testid={`admin-readonly-tag-${list.id}`}
                    className="font-medium text-slate-600 dark:text-slate-300"
                  >
                    Admin · Read-only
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
              {mode === 'my' && list.visibility === 'private' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Private</span>
                </>
              )}
              {mode === 'public' && isOwnList && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-700 dark:text-blue-400 font-medium">Yours</span>
                </>
              )}
              {(list.cloneCount ?? 0) > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {list.cloneCount} {list.cloneCount === 1 ? 'clone' : 'clones'}
                  </span>
                </>
              )}
            </div>
            {list.notes && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {list.notes}
              </p>
            )}
          </div>
        </div>
      </td>

      <td className="px-3 py-2.5 align-middle max-w-[320px]">
        <div
          className="font-mono text-[11px] leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
          title={list.tickers.join(', ')}
        >
          {visibleTickers.map((ticker: string, idx: number) => {
            const cached = cachedPeersByTicker[ticker];
            return (
              <span key={ticker} className="inline-flex items-center gap-1">
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="text-slate-300 dark:text-slate-700 select-none"
                  >
                    ·
                  </span>
                )}
                <span
                  title={
                    cached
                      ? `${cached.companyName} · Cached ${formatFetchDateShort(cached.fetchedAt)}`
                      : `${ticker} · Not cached yet`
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
          {hiddenTickerCount > 0 && (
            <span className="text-slate-500 dark:text-slate-400 font-sans text-[11px]">
              +{hiddenTickerCount} more
            </span>
          )}
        </div>
      </td>

      <td className="px-3 py-2.5 align-middle text-right whitespace-nowrap">
        {isThisListFetching && fetchProgress ? (
          <div
            data-testid={`row-fetch-progress-${list.id}`}
            className="inline-flex flex-col items-end gap-1 min-w-[104px]"
          >
            <div className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-semibold text-blue-700 dark:text-blue-400">
              <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
              <span>
                {fetchProgress.completed}/{fetchProgress.total} ({fetchPct}%)
              </span>
            </div>
            <div
              className="w-24 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-sm overflow-hidden"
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
            {fetchProgress.currentTicker && (
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[116px]">
                {fetchProgress.phase === 'pacing'
                  ? `Next ${fetchProgress.currentTicker}…`
                  : `${fetchProgress.currentTicker}…`}
              </span>
            )}
          </div>
        ) : (
          <span
            className={`inline-flex items-center justify-end gap-1 font-mono tabular-nums text-[11px] font-medium ${
              stats.status === 'ready'
                ? 'text-emerald-700 dark:text-emerald-400'
                : stats.status === 'partial'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {stats.status === 'ready' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
            )}
            <span>
              {stats.cachedCount}/{stats.totalCount}
              {stats.status === 'ready' ? ' Ready' : ''}
            </span>
          </span>
        )}
      </td>

      <td
        data-testid={`row-updated-${list.id}`}
        title={formatUpdatedTooltip(entry)}
        className="px-3 py-2.5 align-middle text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap hidden xl:table-cell"
      >
        {formatLocalSaveTimestamp(entry.effectiveUpdatedAt)}
      </td>

      <td className="px-3.5 py-2.5 align-middle text-right whitespace-nowrap">
        <PeerDirectoryRowActions
          mode={mode}
          entry={entry}
          isDeleting={isDeleting}
          canModify={canModify}
          isOwnList={isOwnList}
          isCloning={isCloning}
          isThisListFetching={isThisListFetching}
          fetchProgress={fetchProgress}
          isAnyFetchActive={isAnyFetchActive}
          onSetConfirmDeleteId={onSetConfirmDeleteId}
          onOpenStudyList={onOpenStudyList}
          onTriggerFetchList={onTriggerFetchList}
          onRefetchPeerList={onRefetchPeerList}
          onStopFetching={onStopFetching}
          onUpdatePeerList={onUpdatePeerList}
          onEditPeerList={onEditPeerList}
          onCopyAndCustomizeList={onCopyAndCustomizeList}
          onDeletePeerList={onDeletePeerList}
          onDuplicatePeerList={onDuplicatePeerList}
          onClonePublicPeerList={onClonePublicPeerList}
        />
      </td>
    </tr>
  );
}
