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
  Home,
  StickyNote,
  TrendingUp,
  Keyboard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type { AdminAuthStatus } from '../types/financial.ts';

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

const STUDY_SECTION_LINKS: {
  id: 'charts' | 'comparison' | 'guidance' | 'financials';
  label: string;
}[] = [
  { id: 'charts', label: 'Charts' },
  { id: 'comparison', label: 'Peer Matrix' },
  { id: 'guidance', label: 'Guidance' },
  { id: 'financials', label: 'Financials' },
];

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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-6">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onGoHome();
          }}
          data-testid="topbar-brand-home"
          title="Go to EquityPeerPace Home / Landing Page"
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded"
        >
          EquityPeerPace
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary sections"
          className="flex items-center gap-3 sm:gap-5 text-sm font-medium text-slate-600 dark:text-slate-400 overflow-x-auto"
        >
          <button
            type="button"
            onClick={onGoHome}
            data-testid="topbar-home-btn"
            aria-current={isLauncherOpen ? 'page' : undefined}
            title="Go to Home / Landing Page"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs ${
              isLauncherOpen
                ? 'text-blue-700 dark:text-blue-400 border-blue-700 dark:border-blue-400 font-semibold'
                : 'border-transparent hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={onOpenNotesHub}
            data-testid="topbar-notes-btn"
            aria-current={isNotesHubOpen ? 'page' : undefined}
            title="Open Global Notes & Buy-Zone Hub"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs ${
              isNotesHubOpen
                ? 'text-blue-700 dark:text-blue-400 border-blue-700 dark:border-blue-400 font-semibold'
                : 'border-transparent hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Notes</span>
            {(inBuyZoneCount > 0 || noteCount > 0) && (
              <span
                data-testid="topbar-notes-badge"
                title={
                  inBuyZoneCount > 0
                    ? `${inBuyZoneCount} stock${inBuyZoneCount === 1 ? '' : 's'} currently in Buy Zone (${noteCount} noted)`
                    : `${noteCount} noted stock${noteCount === 1 ? '' : 's'}`
                }
                className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded leading-none ${
                  inBuyZoneCount > 0
                    ? 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                    : 'bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200'
                }`}
              >
                {inBuyZoneCount > 0 ? inBuyZoneCount : noteCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenScreener}
            data-testid="topbar-screener-btn"
            aria-current={isScreenerOpen ? 'page' : undefined}
            title="Open Guidance Raised & Hit-Rate Screener"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs ${
              isScreenerOpen
                ? 'text-blue-700 dark:text-blue-400 border-blue-700 dark:border-blue-400 font-semibold'
                : 'border-transparent hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Screener</span>
          </button>
          {peerCount > 0 &&
            STUDY_SECTION_LINKS.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                data-testid={`topbar-nav-${sec.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateSection(sec.id);
                }}
                className="hidden md:inline hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300 dark:hover:border-slate-600"
              >
                {sec.label}
              </a>
            ))}
          <button
            type="button"
            onClick={onOpenDocs}
            data-testid="open-docs-btn"
            className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300 dark:hover:border-slate-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs"
          >
            Docs
          </button>
        </nav>

        {/* Zone 3: Account auth, Admin access, theme toggle & primary action button */}
        <div className="flex items-center gap-2 shrink-0">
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
                className="p-1.5 text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 rounded cursor-pointer transition-colors"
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
              className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isSigningIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700 dark:text-blue-400" aria-hidden="true" />
              ) : (
                <LogIn className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              )}
              <span>{isSigningIn ? 'Signing in…' : 'Guest · Sign In'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenFeedback}
            data-testid="topbar-feedback-btn"
            title="Send Bug Report, Feature Request, Stock Fetch Request, or view Public Roadmap"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <span className="hidden lg:inline">Feedback</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdminModal}
            data-testid="topbar-admin-btn"
            title={
              adminStatus.authenticated
                ? 'Admin console unlocked — view DB status, Manage Inbox, or lock session'
                : adminStatus.mode === 'needs_bootstrap'
                  ? 'Unlock Admin access to fetch and refresh shared market data'
                  : 'Sign in as Admin to fetch or refresh shared market data'
            }
            className={`inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            className="inline-flex items-center gap-2 h-9 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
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
