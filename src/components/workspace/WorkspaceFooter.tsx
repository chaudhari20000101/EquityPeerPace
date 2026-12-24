import { Keyboard } from 'lucide-react';
import type { AdminAuthStatus } from '../../types/financial.ts';

interface WorkspaceFooterProps {
  driver: AdminAuthStatus['driver'];
  onOpenRoadmap: () => void;
  onOpenShortcuts: () => void;
}

export function WorkspaceFooter({
  driver,
  onOpenRoadmap,
  onOpenShortcuts,
}: WorkspaceFooterProps) {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-12 transition-colors">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>
          EquityPeerPace · Shared {driver === 'turso' ? 'Turso Cloud' : 'SQLite'} DB + Firebase
          Auth &amp; Firestore · Admin-only upstream refetches
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid="footer-shortcuts-btn"
            onClick={onOpenShortcuts}
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 rounded text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Shortcuts (?)</span>
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenRoadmap}
            className="inline-flex items-center min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 rounded text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            Feedback &amp; Roadmap
          </button>
          <span aria-hidden="true">·</span>
          <span>
            Data sources: Yahoo Finance (Moneycontrol / Groww backup) · Screener.in (1st-level
            financials)
          </span>
        </div>
      </div>
    </footer>
  );
}

export function StudyLoadingSkeleton() {
  return (
    <div
      className="w-full px-2 sm:px-3 lg:px-4 space-y-6"
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading live peer financial data"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 space-y-3">
        <div className="h-5 w-64 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="h-[360px] w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse" />
      </div>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 space-y-3">
        <div className="h-5 w-52 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="h-[340px] w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse" />
      </div>
      <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="h-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 animate-pulse" />
        <div className="h-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 animate-pulse" />
      </div>
    </div>
  );
}
