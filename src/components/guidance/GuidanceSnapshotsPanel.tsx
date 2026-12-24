import { History } from 'lucide-react';
import type { GuidanceArchiveSnapshot } from '../../types/financial.ts';

interface GuidanceSnapshotsPanelProps {
  ticker: string;
  archivedSnapshots: GuidanceArchiveSnapshot[];
  isAdmin: boolean;
  onRestoreSnapshot?: (ticker: string, snapshotId: string) => void;
}

export function GuidanceSnapshotsPanel({
  ticker,
  archivedSnapshots,
  isAdmin,
  onRestoreSnapshot,
}: GuidanceSnapshotsPanelProps) {
  return (
    <div
      data-testid="guidance-snapshots-panel"
      className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/60 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          Archived AI Guidance Snapshots ({ticker})
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Saved automatically before each AI refetch · Restore replaces AI entries only &amp; keeps
          manual/document entries
        </span>
      </div>
      {archivedSnapshots.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
          No archived AI snapshots yet for {ticker}. Whenever an Admin refetches AI guidance, the
          prior AI snapshot is automatically archived here (up to 5 retained).
        </p>
      ) : (
        <div className="space-y-1.5">
          {archivedSnapshots.map((snap) => (
            <div
              key={snap.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  <span className="font-semibold">
                    Archived{' '}
                    {new Date(snap.archivedAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span>
                    {snap.entryCount} AI {snap.entryCount === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
                {snap.sourceSummary && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-2xl">
                    {snap.sourceSummary}
                  </div>
                )}
              </div>
              {onRestoreSnapshot && (
                <button
                  type="button"
                  onClick={() => onRestoreSnapshot(ticker, snap.id)}
                  data-testid={`restore-snapshot-${snap.id}`}
                  className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <History className="w-3 h-3" aria-hidden="true" />
                  <span>{isAdmin ? 'Restore AI Snapshot' : 'Admin Restore'}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
