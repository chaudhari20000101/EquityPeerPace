import {
  Sparkles,
  Loader2,
  Sun,
  Moon,
  ShieldCheck,
  Lock,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Keyboard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type { AdminAuthStatus } from '../types/financial.ts';
import { TopBarNavLinks } from './topbar/TopBarNavLinks.tsx';

interface TopBarProps {
  onExtractAllGuidance: () => void;
  onOpenDocs: () => void;
  onOpenShortcuts?: () => void;
  onOpenFeedback: () => void;
  onOpenAdminModal: () => void;
  onGoHome: () => void;
  onOpenNotesHub: () => void;
  onOpenScreener: () => void;
  onNavigateSection: (sectionId: 'charts' | 'comparison' | 'guidance' | 'financials') => void;
  onSignOut: () => void;
  isLauncherOpen: boolean;
  isNotesHubOpen: boolean;
  isScreenerOpen: boolean;
  noteCount: number;
  inBuyZoneCount: number;
  adminStatus: AdminAuthStatus;
  isExtractingAny: boolean;
  peerCount: number;
}

export function TopBar({
  onExtractAllGuidance,
  onOpenDocs,
  onOpenShortcuts,
  onOpenFeedback,
  onOpenAdminModal,
  onGoHome,
  onOpenNotesHub,
  onOpenScreener,
  onNavigateSection,
  onSignOut,
  isLauncherOpen,
  isNotesHubOpen,
  isScreenerOpen,
  noteCount,
  inBuyZoneCount,
  adminStatus,
  isExtractingAny,
  peerCount,
}: TopBarProps) {
  const { isDark, toggleTheme } = useTheme();
  const { user, authReady, isSigningIn, signInWithGoogle } = useAuth();

  const displayName = user?.displayName?.trim() || user?.email?.split('@')[0] || 'Account';
  const shortName = displayName.split(/\s+/)[0] || displayName;
  const initial = displayName.charAt(0).toUpperCase() || 'U';

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 h-14 flex items-center justify-between gap-1 sm:gap-6">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onGoHome();
          }}
          data-testid="topbar-brand-home"
          title="Go to EquityPeerPace Home / Landing Page"
          className="font-display text-[15px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 min-h-[36px] inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded"
        >
          EquityPeerPace
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <TopBarNavLinks
          onGoHome={onGoHome}
          onOpenNotesHub={onOpenNotesHub}
          onOpenScreener={onOpenScreener}
          onOpenDocs={onOpenDocs}
          onNavigateSection={onNavigateSection}
          isLauncherOpen={isLauncherOpen}
          isNotesHubOpen={isNotesHubOpen}
          isScreenerOpen={isScreenerOpen}
          noteCount={noteCount}
          inBuyZoneCount={inBuyZoneCount}
          peerCount={peerCount}
        />

        {/* Zone 3: Account auth, Admin access, theme toggle & primary action button */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {authReady && user ? (
            <div
              data-testid="topbar-user-chip"
              className="inline-flex items-center gap-1.5 h-9 pl-1.5 pr-1 text-xs font-medium bg-slate-100/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md whitespace-nowrap shrink-0"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-sm object-cover shrink-0"
                />
              ) : (
                <span className="w-6 h-6 rounded-sm bg-blue-700 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  {initial}
                </span>
              )}
              <span
                title={user.email || displayName}
                className="hidden sm:inline max-w-[96px] truncate text-slate-800 dark:text-slate-200 font-semibold"
              >
                {shortName}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                data-testid="topbar-signout-btn"
                title="Sign out of Google account & go to Home"
                aria-label="Sign out"
                className="p-1.5 min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 rounded cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isSigningIn}
              data-testid="topbar-signin-btn"
              title="Browsing as Guest — sign in with Google to request new stock fetches, message Admin, or sync personal peer lists"
              className="inline-flex items-center gap-1.5 h-9 px-2 sm:px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              {isSigningIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700 dark:text-blue-400" aria-hidden="true" />
              ) : (
                <LogIn className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              )}
              <span className="sm:hidden">{isSigningIn ? 'Signing in…' : 'Sign In'}</span>
              <span className="hidden sm:inline">{isSigningIn ? 'Signing in…' : 'Guest · Sign In'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenFeedback}
            data-testid="topbar-feedback-btn"
            aria-label="Feedback & Roadmap"
            title="Send Bug Report, Feature Request, Stock Fetch Request, or view Public Roadmap"
            className="inline-flex items-center justify-center gap-1.5 w-9 lg:w-auto h-9 px-0 lg:px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <span className="hidden lg:inline">Feedback</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdminModal}
            data-testid="topbar-admin-btn"
            aria-label={adminStatus.authenticated ? 'Admin Console' : 'Admin Access'}
            title={
              adminStatus.authenticated
                ? 'Admin console unlocked — view DB status, Manage Inbox, or lock session'
                : adminStatus.mode === 'needs_bootstrap'
                  ? 'Unlock Admin access to fetch and refresh shared market data'
                  : 'Sign in as Admin to fetch or refresh shared market data'
            }
            className={`inline-flex items-center justify-center gap-1.5 w-9 lg:w-auto h-9 px-0 lg:px-2.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
              adminStatus.authenticated
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            {adminStatus.authenticated ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">
              {adminStatus.authenticated
                ? 'Admin'
                : adminStatus.mode === 'needs_bootstrap'
                  ? 'Setup Admin'
                  : 'Admin'}
            </span>
            {adminStatus.authenticated && (adminStatus.unreadInboxCount ?? 0) > 0 && (
              <span
                data-testid="topbar-admin-unread-badge"
                className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-amber-200/90 dark:bg-amber-800 text-amber-950 dark:text-amber-100 leading-none"
              >
                {adminStatus.unreadInboxCount}
              </span>
            )}
          </button>

          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              data-testid="topbar-shortcuts-btn"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="hidden sm:inline-flex items-center justify-center h-9 w-9 text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={isDark}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            data-testid="theme-toggle-btn"
            className="inline-flex items-center justify-center gap-1.5 w-9 xl:w-auto h-9 px-0 xl:px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span className="hidden xl:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <span className="hidden xl:inline">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExtractAllGuidance}
            disabled={isExtractingAny || peerCount === 0}
            className="hidden sm:inline-flex items-center gap-2 h-9 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
          >
            {isExtractingAny ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Searching Concalls...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Extract Guidance</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
