import type { jsPDF } from 'jspdf';
import type { CompanyPeerData, MetricDefinition } from '../../types/financial.ts';
import { formatShortDate, getPeerColor } from '../formatters.ts';
import {
  formatAxisTickForPdf,
  hexToRgb,
  sanitizePdfText,
  type PdfPaneDatasetInput,
} from './pdfChartHelpers.ts';

export function drawChartPaneHeaderAndNote(params: {
  doc: jsPDF;
  x: number;
  y: number;
  width: number;
  height: number;
  paneIdx: number;
  metricDef: MetricDefinition;
  derivationNote: string | null;
  hasGuidanceSeries: boolean;
  guidedTickers: string[];
  visibleTickersCount: number;
  fairComparison: boolean;
  useMultiYAxis: boolean;
}): number {
  const {
    doc,
    x,
    y,
    width,
    height,
    paneIdx,
    metricDef,
    derivationNote,
    hasGuidanceSeries,
    guidedTickers,
    visibleTickersCount,
    fairComparison,
    useMultiYAxis,
  } = params;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.28);
  doc.roundedRect(x, y, width, height, 1.8, 1.8, 'FD');

  const headerH = 7.4;
  doc.setFillColor(248, 250, 252);
  doc.rect(x + 0.15, y + 0.15, width - 0.3, headerH, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(x, y + headerH, x + width, y + headerH);

  const idxText = String(paneIdx + 1).padStart(2, '0');
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(idxText, x + 3.2, y + 4.9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(metricDef.label), x + 9.5, y + 4.9);

  const subtitleParts: string[] = [];
  if (hasGuidanceSeries && guidedTickers.length > 0) {
    subtitleParts.push(
      `Guidance (${guidedTickers.length <= 3 ? guidedTickers.join(', ') : `${guidedTickers.length} peers`}): Mid dashed | High/Low dotted`,
    );
  }
  if (fairComparison) {
    subtitleParts.push('0% Indexed');
  } else if (useMultiYAxis) {
    subtitleParts.push('Multi Y-axis (per-peer)');
  } else if (visibleTickersCount === 1) {
    subtitleParts.push('Actual values');
  } else {
    subtitleParts.push('Shared Y-axis');
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(sanitizePdfText(subtitleParts.join(' | ')), x + width - 3.2, y + 4.9, {
    align: 'right',
  });

  let plotTop = y + headerH;
  if (derivationNote) {
    const cleanNote = sanitizePdfText(`How it's derived: ${derivationNote}`);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    const wrapped = doc.splitTextToSize(cleanNote, width - 6.4) as string[];
    const lines = wrapped.slice(0, 2);
    const noteH = lines.length * 3.1 + 2.4;
    doc.setFillColor(255, 251, 235);
    doc.rect(x + 0.15, plotTop, width - 0.3, noteH, 'F');
    doc.setDrawColor(253, 230, 138);
    doc.setLineWidth(0.18);
    doc.line(x, plotTop + noteH, x + width, plotTop + noteH);
    doc.setTextColor(120, 53, 15);
    doc.text(lines, x + 3.2, plotTop + 3.4);
    plotTop += noteH;
  }

  return plotTop;
}

export function drawChartPaneAxesAndGrid(params: {
  doc: jsPDF;
  data: PdfPaneDatasetInput['data'];
  plotX: number;
  plotY: number;
  plotW: number;
  plotH: number;
  xForIdx: (idx: number) => number;
  yForValue: (val: number, domain: [number, number]) => number;
  getDomainForTicker: (ticker: string) => [number, number];
  displayedAxisOrder: string[];
  visiblePeersWithIdx: { peer: CompanyPeerData; peerIdx: number }[];
  sharedDomain: [number, number] | null;
  metricDef: MetricDefinition;
  fairComparison: boolean;
  useMultiYAxis: boolean;
  hasGuidanceSeries: boolean;
  hasForwardGuidance: boolean;
  lastHistoricalDate: string | null;
}): void {
  const {
    doc,
    data,
    plotX,
    plotY,
    plotW,
    plotH,
    xForIdx,
    yForValue,
    getDomainForTicker,
    displayedAxisOrder,
    visiblePeersWithIdx,
    sharedDomain,
    metricDef,
    fairComparison,
    useMultiYAxis,
    hasGuidanceSeries,
    hasForwardGuidance,
    lastHistoricalDate,
  } = params;

  const n = data.length;
  const boundaryIdx =
    hasGuidanceSeries && hasForwardGuidance && lastHistoricalDate
      ? data.findIndex((r) => r.date === lastHistoricalDate)
      : -1;

  if (boundaryIdx >= 0 && boundaryIdx < n - 1) {
    const bx = xForIdx(boundaryIdx);
    doc.setFillColor(239, 246, 255);
    doc.rect(bx, plotY, plotX + plotW - bx, plotH, 'F');
    doc.setDrawColor(59, 130, 246);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.line(bx, plotY, bx, plotY + plotH);
    doc.setLineDashPattern([], 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(37, 99, 235);
    doc.text('Guided ->', Math.min(plotX + plotW - 12, bx + 1.5), plotY + 3.2);
  }

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.16);
  doc.setLineDashPattern([1, 1.2], 0);
  const yTickCount = 4;
  if (!useMultiYAxis) {
    for (let t = 0; t <= yTickCount; t++) {
      const gy = plotY + (t / yTickCount) * plotH;
      doc.line(plotX, gy, plotX + plotW, gy);
    }
  }

  const xTickTarget = Math.min(8, Math.max(2, n));
  const xTickIndices: number[] = [];
  if (n === 1) {
    xTickIndices.push(0);
  } else {
    for (let i = 0; i < xTickTarget; i++) {
      const idx = Math.round((i / (xTickTarget - 1)) * (n - 1));
      if (!xTickIndices.includes(idx)) xTickIndices.push(idx);
    }
  }

  for (const idx of xTickIndices) {
    const gx = xForIdx(idx);
    if (useMultiYAxis) {
      doc.line(gx, plotY, gx, plotY + plotH);
    }
  }
  doc.setLineDashPattern([], 0);

  if (fairComparison && sharedDomain && sharedDomain[0] < 0 && sharedDomain[1] > 0) {
    const zeroY = yForValue(0, sharedDomain);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.24);
    doc.setLineDashPattern([1.5, 1.5], 0);
    doc.line(plotX, zeroY, plotX + plotW, zeroY);
    doc.setLineDashPattern([], 0);
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.24);
  doc.line(plotX, plotY + plotH, plotX + plotW, plotY + plotH);

  doc.setFont('courier', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(100, 116, 139);
  for (let i = 0; i < xTickIndices.length; i++) {
    const idx = xTickIndices[i];
    const gx = xForIdx(idx);
    const label = sanitizePdfText(formatShortDate(data[idx].date));
    const align: 'left' | 'center' | 'right' =
      i === 0 ? 'left' : i === xTickIndices.length - 1 ? 'right' : 'center';
    doc.text(label, gx, plotY + plotH + 3.8, { align });
  }

  if (useMultiYAxis) {
    displayedAxisOrder.forEach((ticker, slotPos) => {
      const peerEntry = visiblePeersWithIdx.find((p) => p.peer.ticker === ticker);
      const colorHex = getPeerColor(peerEntry?.peerIdx ?? 0, false);
      const [r, g, b] = hexToRgb(colorHex);
      const domain = getDomainForTicker(ticker);
      const isRight = slotPos % 2 === 1;
      const tier = Math.floor(slotPos / 2);
      const railX = isRight ? plotX + plotW + tier * 10.5 : plotX - tier * 10.5;

      doc.setDrawColor(r, g, b);
      doc.setLineWidth(0.22);
      doc.line(railX, plotY, railX, plotY + plotH);

      doc.setFont('courier', 'normal');
      doc.setFontSize(6.1);
      doc.setTextColor(r, g, b);
      for (let t = 0; t <= yTickCount; t++) {
        const val = domain[0] + (t / yTickCount) * (domain[1] - domain[0]);
        const ty = yForValue(val, domain);
        const label = sanitizePdfText(formatAxisTickForPdf(val, metricDef.unit, false));
        doc.text(label, isRight ? railX + 1.2 : railX - 1.2, ty + 1, {
          align: isRight ? 'left' : 'right',
        });
      }
    });
  } else if (sharedDomain) {
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    for (let t = 0; t <= yTickCount; t++) {
      const val = sharedDomain[0] + (t / yTickCount) * (sharedDomain[1] - sharedDomain[0]);
      const ty = yForValue(val, sharedDomain);
      const label = sanitizePdfText(formatAxisTickForPdf(val, metricDef.unit, fairComparison));
      doc.text(label, plotX - 1.6, ty + 1, { align: 'right' });
    }
  }
}
