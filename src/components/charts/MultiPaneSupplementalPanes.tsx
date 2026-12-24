import { Suspense, lazy } from 'react';
import { Loader2 } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';

const EpsCagrComparisonPane = lazy(() =>
  import('./EpsCagrComparisonPane.tsx').then((m) => ({
    default: m.EpsCagrComparisonPane,
  })),
);
const FundamentalCagrComparisonPane = lazy(() =>
  import('./FundamentalCagrComparisonPane.tsx').then((m) => ({
    default: m.FundamentalCagrComparisonPane,
  })),
);
const ShareholdingTrendPane = lazy(() =>
  import('./ShareholdingTrendPane.tsx').then((m) => ({
    default: m.ShareholdingTrendPane,
  })),
);
const CapitalReturnTrendPane = lazy(() =>
  import('./CapitalReturnTrendPane.tsx').then((m) => ({
    default: m.CapitalReturnTrendPane,
  })),
);

function LazyPaneFallback({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-10 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400"
    >
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

interface MultiPaneSupplementalPanesProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  isDark: boolean;
  onSelectFocalTicker?: (ticker: string) => void;
}

export function MultiPaneSupplementalPanes({
  peers,
  focalTicker,
  isDark,
  onSelectFocalTicker,
}: MultiPaneSupplementalPanesProps) {
  return (
    <>
      <Suspense fallback={<LazyPaneFallback label="Loading EPS CAGR comparison…" />}>
        <EpsCagrComparisonPane
          peers={peers}
          focalTicker={focalTicker}
          isDark={isDark}
          onSelectFocalTicker={onSelectFocalTicker}
        />
      </Suspense>

      <Suspense fallback={<LazyPaneFallback label="Loading Revenue & PAT CAGR comparison…" />}>
        <FundamentalCagrComparisonPane
          peers={peers}
          focalTicker={focalTicker}
          isDark={isDark}
          onSelectFocalTicker={onSelectFocalTicker}
        />
      </Suspense>

      <Suspense fallback={<LazyPaneFallback label="Loading shareholding pattern trends…" />}>
        <ShareholdingTrendPane
          peers={peers}
          focalTicker={focalTicker}
          isDark={isDark}
          onSelectFocalTicker={onSelectFocalTicker}
        />
      </Suspense>

      <Suspense fallback={<LazyPaneFallback label="Loading ROE and ROCE trends…" />}>
        <CapitalReturnTrendPane
          peers={peers}
          focalTicker={focalTicker}
          isDark={isDark}
          onSelectFocalTicker={onSelectFocalTicker}
        />
      </Suspense>
    </>
  );
}
