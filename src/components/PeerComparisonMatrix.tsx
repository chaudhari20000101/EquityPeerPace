import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  GuidanceRevisionDirection,
} from '../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
  getPeerColor,
} from '../utils/formatters.ts';
import { getLatestTtmBaseline } from '../utils/valuation.ts';
import { PeerRadarChart } from './PeerRadarChart.tsx';
import { useTheme } from '../context/ThemeContext.tsx';

interface PeerComparisonMatrixProps {
  peers: CompanyPeerData[];
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}

function renderDirectionSymbol(dir: GuidanceRevisionDirection | null): {
  symbol: string;
  className: string;
} | null {
  if (dir === 'raised') return { symbol: '↑', className: 'text-emerald-700 dark:text-emerald-400' };
  if (dir === 'lowered') return { symbol: '↓', className: 'text-red-700 dark:text-red-400' };
  if (dir === 'reiterated') return { symbol: '→', className: 'text-slate-500 dark:text-slate-400' };
  if (dir === 'narrowed' || dir === 'widened')
    return { symbol: '↔', className: 'text-blue-700 dark:text-blue-400' };
  return null;
}

export function PeerComparisonMatrix({
  peers,
  credibilityByTicker,
  focalTicker,
  onFocusPeer,
}: PeerComparisonMatrixProps) {
  const { isDark } = useTheme();

  return (
    <section
      id="comparison"
      aria-label="Side-by-side peer comparison matrix"
      className="space-y-3 scroll-mt-20"
    >
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          Side-by-Side Peer Matrix
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Click any company row or radar legend item to highlight it across charts, financial
          statements, and peer strength radar
        </p>
      </div>

      {/* Side-by-side split on desktop: Metrics Table (left) + Peer Strength Radar (right) */}
      <div
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        data-testid="peer-matrix-split"
      >
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden flex flex-col">
          <div className="overflow-x-auto screener-scroll flex-1">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th scope="col" className="py-3 pl-4 pr-3 text-left font-semibold whitespace-nowrap">
                    Company
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">
                    Mkt Cap
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">
                    CMP (₹)
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">
                    P/E
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">
                    TTM Sales
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">
                    TTM OPM
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">
                    TTM PAT
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">
                    ROCE / ROE
                  </th>
                  <th scope="col" className="py-3 px-2.5 text-right font-semibold whitespace-nowrap">
                    Guided Sales
                  </th>
                  <th scope="col" className="py-3 pl-2.5 pr-4 text-right font-semibold whitespace-nowrap">
                    Credibility
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {peers.map((peer, idx) => {
                  const baseline = getLatestTtmBaseline(peer);
                  const cred = credibilityByTicker[peer.ticker];
                  const r = peer.screener.topRatios;
                  const isFocal = focalTicker === peer.ticker;

                  const salesRange = cred?.latestSalesGrowthRange ?? null;
                  const salesArrow = renderDirectionSymbol(cred?.latestSalesDirection ?? null);
                  let guidedSalesText = '—';
                  if (salesRange) {
                    guidedSalesText =
                      Math.abs(salesRange.high - salesRange.low) > 0.05
                        ? `${formatPercent(salesRange.low, 1, true)} – ${formatPercent(salesRange.high, 1, true)}`
                        : formatPercent(salesRange.mid, 1, true);
                  }

                  const metCount = (cred?.beatCount ?? 0) + (cred?.inRangeCount ?? 0);
                  const styleColor =
                    cred?.managementStyle === 'Conservative'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : cred?.managementStyle === 'Accurate'
                        ? 'text-blue-700 dark:text-blue-400'
                        : cred?.managementStyle === 'Aggressive'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-400';

                  return (
                    <tr
                      key={peer.ticker}
                      className={`transition-colors ${
                        isFocal
                          ? 'bg-blue-50/50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onFocusPeer(peer.ticker)}
                          className="inline-flex items-center gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:underline"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: getPeerColor(idx, isDark) }}
                            aria-hidden="true"
                          />
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {peer.ticker}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 truncate max-w-[110px]">
                            {peer.companyName}
                          </span>
                        </button>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatCrores(r.marketCapCr, 0)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrencyInr(peer.latestPrice ?? r.currentPrice, 1)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatMultiple(r.stockPE, 1)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatCrores(baseline.sales, 0)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatPercent(baseline.opmPct, 1)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatCrores(baseline.netProfit, 0)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {r.rocePct != null ? `${r.rocePct.toFixed(0)}%` : '—'} /{' '}
                        {r.roePct != null ? `${r.roePct.toFixed(0)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <span>{guidedSalesText}</span>
                        {salesArrow && salesRange && (
                          <span className={`ml-1 font-bold ${salesArrow.className}`}>
                            {salesArrow.symbol}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                        {cred && cred.evaluatedCount > 0 ? (
                          <span className={`font-medium ${styleColor}`}>
                            <span className="font-mono tabular-nums">
                              {metCount}/{cred.evaluatedCount}
                            </span>
                            {' · '}
                            {cred.managementStyle}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 font-mono">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5">
          <PeerRadarChart
            peers={peers}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
          />
        </div>
      </div>
    </section>
  );
}
