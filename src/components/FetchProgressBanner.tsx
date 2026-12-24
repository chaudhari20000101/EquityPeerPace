import { Loader2, Square, Clock } from 'lucide-react';
import type { PeerFetchProgressState, PeerQueueItemStatus } from '../types/financial.ts';

interface FetchProgressBannerProps {
  progress: PeerFetchProgressState;
  onStop: () => void;
}

function getStatusLabel(status: PeerQueueItemStatus): { text: string; className: string } {
  switch (status) {
    case 'done':
      return { text: 'Loaded', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'cached':
      return { text: 'Cached', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'fetching':
      return { text: 'Fetching…', className: 'text-blue-700 dark:text-blue-400 font-semibold' };
    case 'failed':
      return { text: 'Failed', className: 'text-red-700 dark:text-red-400 font-semibold' };
    case 'cancelled':
      return { text: 'Stopped', className: 'text-slate-400 dark:text-slate-500' };
    default:
      return { text: 'Queued', className: 'text-slate-500 dark:text-slate-400' };
  }
}

export function FetchProgressBanner({ progress, onStop }: FetchProgressBannerProps) {
  if (!progress.active || progress.total === 0) return null;

  const pct = Math.max(0, Math.min(100, Math.round((progress.completed / progress.total) * 100)));
  const scaleX = Math.max(0.03, Math.min(1, progress.completed / progress.total));
  const pacingSeconds = (progress.pacingRemainingMs / 1000).toFixed(1);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="fetch-progress-banner"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-4 py-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {progress.phase === 'pacing' ? (
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
          ) : (
            <Loader2 className="w-4 h-4 text-blue-700 dark:text-blue-400 animate-spin shrink-0" aria-hidden="true" />
          )}
          <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 truncate">
            {progress.listName && (
              <span className="font-semibold text-blue-700 dark:text-blue-400 mr-1.5">
                {progress.listName}:
              </span>
            )}
            <span className="font-semibold text-slate-900 dark:text-slate-100">{progress.statusMessage}</span>
            {progress.phase === 'pacing' && progress.pacingRemainingMs > 0 && (
              <span className="ml-1.5 font-mono tabular-nums text-amber-700 dark:text-amber-400">
                ({pacingSeconds}s)
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            data-testid="fetch-progress-counter"
            className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap"
          >
            {progress.completed} / {progress.total} stocks ({pct}%)
          </span>
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-red-700 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        </div>
      </div>

      {/* Smooth compositor-friendly progress bar */}
      <div
        className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden"
        role="progressbar"
        aria-valuenow={progress.completed}
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-label="Stock fetch progress"
      >
        <div
          className="h-full w-full bg-blue-700 dark:bg-blue-500 origin-left transition-transform duration-200 ease-out"
          style={{ transform: `scaleX(${scaleX})` }}
        />
      </div>

      {/* Quiet unboxed per-ticker queue status trail (scrolls cleanly on large baskets) */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 max-h-20 overflow-y-auto">
        {progress.tickers.map((ticker, idx) => {
          const st = progress.itemStatus[ticker] ?? 'pending';
          const info = getStatusLabel(st);
          return (
            <span key={ticker} className="inline-flex items-center gap-1 whitespace-nowrap">
              {idx > 0 && (
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 mr-1">
                  ·
                </span>
              )}
              <span className="font-mono font-medium text-slate-800 dark:text-slate-200">{ticker}</span>
              <span className={info.className}>({info.text})</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
