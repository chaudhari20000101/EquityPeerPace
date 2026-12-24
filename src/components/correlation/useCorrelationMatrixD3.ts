import { useEffect, useRef, type RefObject } from 'react';
import * as d3 from 'd3';
import 'd3-transition';
import {
  formatCorrelationValue,
  getCorrelationCellStyle,
  MIN_CORRELATION_OVERLAP_WEEKS,
  type CorrelationCellData,
  type PriceCorrelationMatrixResult,
} from '../../utils/priceCorrelationMatrix.ts';
import { pickContrastTextColor, renderCorrelationAxisLabels } from './correlationD3Labels.ts';

interface UseCorrelationMatrixD3Options {
  svgRef: RefObject<SVGSVGElement | null>;
  matrix: PriceCorrelationMatrixResult;
  orderedTickers: string[];
  divergingScale: d3.ScaleLinear<string, string>;
  colorByTicker: Record<string, string>;
  focalTicker: string | null;
  hoveredCell: CorrelationCellData | null;
  isDark: boolean;
  onHoverCell: (cell: CorrelationCellData | null) => void;
  onFocusPeer: (ticker: string) => void;
}

export function useCorrelationMatrixD3({
  svgRef,
  matrix,
  orderedTickers,
  divergingScale,
  colorByTicker,
  focalTicker,
  hoveredCell,
  isDark,
  onHoverCell,
  onFocusPeer,
}: UseCorrelationMatrixD3Options) {
  const prevOrderKeyRef = useRef<string | null>(null);
  const onFocusPeerRef = useRef(onFocusPeer);

  useEffect(() => {
    onFocusPeerRef.current = onFocusPeer;
  }, [onFocusPeer]);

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
        (d) => `translate(${bandScale(d.colTicker) ?? 0},${bandScale(d.rowTicker) ?? 0})`,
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
      .on('mouseenter', (_event, d) => onHoverCell(d))
      .on('mouseleave', () => onHoverCell(null))
      .on('click', (_event, d) => onFocusPeerRef.current(d.rowTicker));

    if (shouldAnimate) {
      cellMerged
        .transition()
        .duration(300)
        .ease(d3.easeCubicOut)
        .attr(
          'transform',
          (d) => `translate(${bandScale(d.colTicker) ?? 0},${bandScale(d.rowTicker) ?? 0})`,
        );
    } else {
      cellMerged.interrupt().attr(
        'transform',
        (d) => `translate(${bandScale(d.colTicker) ?? 0},${bandScale(d.rowTicker) ?? 0})`,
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
        !d.isDiagonal && d.correlation !== null && Math.abs(d.correlation) >= 0.7 ? '700' : '600',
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

    renderCorrelationAxisLabels({
      root,
      orderedTickers,
      bandScale,
      bw,
      rotateCols,
      shouldAnimate,
      colorByTicker,
      focalTicker,
      hoveredCell,
      activeStroke,
      labelFocal,
      labelDefault,
      onFocusPeer: (ticker) => onFocusPeerRef.current(ticker),
    });
  }, [svgRef, matrix, orderedTickers, divergingScale, colorByTicker, focalTicker, hoveredCell, isDark, onHoverCell]);
}
