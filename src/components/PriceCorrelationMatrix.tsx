import { useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { CompanyPeerData } from '../types/financial.ts';
import { getPeerColor } from '../utils/formatters.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import {
  computeCorrelationTickerOrder,
  computePriceCorrelationMatrix,
  CORRELATION_ORDER_MODES,
  CORRELATION_WINDOWS,
  MIN_CORRELATION_OVERLAP_WEEKS,
  type CorrelationCellData,
  type CorrelationOrderMode,
  type CorrelationWindow,
} from '../utils/priceCorrelationMatrix.ts';
import { CorrelationInsightsPanel } from './correlation/CorrelationInsightsPanel.tsx';
import { CorrelationLegendBar } from './correlation/CorrelationLegendBar.tsx';
import { useCorrelationMatrixD3 } from './correlation/useCorrelationMatrixD3.ts';

interface PriceCorrelationMatrixProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}

export function PriceCorrelationMatrix({
  peers,
  focalTicker,
  onFocusPeer,
}: PriceCorrelationMatrixProps) {
  const { isDark } = useTheme();
  const [windowKey, setWindowKey] = useState<CorrelationWindow>('1Y');
  const [orderMode, setOrderMode] = useState<CorrelationOrderMode>('basket');
  const [hoveredCell, setHoveredCell] = useState<CorrelationCellData | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const matrix = useMemo(
    () => computePriceCorrelationMatrix(peers, windowKey),
    [peers, windowKey]
  );

  const orderedTickers = useMemo(
    () => computeCorrelationTickerOrder(matrix, orderMode),
    [matrix, orderMode]
  );

  const colorByTicker = useMemo(() => {
    const map: Record<string, string> = {};
    peers.forEach((p, idx) => {
      map[p.ticker] = getPeerColor(idx, isDark);
    });
    return map;
  }, [peers, isDark]);

  const divergingScale = useMemo(() => {
    const rangeColors = isDark
      ? ['#BE123C', '#881337', '#1E293B', '#065F46', '#10B981']
      : ['#DC2626', '#FCA5A5', '#F1F5F9', '#86EFAC', '#059669'];
    return d3
      .scaleLinear<string>()
      .domain([-1, -0.45, 0, 0.45, 1])
      .range(rangeColors)
      .clamp(true);
  }, [isDark]);

  useCorrelationMatrixD3({
    svgRef,
    matrix,
    orderedTickers,
    divergingScale,
    colorByTicker,
    focalTicker,
    hoveredCell,
    isDark,
    onHoverCell: setHoveredCell,
    onFocusPeer,
  });

  if (peers.length < 2) {
    return (
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-6 text-center"
        data-testid="price-correlation-panel"
      >
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          Price Performance Correlation Matrix
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Select at least 2 peers with weekly price history to compute pairwise return correlations.
        </p>
      </div>
    );
  }

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
      data-testid="price-correlation-panel"
    >
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Historical Price Correlation Matrix
            </h3>
            {matrix.dateRange && (
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {matrix.dateRange.start} → {matrix.dateRange.end}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            D3 pairwise Pearson correlation (<span className="font-mono">r</span>) on ISO-week aligned
            percentage returns from <span className="font-mono">-1.00</span> (inverse) to{' '}
            <span className="font-mono">+1.00</span> (move together)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto shrink-0">
          <div className="inline-flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Order:
            </span>
            <div
              className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              role="group"
              aria-label="Correlation matrix ordering"
            >
              {CORRELATION_ORDER_MODES.map((opt) => {
                const isActive = orderMode === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setOrderMode(opt.key)}
                    aria-pressed={isActive}
                    data-testid={`correlation-order-${opt.key}`}
                    className={`h-8 sm:h-7 px-2.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Lookback:
            </span>
            <div
              className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              role="group"
              aria-label="Correlation lookback window"
            >
              {CORRELATION_WINDOWS.map((opt) => {
                const isActive = windowKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setWindowKey(opt.key)}
                    aria-pressed={isActive}
                    data-testid={`correlation-window-${opt.key}`}
                    className={`h-8 sm:h-7 px-2.5 text-[11px] font-semibold font-mono rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {matrix.hasAnyCorrelation ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="lg:col-span-8 p-4 overflow-x-auto screener-scroll flex items-center justify-center">
            <svg
              ref={svgRef}
              role="img"
              aria-label={`Price performance correlation matrix across ${orderedTickers.join(', ')}`}
              data-testid="d3-correlation-matrix-svg"
              data-order-mode={orderMode}
              data-ticker-order={orderedTickers.join(',')}
              className="block select-none"
            />
          </div>

          <CorrelationInsightsPanel
            matrix={matrix}
            windowKey={windowKey}
            hoveredCell={hoveredCell}
          />
        </div>
      ) : (
        <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Insufficient overlapping weekly price history in the {windowKey} window (minimum{' '}
          {MIN_CORRELATION_OVERLAP_WEEKS} shared weekly return observations required per pair).
        </div>
      )}

      <CorrelationLegendBar isDark={isDark} />
    </div>
  );
}
