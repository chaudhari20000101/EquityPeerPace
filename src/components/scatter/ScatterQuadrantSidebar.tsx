import { formatCrores, getPeerColor } from '../../utils/formatters.ts';
import type { ValuationGrowthScatterPoint } from '../../utils/valuationScenarios.ts';

function formatAxisVal(value: number, unit: 'x' | '%'): string {
  return unit === 'x' ? `${Math.round(value * 10) / 10}x` : `${Math.round(value * 10) / 10}%`;
}

interface ScatterQuadrantSidebarProps {
  points: ValuationGrowthScatterPoint[];
  omittedTickers: string[];
  xUnit: 'x' | '%';
  yUnit: 'x' | '%';
  focalTicker: string | null;
  isDark: boolean;
  onFocusPeer: (ticker: string) => void;
  getQuadrantTone: (q: ValuationGrowthScatterPoint['quadrant']) => string;
  getQuadrantName: (q: ValuationGrowthScatterPoint['quadrant']) => string;
}

export function ScatterQuadrantSidebar({
  points,
  omittedTickers,
  xUnit,
  yUnit,
  focalTicker,
  isDark,
  onFocusPeer,
  getQuadrantTone,
  getQuadrantName,
}: ScatterQuadrantSidebarProps) {
  const sorted = [...points].sort((a, b) => {
    const rank = { ideal: 0, premium_growth: 1, cheap_slow: 2, caution: 3 };
    return rank[a.quadrant] - rank[b.quadrant];
  });

  return (
    <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
      <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          Quadrant Breakdown
        </span>
        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
          Bubble = Mkt Cap
        </span>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[340px] overflow-y-auto">
        {sorted.map((pt) => {
          const isFocal = focalTicker === pt.ticker;
          return (
            <button
              key={pt.ticker}
              type="button"
              onClick={() => onFocusPeer(pt.ticker)}
              aria-pressed={isFocal}
              className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                isFocal
                  ? 'bg-blue-50/70 dark:bg-blue-950/40'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: getPeerColor(pt.peerIndex, isDark) }}
                  />
                  <span className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                    {pt.ticker}
                  </span>
                </div>
                <div className={`text-[10px] font-medium mt-0.5 truncate ${getQuadrantTone(pt.quadrant)}`}>
                  {getQuadrantName(pt.quadrant)}
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-[11px] shrink-0">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatAxisVal(pt.x, xUnit)} · {formatAxisVal(pt.y, yUnit)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {formatCrores(pt.marketCapCr, 0)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      {omittedTickers.length > 0 && (
        <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] text-slate-500 dark:text-slate-400">
          Omitted (missing data):{' '}
          <span className="font-mono text-slate-700 dark:text-slate-300">
            {omittedTickers.join(', ')}
          </span>
        </div>
      )}
    </div>
  );
}
