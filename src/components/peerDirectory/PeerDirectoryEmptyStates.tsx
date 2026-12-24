import { Compass, Loader2, LogIn, Plus } from 'lucide-react';

interface PeerDirectoryEmptyStateProps {
  mode: 'my' | 'public';
  isSignedIn: boolean;
  onOpenScreenerMarket: () => void;
  onCreatePeerListClick?: () => void;
  onSignInWithGoogle: () => void;
}

export function PeerDirectoryLoadingState() {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-6 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
      <Loader2 className="w-4 h-4 animate-spin text-blue-700 dark:text-blue-400" />
      <span>Loading Public Community Gallery from Firestore…</span>
    </div>
  );
}

export function PeerDirectoryEmptyState({
  mode,
  isSignedIn,
  onOpenScreenerMarket,
  onCreatePeerListClick,
  onSignInWithGoogle,
}: PeerDirectoryEmptyStateProps) {
  if (mode === 'my') {
    return (
      <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p
            id="saved-lists-heading"
            className="text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            No custom peer lists saved yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Browse ~188 Screener.in industries, create a manual list, clone from the Public Gallery,
            or save a starter template below.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenScreenerMarket}
            className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Browse Screener Market</span>
          </button>
          {onCreatePeerListClick && (
            <button
              type="button"
              onClick={onCreatePeerListClick}
              className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create Manually</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="public-gallery-empty"
      className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="space-y-1">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          No public community peer lists published yet
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Sign in with Google and save any peer list as Public (default) to share it with the
          community.
        </p>
      </div>
      {!isSignedIn && (
        <button
          type="button"
          onClick={onSignInWithGoogle}
          className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign in to Publish</span>
        </button>
      )}
    </div>
  );
}
