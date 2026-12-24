import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import {
  getTableColumnSortDirection,
  type PeerListSortKey,
  type PeerListTableSortColumn,
} from '../../utils/peerListCatalog.ts';
import type { PeerDirectoryItemActionsProps } from './peerDirectoryHelpers.ts';
import { PeerDirectoryTableRow } from './PeerDirectoryTableRow.tsx';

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
        <caption className="sr-only">
          Saved peer study groups with tickers, cache readiness, updated timestamps, and actions
        </caption>
        <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <tr>
            <th scope="col" className="px-3.5 py-2 text-left" aria-sort={getAriaSort('name')}>
              <button
                type="button"
                onClick={() => onTableColumnSort('name')}
                data-testid="sort-col-name"
                className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  getTableColumnSortDirection(sortBy, 'name')
                    ? 'text-blue-700 dark:text-blue-400'
                    : ''
                }`}
              >
                <span>Peer Group</span>
                {renderSortIcon('name')}
              </button>
            </th>
            <th scope="col" className="px-3 py-2 text-left" aria-sort={getAriaSort('tickers')}>
              <button
                type="button"
                onClick={() => onTableColumnSort('tickers')}
                data-testid="sort-col-tickers"
                className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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
              scope="col"
              className="px-3 py-2 text-right whitespace-nowrap"
              aria-sort={getAriaSort('cache')}
            >
              <button
                type="button"
                onClick={() => onTableColumnSort('cache')}
                data-testid="sort-col-cache"
                className={`inline-flex items-center justify-end gap-1 min-h-[36px] sm:min-h-0 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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
              scope="col"
              className="px-3 py-2 text-right whitespace-nowrap hidden xl:table-cell"
              aria-sort={getAriaSort('updated')}
            >
              <button
                type="button"
                onClick={() => onTableColumnSort('updated')}
                data-testid="sort-col-updated"
                className={`inline-flex items-center justify-end gap-1 min-h-[36px] sm:min-h-0 py-0.5 rounded hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  getTableColumnSortDirection(sortBy, 'updated')
                    ? 'text-blue-700 dark:text-blue-400'
                    : ''
                }`}
              >
                <span>Updated</span>
                {renderSortIcon('updated')}
              </button>
            </th>
            <th scope="col" className="px-3.5 py-2 text-right whitespace-nowrap">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.map((entry) => (
            <PeerDirectoryTableRow
              key={entry.list.id}
              mode={mode}
              entry={entry}
              isAdminAuthenticated={isAdminAuthenticated}
              currentUserId={currentUserId}
              cachedPeersByTicker={cachedPeersByTicker}
              cloningListId={cloningListId}
              fetchProgress={fetchProgress}
              isAnyFetchActive={isAnyFetchActive}
              confirmDeleteId={confirmDeleteId}
              onSetConfirmDeleteId={onSetConfirmDeleteId}
              onOpenStudyList={onOpenStudyList}
              onTriggerFetchList={onTriggerFetchList}
              onOpenListPrimary={onOpenListPrimary}
              onRefetchPeerList={onRefetchPeerList}
              onStopFetching={onStopFetching}
              onUpdatePeerList={onUpdatePeerList}
              onEditPeerList={onEditPeerList}
              onCopyAndCustomizeList={onCopyAndCustomizeList}
              onDeletePeerList={onDeletePeerList}
              onDuplicatePeerList={onDuplicatePeerList}
              onTogglePinPeerList={onTogglePinPeerList}
              onClonePublicPeerList={onClonePublicPeerList}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
