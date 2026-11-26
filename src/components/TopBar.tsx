import { Sparkles, Loader2 } from 'lucide-react';

interface TopBarProps {
  onExtractAllGuidance: () => void;
  onOpenDocs: () => void;
  isExtractingAny: boolean;
  peerCount: number;
}

export function TopBar({
  onExtractAllGuidance,
  onOpenDocs,
  isExtractingAny,
  peerCount,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          EquityPeerPace
        </a>

        {/* Zone 2: 5 clean single-line navigation links */}
        <nav
          aria-label="Primary sections"
          className="flex items-center gap-4 sm:gap-6 text-sm font-medium text-slate-600 overflow-x-auto"
        >
          <a
            href="#charts"
            className="hidden md:inline hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
          >
            Charts
          </a>
          <a
            href="#comparison"
            className="hidden md:inline hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
          >
            Peer Matrix
          </a>
          <a
            href="#guidance"
            className="hidden md:inline hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
          >
            Guidance
          </a>
          <a
            href="#financials"
            className="hidden md:inline hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300"
          >
            Financials
          </a>
          <button
            type="button"
            onClick={onOpenDocs}
            data-testid="open-docs-btn"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-xs"
          >
            Docs
          </button>
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExtractAllGuidance}
            disabled={isExtractingAny || peerCount === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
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
