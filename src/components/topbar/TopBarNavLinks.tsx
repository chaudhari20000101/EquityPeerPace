import { Home, StickyNote, TrendingUp } from 'lucide-react';

interface TopBarNavLinksProps {
  onGoHome: () => void;
  onOpenNotesHub: () => void;
  onOpenScreener: () => void;
  onOpenDocs: () => void;
  onNavigateSection: (sectionId: 'charts' | 'comparison' | 'guidance' | 'financials') => void;
  isLauncherOpen: boolean;
  isNotesHubOpen: boolean;
  isScreenerOpen: boolean;
  noteCount: number;
  inBuyZoneCount: number;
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

export function TopBarNavLinks({
  onGoHome,
  onOpenNotesHub,
  onOpenScreener,
  onOpenDocs,
  onNavigateSection,
  isLauncherOpen,
  isNotesHubOpen,
  isScreenerOpen,
  noteCount,
  inBuyZoneCount,
  peerCount,
}: TopBarNavLinksProps) {
  return (
    <nav
      aria-label="Primary sections"
      className="flex items-center gap-2 sm:gap-5 text-sm font-medium text-slate-600 dark:text-slate-400"
    >
      <button
        type="button"
        onClick={onGoHome}
        data-testid="topbar-home-btn"
        aria-current={isLauncherOpen ? 'page' : undefined}
        title="Go to Home / Landing Page"
        className={`hidden md:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs ${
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
        className={`hidden md:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs ${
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
        className={`hidden md:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs ${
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
            className="hidden md:inline hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs"
          >
            {sec.label}
          </a>
        ))}
      <button
        type="button"
        onClick={onOpenDocs}
        data-testid="open-docs-btn"
        className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 px-1 sm:px-0 text-xs sm:text-sm hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300 dark:hover:border-slate-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-xs"
      >
        Docs
      </button>
    </nav>
  );
}
