import { BarChart3, Home, LayoutList, StickyNote, TrendingUp } from 'lucide-react';

interface MobileBottomBarProps {
  mode: 'home' | 'screener' | 'notes' | 'study';
  hasActiveStudy: boolean;
  noteCount: number;
  inBuyZoneCount: number;
  onGoHome: () => void;
  onJumpCharts: () => void;
  onJumpMatrix: () => void;
  onOpenScreener: () => void;
  onOpenNotes: () => void;
}

export function MobileBottomBar({
  mode,
  hasActiveStudy,
  noteCount,
  inBuyZoneCount,
  onGoHome,
  onJumpCharts,
  onJumpMatrix,
  onOpenScreener,
  onOpenNotes,
}: MobileBottomBarProps) {
  const itemClass = (active: boolean) =>
    `flex-1 flex flex-col items-center justify-center gap-0.5 h-14 text-[10px] font-semibold transition-colors cursor-pointer relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
      active
        ? 'text-blue-700 dark:text-blue-400'
        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
    }`;

  return (
    <nav
      aria-label="Mobile quick navigation"
      data-testid="mobile-bottom-bar"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex items-stretch justify-around max-w-lg mx-auto">
        <button
          type="button"
          data-testid="mobile-nav-home"
          aria-current={mode === 'home' ? 'page' : undefined}
          onClick={onGoHome}
          className={itemClass(mode === 'home')}
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          <span>Home</span>
        </button>

        {hasActiveStudy ? (
          <>
            <button
              type="button"
              data-testid="mobile-nav-charts"
              onClick={onJumpCharts}
              className={itemClass(mode === 'study')}
            >
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
              <span>Charts</span>
            </button>
            <button
              type="button"
              data-testid="mobile-nav-matrix"
              onClick={onJumpMatrix}
              className={itemClass(false)}
            >
              <LayoutList className="w-4 h-4" aria-hidden="true" />
              <span>Matrix</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            data-testid="mobile-nav-screener"
            aria-current={mode === 'screener' ? 'page' : undefined}
            onClick={onOpenScreener}
            className={itemClass(mode === 'screener')}
          >
            <TrendingUp className="w-4 h-4" aria-hidden="true" />
            <span>Screener</span>
          </button>
        )}

        <button
          type="button"
          data-testid="mobile-nav-notes"
          aria-current={mode === 'notes' ? 'page' : undefined}
          onClick={onOpenNotes}
          className={itemClass(mode === 'notes')}
        >
          <span className="relative inline-flex">
            <StickyNote className="w-4 h-4" aria-hidden="true" />
            {(inBuyZoneCount > 0 || noteCount > 0) && (
              <span
                className={`absolute -top-1.5 -right-2.5 px-1 min-w-[14px] h-3.5 rounded text-[9px] font-mono font-bold leading-[14px] text-center ${
                  inBuyZoneCount > 0
                    ? 'bg-emerald-600 text-white'
                    : 'bg-blue-600 text-white'
                }`}
              >
                {inBuyZoneCount > 0 ? inBuyZoneCount : noteCount}
              </span>
            )}
          </span>
          <span>Notes</span>
        </button>
      </div>
    </nav>
  );
}
