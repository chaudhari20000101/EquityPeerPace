import * as d3 from 'd3';
import type { CorrelationCellData } from '../../utils/priceCorrelationMatrix.ts';

export function pickContrastTextColor(fillHex: string, isDark: boolean): string {
  const rgb = d3.rgb(fillHex);
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  if (luminance > 0.58) {
    return '#0F172A';
  }
  return isDark ? '#F8FAFC' : '#FFFFFF';
}

interface RenderAxisLabelsParams {
  root: d3.Selection<SVGGElement, unknown, null, undefined>;
  orderedTickers: string[];
  bandScale: d3.ScaleBand<string>;
  bw: number;
  rotateCols: boolean;
  shouldAnimate: boolean;
  colorByTicker: Record<string, string>;
  focalTicker: string | null;
  hoveredCell: CorrelationCellData | null;
  activeStroke: string;
  labelFocal: string;
  labelDefault: string;
  onFocusPeer: (ticker: string) => void;
}

export function renderCorrelationAxisLabels({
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
  onFocusPeer,
}: RenderAxisLabelsParams): void {
  const n = orderedTickers.length;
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
  colMerged.on('click', (_event, ticker) => onFocusPeer(ticker));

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
  rowMerged.on('click', (_event, ticker) => onFocusPeer(ticker));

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
}
