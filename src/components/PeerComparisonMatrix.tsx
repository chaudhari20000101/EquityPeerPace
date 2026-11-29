import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Flame } from 'lucide-react';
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
import {
  generatePeerMatrixCsv,
  getPeerMatrixCsvFilename,
  triggerCsvDownload,
} from '../utils/peerMatrixCsvExport.ts';
import {
  computePeerMatrixHeatmap,
  formatHeatmapTooltip,
  formatOrdinalPercentile,
  getHeatmapCellStyle,
  HEATMAP_LEGEND_STEPS,
} from '../utils/peerMatrixHeatmap.ts';
import { PeerRadarChart } from './PeerRadarChart.tsx';
import { PriceCorrelationMatrix } from './PriceCorrelationMatrix.tsx';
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
  const [activeTab, setActiveTab] = useState<'metrics' | 'correlation'>('metrics');
  const [recentlyExported, setRecentlyExported] = useState(false);
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  const canShowHeatmap = peers.length >= 2;
  const isHeatmapActive = heatmapEnabled && canShowHeatmap;

  const heatmapByTicker = useMemo(
    () => (isHeatmapActive ? computePeerMatrixHeatmap(peers, credibilityByTicker) : null),
    [isHeatmapActive, peers, credibilityByTicker]
  );

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleExportCsv = () => {
    if (peers.length === 0) return;
    const csvText = generatePeerMatrixCsv(peers, credibilityByTicker);
    const filename = getPeerMatrixCsvFilename(peers.map((p) => p.ticker));
    triggerCsvDownload(csvText, filename);

    setRecentlyExported(true);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setRecentlyExported(false);
      resetTimerRef.current = null;
    }, 2200);
  };

  return (
    <section
      id="comparison"
      aria-label="Side-by-side peer comparison matrix"
      className="space-y-3 scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Side-by-Side Peer Matrix
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {activeTab === 'metrics'
              ? 'Click any company row or radar legend item to highlight it across charts, financial statements, and fundamental radar'
              : 'Inspect pairwise weekly price performance correlations across the active peer basket with D3 cluster ordering'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          {activeTab === 'metrics' && (
            <button
              type="button"
              onClick={() => setHeatmapEnabled((prev) => !prev)}
              disabled={!canShowHeatmap}
              aria-pressed={isHeatmapActive}
              data-testid="toggle-peer-matrix-heatmap-btn"
              title={
                canShowHeatmap
                  ? 'Color-code metric cells by percentile rank across the selected basket'
                  : 'Select at least 2 peers to enable percentile heatmap'
              }
              className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                isHeatmapActive
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700 hover:bg-blue-100/80 dark:hover:bg-blue-950/80'
                  : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700'
              }`}
            >
              <Flame
                className={`w-3.5 h-3.5 ${
                  isHeatmapActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>Heatmap</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={peers.length === 0}
            data-testid="export-peer-matrix-csv-btn"
            title="Download full financial metrics grid for all active peers as CSV"
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            {recentlyExported ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Exported CSV ({peers.length})</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>Export CSV ({peers.length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Section View Tabs: Metrics & Radar | Correlation Matrix */}
      <div
        role="tablist"
        aria-label="Peer comparison matrix views"
        className="flex items-center gap-6 border-b border-slate-200 dark:border-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'metrics'}
          aria-controls="peer-matrix-panel-metrics"
          id="peer-matrix-tab-metrics"
          data-testid="peer-matrix-tab-metrics"
          onClick={() => setActiveTab('metrics')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'metrics'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Metrics &amp; Radar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'correlation'}
          aria-controls="peer-matrix-panel-correlation"
          id="peer-matrix-tab-correlation"
          data-testid="peer-matrix-tab-correlation"
          onClick={() => setActiveTab('correlation')}
          className={`pb-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 rounded-t-xs ${
            activeTab === 'correlation'
              ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          Correlation Matrix
        </button>
      </div>

      {activeTab === 'metrics' ? (
      <div
        id="peer-matrix-panel-metrics"
        role="tabpanel"
        aria-labelledby="peer-matrix-tab-metrics"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        data-testid="peer-matrix-split"
      >
        <div
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden flex flex-col"
          data-heatmap-active={isHeatmapActive ? 'true' : 'false'}
        >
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
                  const hm = heatmapByTicker?.[peer.ticker] ?? null;

                  const mktCapStyle = hm ? getHeatmapCellStyle(hm.marketCapCr) : null;
                  const peStyle = hm ? getHeatmapCellStyle(hm.stockPE) : null;
                  const salesStyle = hm ? getHeatmapCellStyle(hm.ttmSales) : null;
                  const opmStyle = hm ? getHeatmapCellStyle(hm.ttmOpmPct) : null;
                  const patStyle = hm ? getHeatmapCellStyle(hm.ttmPat) : null;
                  const roceRoeStyle = hm ? getHeatmapCellStyle(hm.roceRoeCombined) : null;
                  const guidedSalesStyle = hm ? getHeatmapCellStyle(hm.guidedSalesMid) : null;
                  const credibilityStyle = hm ? getHeatmapCellStyle(hm.credibilityHitRate) : null;

                  let roceRoeTitle: string | undefined;
                  if (hm && hm.roceRoeCombined != null) {
                    const parts: string[] = [];
                    if (hm.rocePct != null) parts.push(`ROCE: ${formatOrdinalPercentile(hm.rocePct)} pct`);
                    if (hm.roePct != null) parts.push(`ROE: ${formatOrdinalPercentile(hm.roePct)} pct`);
                    roceRoeTitle = parts.join(' · ');
                  }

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
                      <td
                        className={`py-2.5 pl-4 pr-3 whitespace-nowrap ${
                          isFocal
                            ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5'
                            : ''
                        }`}
                      >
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
                      <td
                        data-heatmap-tier={mktCapStyle?.tier}
                        title={hm ? formatHeatmapTooltip('Market Cap', hm.marketCapCr) : undefined}
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          mktCapStyle
                            ? mktCapStyle.className
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatCrores(r.marketCapCr, 0)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrencyInr(peer.latestPrice ?? r.currentPrice, 1)}
                      </td>
                      <td
                        data-heatmap-tier={peStyle?.tier}
                        title={hm ? formatHeatmapTooltip('P/E', hm.stockPE, 'lower') : undefined}
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          peStyle ? peStyle.className : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatMultiple(r.stockPE, 1)}
                      </td>
                      <td
                        data-heatmap-tier={salesStyle?.tier}
                        title={hm ? formatHeatmapTooltip('TTM Sales', hm.ttmSales) : undefined}
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          salesStyle ? salesStyle.className : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatCrores(baseline.sales, 0)}
                      </td>
                      <td
                        data-heatmap-tier={opmStyle?.tier}
                        title={hm ? formatHeatmapTooltip('TTM OPM', hm.ttmOpmPct) : undefined}
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          opmStyle ? opmStyle.className : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatPercent(baseline.opmPct, 1)}
                      </td>
                      <td
                        data-heatmap-tier={patStyle?.tier}
                        title={hm ? formatHeatmapTooltip('TTM PAT', hm.ttmPat) : undefined}
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          patStyle ? patStyle.className : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatCrores(baseline.netProfit, 0)}
                      </td>
                      <td
                        data-heatmap-tier={roceRoeStyle?.tier}
                        title={roceRoeTitle}
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          roceRoeStyle
                            ? roceRoeStyle.className
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {r.rocePct != null ? `${r.rocePct.toFixed(0)}%` : '—'} /{' '}
                        {r.roePct != null ? `${r.roePct.toFixed(0)}%` : '—'}
                      </td>
                      <td
                        data-heatmap-tier={guidedSalesStyle?.tier}
                        title={
                          hm ? formatHeatmapTooltip('Guided Sales', hm.guidedSalesMid) : undefined
                        }
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
                          guidedSalesStyle
                            ? guidedSalesStyle.className
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <span>{guidedSalesText}</span>
                        {salesArrow && salesRange && (
                          <span className={`ml-1 font-bold ${salesArrow.className}`}>
                            {salesArrow.symbol}
                          </span>
                        )}
                      </td>
                      <td
                        data-heatmap-tier={credibilityStyle?.tier}
                        title={
                          hm
                            ? formatHeatmapTooltip('Guidance Credibility', hm.credibilityHitRate)
                            : undefined
                        }
                        className={`py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap transition-colors ${
                          credibilityStyle ? credibilityStyle.className : ''
                        }`}
                      >
                        {cred && cred.evaluatedCount > 0 ? (
                          <span
                            className={`font-medium ${
                              credibilityStyle ? '' : styleColor
                            }`}
                          >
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

          {isHeatmapActive && (
            <div
              data-testid="peer-matrix-heatmap-legend"
              className="px-4 py-2 bg-slate-50/90 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Percentile rank:
                </span>
                <div className="inline-flex items-center gap-1.5">
                  {HEATMAP_LEGEND_STEPS.map((step) => (
                    <span
                      key={step.tier}
                      title={`${step.shortLabel}: ${step.rangeLabel} percentile`}
                      className="inline-flex items-center gap-1"
                    >
                      <span
                        className={`w-3 h-3 rounded-xs border ${step.swatchClassName}`}
                        aria-hidden="true"
                      />
                      <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400">
                        {step.shortLabel}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                P/E inverted (lower = greener) · CMP unshaded
              </span>
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <PeerRadarChart
            peers={peers}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
          />
        </div>
      </div>
      ) : (
        <div
          id="peer-matrix-panel-correlation"
          role="tabpanel"
          aria-labelledby="peer-matrix-tab-correlation"
        >
          <PriceCorrelationMatrix
            peers={peers}
            focalTicker={focalTicker}
            onFocusPeer={onFocusPeer}
          />
        </div>
      )}
    </section>
  );
}
