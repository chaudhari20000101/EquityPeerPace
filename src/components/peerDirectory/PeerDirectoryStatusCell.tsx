import { CheckCircle2, Clock, Loader2 } from 'lucide-react';
import type { PeerFetchProgressState } from '../../types/financial.ts';
import type { PeerDirectoryItemActionsProps } from './peerDirectoryHelpers.ts';

interface PeerDirectoryStatusCellProps {
  listId: string;
  listName: string;
  stats: PeerDirectoryItemActionsProps['items'][number]['stats'];
  isThisListFetching: boolean;
  fetchProgress?: PeerFetchProgressState;
  fetchPct: number;
  fetchScaleX: number;
}

export function PeerDirectoryStatusCell({
  listId,
  listName,
  stats,
  isThisListFetching,
  fetchProgress,
  fetchPct,
  fetchScaleX,
}: PeerDirectoryStatusCellProps) {
  return (
    <td className="px-3 py-2.5 align-middle text-right whitespace-nowrap">
      {isThisListFetching && fetchProgress ? (
        <div
          data-testid={`row-fetch-progress-${listId}`}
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
            aria-label={`Fetching ${listName}`}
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
  );
}
