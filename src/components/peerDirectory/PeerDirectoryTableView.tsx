import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Copy,
  DownloadCloud,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Pencil,
  Pin,
  Play,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import { formatFetchDateShort, formatLocalSaveTimestamp } from '../../utils/localWorkspaceDb.ts';
import {
  getTableColumnSortDirection,
  type PeerListSortKey,
  type PeerListTableSortColumn,
} from '../../utils/peerListCatalog.ts';
import {
  canModifyPeerList,
  isAdminManagedPeerList,
} from '../../utils/peerListPermissions.ts';
import {
  computeListFetchProgress,
  formatUpdatedTooltip,
  type PeerDirectoryItemActionsProps,
} from './peerDirectoryHelpers.ts';

interface PeerDirectoryTableViewProps extends PeerDirectoryItemActionsProps {
  sortBy: PeerListSortKey;
  onTableColumnSort: (column: PeerListTableSortColumn) => void;
}

export function PeerDirectoryTableView({
  mode,
  items,
  isAdminAuthenticated,
  currentUserId,
  cachedPeersByTicker,
  cloningListId,
  fetchProgress,
  isAnyFetchActive,
  confirmDeleteId,
  sortBy,
  onTableColumnSort,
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
}: PeerDirectoryTableViewProps) {
  const renderSortIcon = (column: PeerListTableSortColumn) => {
    const dir = getTableColumnSortDirection(sortBy, column);
    if (dir === 'asc') {
      return (
        <ArrowUp
          className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0"
          aria-hidden="true"
        />
      );
    }
    if (dir === 'desc') {
      return (
        <ArrowDown
          className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0"
          aria-hidden="true"
        />
      );
    }
    return <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" aria-hidden="true" />;
  };

  const getAriaSort = (column: PeerListTableSortColumn): 'ascending' | 'descending' | 'none' => {
    const dir = getTableColumnSortDirection(sortBy, column);
    if (dir === 'asc') return 'ascending';
    if (dir === 'desc') return 'descending';
    return 'none';
  };

  return (
    <div
      className="overflow-x-auto max-h-[560px] overflow-y-auto"
      data-testid="peer-directory-table-wrap"
    >
      <table className="w-full text-xs border-collapse" data-testid="peer-directory-table">
        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <tr>
            <th className="px-3.5 py-2 text-left" aria-sort={getAriaSort('name')}>
              <button
                type="button"
                onClick={() => onTableColumnSort('name')}
                data-testid="sort-col-name"
                className={`inline-flex items-center gap-1 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors ${
                  getTableColumnSortDirection(sortBy, 'name')
                    ? 'text-blue-700 dark:text-blue-400'
                    : ''
                }`}
              >
                <span>Peer Group</span>
                {renderSortIcon('name')}
              </button>
            </th>
            <th className="px-3 py-2 text-left" aria-sort={getAriaSort('tickers')}>
              <button
                type="button"
                onClick={() => onTableColumnSort('tickers')}
                data-testid="sort-col-tickers"
                className={`inline-flex items-center gap-1 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors ${
                  getTableColumnSortDirection(sortBy, 'tickers')
                    ? 'text-blue-700 dark:text-blue-400'
                    : ''
                }`}
              >
                <span>Tickers</span>
                {renderSortIcon('tickers')}
              </button>
            </th>
            <th
              className="px-3 py-2 text-right whitespace-nowrap"
              aria-sort={getAriaSort('cache')}
            >
              <button
                type="button"
                onClick={() => onTableColumnSort('cache')}
                data-testid="sort-col-cache"
                className={`inline-flex items-center justify-end gap-1 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors ${
                  getTableColumnSortDirection(sortBy, 'cache')
                    ? 'text-blue-700 dark:text-blue-400'
                    : ''
                }`}
              >
                <span>Cache</span>
                {renderSortIcon('cache')}
              </button>
            </th>
            <th
              className="px-3 py-2 text-right whitespace-nowrap hidden xl:table-cell"
              aria-sort={getAriaSort('updated')}
            >
              <button
                type="button"
                onClick={() => onTableColumnSort('updated')}
                data-testid="sort-col-updated"
                className={`inline-flex items-center justify-end gap-1 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors ${
                  getTableColumnSortDirection(sortBy, 'updated')
                    ? 'text-blue-700 dark:text-blue-400'
                    : ''
                }`}
              >
                <span>Updated</span>
                {renderSortIcon('updated')}
              </button>
            </th>
            <th className="px-3.5 py-2 text-right whitespace-nowrap">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.map((entry) => {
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
                key={list.id}
                data-testid={
                  mode === 'my' ? `saved-list-row-${list.id}` : `public-list-row-${list.id}`
                }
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
                        className={`mt-0.5 p-0.5 rounded cursor-pointer shrink-0 transition-colors ${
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
                        className="text-left font-display text-[13px] font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 truncate block max-w-full cursor-pointer"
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
                            <span className="text-blue-700 dark:text-blue-400 font-medium">
                              Yours
                            </span>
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
                    {visibleTickers.map((ticker, idx) => {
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
                  {isDeleting && canModify && mode === 'my' && onDeletePeerList ? (
                    <div className="inline-flex items-center gap-1.5">
                      <span className="text-[11px] text-red-700 dark:text-red-300 font-medium">
                        Delete?
                      </span>
                      <button
                        type="button"
                        onClick={() => onSetConfirmDeleteId(null)}
                        className="h-7 px-2 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeletePeerList(list.id);
                          onSetConfirmDeleteId(null);
                        }}
                        className="h-7 px-2 text-[11px] font-semibold bg-red-700 text-white rounded cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center justify-end gap-1">
                      {isThisListFetching && fetchProgress ? (
                        <button
                          type="button"
                          onClick={() => onStopFetching?.()}
                          data-testid={`stop-fetching-list-${list.id}`}
                          aria-label={`Stop fetching ${list.name}`}
                          className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-800 rounded transition-colors cursor-pointer"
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
                            className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded transition-colors cursor-pointer"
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
                              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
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
                            className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 rounded transition-colors cursor-pointer"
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
                              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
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
                              className="inline-flex items-center justify-center h-7 w-7 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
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
                              : `Fetch ${list.tickers.length} ${
                                  list.tickers.length === 1 ? 'stock' : 'stocks'
                                }`
                          }
                          className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded transition-colors cursor-pointer disabled:cursor-not-allowed"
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
                                    visibility:
                                      list.visibility === 'private' ? 'public' : 'private',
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
                                className="p-1.5 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer"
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
                                className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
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
                                className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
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
                                className="p-1.5 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer"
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
                            className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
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
                                className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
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
                                className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded cursor-pointer disabled:opacity-60"
                              >
                                {isCloning ? (
                                  <Loader2
                                    className="w-3 h-3 animate-spin"
                                    aria-hidden="true"
                                  />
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
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
