import { Cloud, CloudUpload, Database, Loader2, LogIn, Users } from 'lucide-react';
import { handleRovingArrowKeyDown } from '../../utils/keyboardNav.ts';

interface LauncherGalleryBannersProps {
  activeGalleryTab: 'my' | 'public';
  savedCount: number;
  publicCount: number;
  isSignedIn: boolean;
  isSigningIn: boolean;
  currentUserName: string | null;
  localOnlyListCount: number;
  syncingLocalLists: boolean;
  onTabChange: (tab: 'my' | 'public') => void;
  onSignInWithGoogle: () => void;
  onSyncLocalListsClick?: () => void;
}

export function LauncherGalleryBanners({
  activeGalleryTab,
  savedCount,
  publicCount,
  isSignedIn,
  isSigningIn,
  currentUserName,
  localOnlyListCount,
  syncingLocalLists,
  onTabChange,
  onSignInWithGoogle,
  onSyncLocalListsClick,
}: LauncherGalleryBannersProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Peer list galleries"
          onKeyDown={(e) =>
            handleRovingArrowKeyDown(
              e,
              ['my', 'public'] as const,
              activeGalleryTab,
              onTabChange,
              '[role="tab"]',
            )
          }
          className="inline-flex max-w-full overflow-x-auto items-center p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGalleryTab === 'my'}
            onClick={() => onTabChange('my')}
            data-testid="tab-my-peer-lists"
            className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 sm:h-8 px-2.5 sm:px-3 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              activeGalleryTab === 'my'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {isSignedIn ? (
              <Cloud className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            ) : (
              <Database className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span id="saved-lists-heading">My Peer Lists</span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">
              ({savedCount})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeGalleryTab === 'public'}
            onClick={() => onTabChange('public')}
            data-testid="tab-public-gallery"
            className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 sm:h-8 px-2.5 sm:px-3 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              activeGalleryTab === 'public'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>
              Public <span className="hidden sm:inline">Community </span>Gallery
            </span>
            <span className="font-mono tabular-nums text-[11px] opacity-75">
              ({publicCount})
            </span>
          </button>
        </div>
      </div>

      {activeGalleryTab === 'my' && !isSignedIn && (
        <div
          data-testid="guest-sync-banner"
          className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70 rounded-md px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
        >
          <div className="text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Guest Mode:
            </span>{' '}
            Browse all already-fetched stocks, charts, peer matrices, and guidance reports right
            away. Sign in with Google to request new stock fetches, message Admin, or sync
            personal peer lists.
          </div>
          <button
            type="button"
            onClick={onSignInWithGoogle}
            disabled={isSigningIn}
            data-testid="launcher-google-signin-btn"
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-0 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md shrink-0 cursor-pointer disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {isSigningIn ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Sign in with Google</span>
          </button>
        </div>
      )}

      {activeGalleryTab === 'my' && isSignedIn && localOnlyListCount > 0 && onSyncLocalListsClick && (
        <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/70 rounded-md px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="text-emerald-900 dark:text-emerald-200">
            Signed in as <span className="font-semibold">{currentUserName || 'Google user'}</span>.{' '}
            Found <span className="font-mono font-semibold">{localOnlyListCount}</span> local peer{' '}
            {localOnlyListCount === 1 ? 'list' : 'lists'} from before sign-in.
          </div>
          <button
            type="button"
            onClick={onSyncLocalListsClick}
            disabled={syncingLocalLists}
            data-testid="sync-local-lists-cloud-btn"
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-0 sm:h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md shrink-0 cursor-pointer disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {syncingLocalLists ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Sync {localOnlyListCount} to Cloud</span>
          </button>
        </div>
      )}
    </>
  );
}
