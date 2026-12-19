import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
// d3 sets "sideEffects": false in package.json, so production bundlers can tree-shake
// d3-transition's prototype patch (selection.transition / selection.interrupt).
import 'd3-transition';
import type { CompanyPeerData } from '../types/financial.ts';
import { getPeerColor } from '../utils/formatters.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import {
  computeCorrelationTickerOrder,
  computePriceCorrelationMatrix,
  CORRELATION_ORDER_MODES,
  CORRELATION_WINDOWS,
  formatCorrelationValue,
  getCorrelationCellStyle,
  MIN_CORRELATION_OVERLAP_WEEKS,
  type CorrelationCellData,
  type CorrelationOrderMode,
  type CorrelationWindow,
} from '../utils/priceCorrelationMatrix.ts';

interface PriceCorrelationMatrixProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}

/**
 * Returns WCAG-friendly high-contrast text color (dark slate vs near-white)
 * based on perceived luminance of a D3 RGB fill color.
 */
function pickContrastTextColor(fillHex: string, isDark: boolean): string {
  const rgb = d3.rgb(fillHex);
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  if (luminance > 0.58) {
    return '#0F172A'; // slate-900
  }
  return isDark ? '#F8FAFC' : '#FFFFFF';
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
  const prevOrderKeyRef = useRef<string | null>(null);
  const onFocusPeerRef = useRef(onFocusPeer);

  useEffect(() => {
    onFocusPeerRef.current = onFocusPeer;
  }, [onFocusPeer]);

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

  // Continuous diverging D3 color scale tailored to light & dark surfaces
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

  // Render D3 SVG Matrix with smooth band-scale transitions
  useEffect(() => {
    const svgNode = svgRef.current;
    if (!svgNode || !matrix.hasAnyCorrelation || orderedTickers.length < 2) return;

    const n = orderedTickers.length;
    const rotateCols = n > 6;
    const cellSize = n <= 4 ? 76 : n <= 6 ? 62 : n <= 9 ? 50 : 42;
    const margin = {
      top: rotateCols ? 74 : 42,
      right: rotateCols ? 58 : 16,
      bottom: 12,
      left: 96,
    };
    const gridSize = n * cellSize;
    const width = margin.left + gridSize + margin.right;
    const height = margin.top + gridSize + margin.bottom;

    const svg = d3.select(svgNode);
    svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', '100%')
      .style('max-width', `${Math.max(width, 460)}px`)
      .style('height', 'auto');

    let root = svg.select<SVGGElement>('g.matrix-root');
    const isInitialMount = root.empty();
    if (isInitialMount) {
      root = svg.append('g').attr('class', 'matrix-root');
      root.append('g').attr('class', 'matrix-cells');
      root.append('g').attr('class', 'matrix-col-labels');
      root.append('g').attr('class', 'matrix-row-labels');
    }
    root.attr('transform', `translate(${margin.left},${margin.top})`);

    const bandScale = d3
      .scaleBand<string>()
      .domain(orderedTickers)
      .range([0, gridSize])
      .padding(0.08);

    const bw = bandScale.bandwidth();
    const orderKey = orderedTickers.join(',');
    const shouldAnimate = !isInitialMount && prevOrderKeyRef.current !== orderKey;
    prevOrderKeyRef.current = orderKey;

    const flatCells: CorrelationCellData[] = [];
    for (const rTicker of orderedTickers) {
      for (const cTicker of orderedTickers) {
        const cell = matrix.cellsByTicker[rTicker]?.[cTicker];
        if (cell) flatCells.push(cell);
      }
    }

    const diagonalFill = isDark ? '#1E293B' : '#E2E8F0';
    const diagonalText = isDark ? '#94A3B8' : '#475569';
    const missingFill = isDark ? '#0F172A' : '#F8FAFC';
    const missingText = isDark ? '#475569' : '#94A3B8';
    const cellBorder = isDark ? '#334155' : '#E2E8F0';
    const activeStroke = isDark ? '#60A5FA' : '#2563EB';
    const labelDefault = isDark ? '#CBD5E1' : '#334155';
    const labelFocal = isDark ? '#60A5FA' : '#1D4ED8';

    // 1. Matrix cells (joined by stable row:col key so D3 animates reorder smoothly)
    const cellsGroup = root.select<SVGGElement>('g.matrix-cells');
    const cellJoin = cellsGroup
      .selectAll<SVGGElement, CorrelationCellData>('g.matrix-cell')
      .data(flatCells, (d) => `${d.rowTicker}:${d.colTicker}`);

    cellJoin.exit().remove();

    const cellEnter = cellJoin
      .enter()
      .append('g')
      .attr('class', 'matrix-cell')
      .style('cursor', 'pointer')
      .attr(
        'transform',
        (d) => `translate(${bandScale(d.colTicker) ?? 0},${bandScale(d.rowTicker) ?? 0})`
      );

    cellEnter.append('rect').attr('rx', 5).attr('ry', 5);
    cellEnter
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .style('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .style('pointer-events', 'none');
    cellEnter.append('title');

    const cellMerged = cellEnter.merge(cellJoin);

    cellMerged
      .attr('data-correlation-pair', (d) => `${d.rowTicker}:${d.colTicker}`)
      .attr('data-correlation-band', (d) => getCorrelationCellStyle(d.correlation, d.isDiagonal).band)
      .style('opacity', (d) => {
        if (!hoveredCell) return 1;
        return d.rowTicker === hoveredCell.rowTicker || d.colTicker === hoveredCell.colTicker
          ? 1
          : 0.45;
      })
      .on('mouseenter', function (_event, d) {
        setHoveredCell(d);
      })
      .on('mouseleave', () => {
        setHoveredCell(null);
      })
      .on('click', (_event, d) => {
        onFocusPeerRef.current(d.rowTicker);
      });

    if (shouldAnimate) {
      cellMerged
        .transition()
        .duration(300)
        .ease(d3.easeCubicOut)
        .attr(
          'transform',
          (d) => `translate(${bandScale(d.colTicker) ?? 0},${bandScale(d.rowTicker) ?? 0})`
        );
    } else {
      cellMerged.interrupt().attr(
        'transform',
        (d) => `translate(${bandScale(d.colTicker) ?? 0},${bandScale(d.rowTicker) ?? 0})`
      );
    }

    cellMerged
      .select<SVGRectElement>('rect')
      .attr('width', bw)
      .attr('height', bw)
      .attr('fill', (d) => {
        if (d.isDiagonal) return diagonalFill;
        if (d.correlation === null) return missingFill;
        return divergingScale(d.correlation);
      })
      .attr('stroke', (d) => {
        const isHov =
          hoveredCell?.rowTicker === d.rowTicker && hoveredCell?.colTicker === d.colTicker;
        if (isHov) return activeStroke;
        return d.correlation === null || d.isDiagonal ? cellBorder : 'transparent';
      })
      .attr('stroke-width', (d) => {
        const isHov =
          hoveredCell?.rowTicker === d.rowTicker && hoveredCell?.colTicker === d.colTicker;
        return isHov ? 2.5 : 1;
      });

    cellMerged
      .select<SVGTextElement>('text')
      .attr('x', bw / 2)
      .attr('y', bw / 2)
      .style('font-size', n <= 6 ? '12px' : n <= 10 ? '10.5px' : '9.5px')
      .style('font-weight', (d) =>
        !d.isDiagonal && d.correlation !== null && Math.abs(d.correlation) >= 0.7 ? '700' : '600'
      )
      .attr('fill', (d) => {
        if (d.isDiagonal) return diagonalText;
        if (d.correlation === null) return missingText;
        return pickContrastTextColor(divergingScale(d.correlation), isDark);
      })
      .text((d) => formatCorrelationValue(d.correlation, d.isDiagonal));

    cellMerged.select<SVGTitleElement>('title').text((d) => {
      const style = getCorrelationCellStyle(d.correlation, d.isDiagonal);
      if (d.isDiagonal) {
        return `${d.rowTicker} self-correlation (1.00 · ${d.overlapWeeks} weekly returns)`;
      }
      if (d.correlation === null) {
        return `${d.rowTicker} vs ${d.colTicker}: Insufficient overlap (${d.overlapWeeks}w; min ${MIN_CORRELATION_OVERLAP_WEEKS}w)`;
      }
      return `${d.rowTicker} vs ${d.colTicker}: r = ${formatCorrelationValue(d.correlation)} (${style.strengthLabel} · ${d.overlapWeeks} overlapping weeks)`;
    });

    // 2. Column Labels (top)
    const colGroup = root.select<SVGGElement>('g.matrix-col-labels');
    const colJoin = colGroup
      .selectAll<SVGGElement, string>('g.col-label')
      .data(orderedTickers, (d) => d);

    colJoin.exit().remove();

    const colEnter = colJoin
      .enter()
      .append('g')
      .attr('class', 'col-label')
      .style('cursor', 'pointer')
      .attr('transform', (d) => `translate(${(bandScale(d) ?? 0) + bw / 2},-12)`);

    colEnter.append('rect').attr('class', 'swatch').attr('width', 7).attr('height', 7).attr('rx', 1.5);
    colEnter
      .append('text')
      .style('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .style('font-weight', '600');

    const colMerged = colEnter.merge(colJoin);
    colMerged.on('click', (_event, ticker) => onFocusPeerRef.current(ticker));

    if (shouldAnimate) {
      colMerged
        .transition()
        .duration(300)
        .ease(d3.easeCubicOut)
        .attr('transform', (d) => `translate(${(bandScale(d) ?? 0) + bw / 2},-12)`);
    } else {
      colMerged
        .interrupt()
        .attr('transform', (d) => `translate(${(bandScale(d) ?? 0) + bw / 2},-12)`);
    }

    colMerged
      .select<SVGRectElement>('rect.swatch')
      .attr('fill', (d) => colorByTicker[d] ?? '#64748B')
      .attr('x', -3.5)
      .attr('y', rotateCols ? -4 : -22)
      .style('display', rotateCols ? 'none' : '');

    colMerged
      .select<SVGTextElement>('text')
      .attr('text-anchor', rotateCols ? 'start' : 'middle')
      .attr('transform', rotateCols ? 'rotate(-38)' : null)
      .attr('x', 0)
      .attr('y', rotateCols ? 0 : -2)
      .style('font-size', n <= 8 ? '11px' : '10px')
      .attr('fill', (d) => {
        if (hoveredCell?.colTicker === d) return activeStroke;
        if (focalTicker === d) return labelFocal;
        return labelDefault;
      })
      .text((d) => d);

    // 3. Row Labels (left)
    const rowGroup = root.select<SVGGElement>('g.matrix-row-labels');
    const rowJoin = rowGroup
      .selectAll<SVGGElement, string>('g.row-label')
      .data(orderedTickers, (d) => d);

    rowJoin.exit().remove();

    const rowEnter = rowJoin
      .enter()
      .append('g')
      .attr('class', 'row-label')
      .style('cursor', 'pointer')
      .attr('transform', (d) => `translate(-10,${(bandScale(d) ?? 0) + bw / 2})`);

    rowEnter
      .append('rect')
      .attr('class', 'swatch')
      .attr('width', 8)
      .attr('height', 8)
      .attr('rx', 1.5)
      .attr('y', -4);
    rowEnter
      .append('text')
      .attr('text-anchor', 'end')
      .attr('dominant-baseline', 'central')
      .style('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .style('font-weight', '600');

    const rowMerged = rowEnter.merge(rowJoin);
    rowMerged.on('click', (_event, ticker) => onFocusPeerRef.current(ticker));

    if (shouldAnimate) {
      rowMerged
        .transition()
        .duration(300)
        .ease(d3.easeCubicOut)
        .attr('transform', (d) => `translate(-10,${(bandScale(d) ?? 0) + bw / 2})`);
    } else {
      rowMerged
        .interrupt()
        .attr('transform', (d) => `translate(-10,${(bandScale(d) ?? 0) + bw / 2})`);
    }

    rowMerged
      .select<SVGRectElement>('rect.swatch')
      .attr('x', -8)
      .attr('fill', (d) => colorByTicker[d] ?? '#64748B');

    rowMerged
      .select<SVGTextElement>('text')
      .attr('x', -14)
      .attr('y', 0)
      .style('font-size', n <= 8 ? '11px' : '10px')
      .attr('fill', (d) => {
        if (hoveredCell?.rowTicker === d) return activeStroke;
        if (focalTicker === d) return labelFocal;
        return labelDefault;
      })
      .text((d) => d);
  }, [matrix, orderedTickers, divergingScale, colorByTicker, focalTicker, hoveredCell, isDark]);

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
      {/* Controls Bar: Title + Order Switcher + Lookback Window */}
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
          {/* Ordering Switcher */}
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
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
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

          {/* Lookback Window Switcher */}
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
                    className={`px-2 py-0.5 text-[11px] font-semibold font-mono rounded transition-colors cursor-pointer ${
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

      {/* Main Split: D3 Matrix SVG (left) + Co-Movement Insights (right) */}
      {matrix.hasAnyCorrelation ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          {/* D3 Matrix Canvas */}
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

          {/* Right Summary Cards */}
          <div
            className="lg:col-span-4 p-4 flex flex-col justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40"
            data-testid="price-correlation-insights"
          >
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Basket Co-Movement ({windowKey})
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {matrix.strongestPair && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Most Correlated Pair
                    </div>
                    <div className="flex items-baseline justify-between gap-2 mt-0.5">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {matrix.strongestPair.tickerA} ↔ {matrix.strongestPair.tickerB}
                      </span>
                      <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCorrelationValue(matrix.strongestPair.correlation)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                      {matrix.strongestPair.overlapWeeks} overlapping weeks
                    </div>
                  </div>
                )}

                {matrix.weakestPair && matrix.validPairCount > 1 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Best Diversifier (Least Correlated)
                    </div>
                    <div className="flex items-baseline justify-between gap-2 mt-0.5">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {matrix.weakestPair.tickerA} ↔ {matrix.weakestPair.tickerB}
                      </span>
                      <span
                        className={`font-mono tabular-nums text-sm font-bold ${
                          matrix.weakestPair.correlation < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {formatCorrelationValue(matrix.weakestPair.correlation)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                      {matrix.weakestPair.overlapWeeks} overlapping weeks
                    </div>
                  </div>
                )}

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Basket Average Correlation
                  </div>
                  <div className="flex items-baseline justify-between gap-2 mt-0.5">
                    <span className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-100">
                      {formatCorrelationValue(matrix.avgCorrelation)}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {matrix.validPairCount}/{matrix.totalPairCount} pairs
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Hovered Cell Readout */}
            <div
              className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 min-h-[38px] flex items-center"
              data-testid="d3-correlation-hover-readout"
            >
              {hoveredCell ? (
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {hoveredCell.rowTicker} × {hoveredCell.colTicker}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {getCorrelationCellStyle(hoveredCell.correlation, hoveredCell.isDiagonal).strengthLabel} ·{' '}
                      {hoveredCell.overlapWeeks}w
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 shrink-0">
                    {formatCorrelationValue(hoveredCell.correlation, hoveredCell.isDiagonal)}
                  </span>
                </div>
              ) : (
                <span>Hover any matrix cell to inspect exact correlation, strength, and shared weeks.</span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Insufficient overlapping weekly price history in the {windowKey} window (minimum{' '}
          {MIN_CORRELATION_OVERLAP_WEEKS} shared weekly return observations required per pair).
        </div>
      )}

      {/* Smooth Diverging Gradient Legend Bar */}
      <div
        data-testid="price-correlation-legend"
        className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] text-slate-600 dark:text-slate-400"
      >
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="flex flex-col leading-tight shrink-0">
            <span className="font-mono font-semibold text-rose-700 dark:text-rose-400">-1.0</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">Inverse</span>
          </div>
          <div className="flex-1 flex flex-col items-center gap-0.5">
            <div
              className="w-full h-2.5 rounded-full border border-slate-200 dark:border-slate-700"
              style={{
                background: isDark
                  ? 'linear-gradient(to right, #BE123C 0%, #881337 25%, #1E293B 50%, #065F46 75%, #10B981 100%)'
                  : 'linear-gradient(to right, #DC2626 0%, #FCA5A5 25%, #F1F5F9 50%, #86EFAC 75%, #059669 100%)',
              }}
              aria-hidden="true"
            />
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              0.0 Uncorrelated
            </span>
          </div>
          <div className="flex flex-col leading-tight text-right shrink-0">
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">+1.0</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">Move Together</span>
          </div>
        </div>

        <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
          Click any ticker label or cell to highlight that company
        </span>
      </div>
    </div>
  );
}
