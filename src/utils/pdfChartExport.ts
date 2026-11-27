import { jsPDF } from 'jspdf';
import type {
  ChartGuidanceMarkerMeta,
  ChartPaneConfig,
  CompanyPeerData,
  GuidanceVerdict,
  MetricDefinition,
  MetricUnit,
  TimeframeRange,
} from '../types/financial.ts';
import {
  computePeerAxisDomains,
  getMetricDefinition,
  getMetricDerivationNote,
  type AlignedChartRow,
  type TimelineSlot,
  type ZoomWindow,
} from './valuation.ts';
import { getPeerGuidanceDataKeys } from './guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatFullDate,
  formatIndianNumber,
  formatMultiple,
  formatPercent,
  formatShortDate,
  getPeerColor,
} from './formatters.ts';

export interface PdfPaneDatasetInput {
  pane: ChartPaneConfig;
  data: AlignedChartRow[];
  hasGuidanceSeries: boolean;
  guidedTickers: string[];
}

export interface PdfChartExportParams {
  peers: CompanyPeerData[];
  visiblePeersWithIdx: { peer: CompanyPeerData; peerIdx: number }[];
  paneDatasets: PdfPaneDatasetInput[];
  availableMetricOptions: MetricDefinition[];
  timeline: TimelineSlot[];
  zoomWindow: ZoomWindow;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagDays: number;
  showGuidanceOverlay: boolean;
  focalTicker: string | null;
  soloTicker: string | null;
  hiddenTickers: Set<string>;
  lastHistoricalDate: string | null;
  hasForwardGuidance: boolean;
  exportedAt?: Date;
}

/**
 * Sanitizes Unicode punctuation/symbols to clean WinAnsi/ASCII equivalents so
 * jsPDF's built-in Helvetica & Courier vector fonts never render garbled glyphs.
 */
export function sanitizePdfText(text: string): string {
  return text
    .replace(/\u20B9/g, 'Rs.')
    .replace(/\u00F7/g, '/')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2191/g, '+')
    .replace(/\u2193/g, '-')
    .replace(/\u2194/g, '<->')
    .replace(/\u00B7/g, '|')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E]/g, '');
}

export function getPdfExportFilename(tickers: string[], date = new Date()): string {
  const cleanTickers = tickers
    .slice(0, 4)
    .map((t) => t.replace(/[^A-Z0-9_-]/gi, '').toUpperCase())
    .filter(Boolean);
  const tickerPart =
    cleanTickers.length > 0
      ? `${cleanTickers.join('_')}${tickers.length > 4 ? `_plus${tickers.length - 4}` : ''}`
      : 'Charts';
  const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
  return `EquityPeerPace_Charts_${tickerPart}_${isoDate}.pdf`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [30, 64, 175];
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return [30, 64, 175];
  return [r, g, b];
}

function formatAxisTickForPdf(value: number, unit: MetricUnit, fairComparison: boolean): string {
  if (!Number.isFinite(value)) return '';
  if (fairComparison) {
    const sign = value > 0 ? '+' : '';
    return `${sign}${Math.round(value)}%`;
  }
  if (unit === '%') return `${Math.round(value)}%`;
  if (unit === 'x') return `${Math.round(value)}x`;
  if (unit === 'days') return `${Math.round(value)}d`;
  if (unit === 'count') {
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
    return String(Math.round(value));
  }
  if (Math.abs(value) >= 10000) return `${(value / 1000).toFixed(0)}k`;
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`;
  if (Math.abs(value) < 10 && value !== 0 && !Number.isInteger(value)) {
    return value.toFixed(1);
  }
  return String(Math.round(value));
}

function formatLatestValueForPdf(value: number, unit: MetricUnit, fairComparison: boolean): string {
  if (fairComparison) return sanitizePdfText(formatPercent(value, 1, true));
  if (unit === 'INR') return sanitizePdfText(formatCurrencyInr(value, 1));
  if (unit === 'Cr') return sanitizePdfText(formatCrores(value, 0));
  if (unit === '%') return sanitizePdfText(formatPercent(value, 1));
  if (unit === 'days') return `${formatIndianNumber(value, 0)}d`;
  if (unit === 'count') {
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
    if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
    return formatIndianNumber(Math.round(value), 0);
  }
  return sanitizePdfText(formatMultiple(value, 1));
}

function verdictRgb(verdict: GuidanceVerdict): [number, number, number] {
  switch (verdict) {
    case 'beat':
      return [21, 128, 61];
    case 'missed':
      return [220, 38, 38];
    case 'in_range':
    default:
      return [29, 78, 216];
  }
}

function computeSharedDomain(
  rows: AlignedChartRow[],
  tickers: string[],
  guidedTickers: string[],
): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  const guidedSet = new Set(guidedTickers);

  for (const row of rows) {
    for (const ticker of tickers) {
      const v = row[ticker];
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (guidedSet.has(ticker)) {
        const keys = getPeerGuidanceDataKeys(ticker);
        for (const k of [keys.lowKey, keys.midKey, keys.highKey]) {
          const gv = row[k];
          if (typeof gv === 'number' && Number.isFinite(gv)) {
            if (gv < min) min = gv;
            if (gv > max) max = gv;
          }
        }
      }
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
    return [min >= 0 ? Math.max(0, min - pad) : min - pad, max + pad];
  }
  const span = max - min;
  const pad = span * 0.08;
  return [min >= 0 ? Math.max(0, min - pad) : min - pad, max + pad];
}

function drawVectorPolyline(
  doc: jsPDF,
  points: { x: number; y: number }[],
) {
  if (points.length < 2) return;
  for (let i = 1; i < points.length; i++) {
    doc.line(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
  }
}

function drawChartPaneCard(params: {
  doc: jsPDF;
  x: number;
  y: number;
  width: number;
  height: number;
  paneIdx: number;
  dataset: PdfPaneDatasetInput;
  metricDef: MetricDefinition;
  derivationNote: string | null;
  visiblePeersWithIdx: { peer: CompanyPeerData; peerIdx: number }[];
  fairComparison: boolean;
  useMultiYAxis: boolean;
  focalTicker: string | null;
  lastHistoricalDate: string | null;
  hasForwardGuidance: boolean;
}) {
  const {
    doc,
    x,
    y,
    width,
    height,
    paneIdx,
    dataset,
    metricDef,
    derivationNote,
    visiblePeersWithIdx,
    fairComparison,
    useMultiYAxis,
    focalTicker,
    lastHistoricalDate,
    hasForwardGuidance,
  } = params;

  const { pane, data, hasGuidanceSeries, guidedTickers } = dataset;
  const visibleTickers = visiblePeersWithIdx.map(({ peer }) => peer.ticker);

  // Outer card shell
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.28);
  doc.roundedRect(x, y, width, height, 1.8, 1.8, 'FD');

  // Header strip
  const headerH = 7.4;
  doc.setFillColor(248, 250, 252);
  doc.rect(x + 0.15, y + 0.15, width - 0.3, headerH, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(x, y + headerH, x + width, y + headerH);

  // Pane number + metric title
  const idxText = String(paneIdx + 1).padStart(2, '0');
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(idxText, x + 3.2, y + 4.9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(metricDef.label), x + 9.5, y + 4.9);

  // Right-aligned pane subtitle / guidance indicator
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
  } else if (visibleTickers.length === 1) {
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

  // Optional derivation strip for calculated metrics (TTM & Valuation)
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

  // Check if there is any plotted data
  const hasAnyPlottedValue = data.some((row) =>
    visibleTickers.some((t) => {
      const v = row[t];
      return typeof v === 'number' && Number.isFinite(v);
    }),
  );

  if (!hasAnyPlottedValue && !hasGuidanceSeries) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText(
        `No ${metricDef.label} data reported in this timeframe for the visible ${
          visibleTickers.length === 1 ? 'stock' : 'peers'
        }.`,
      ),
      x + width / 2,
      plotTop + (y + height - plotTop) / 2,
      { align: 'center' },
    );
    return;
  }

  // Compute Y-axis rail order (up to 4 visible rails: 2 left, 2 right in Multi Y-Axis mode)
  const displayedAxisOrder: string[] = [];
  if (useMultiYAxis) {
    if (focalTicker && visibleTickers.includes(focalTicker)) {
      displayedAxisOrder.push(focalTicker);
    }
    for (const ticker of visibleTickers) {
      if (!displayedAxisOrder.includes(ticker) && displayedAxisOrder.length < 4) {
        displayedAxisOrder.push(ticker);
      }
    }
  }

  const leftAxisCount = useMultiYAxis ? Math.min(2, Math.ceil(displayedAxisOrder.length / 2)) : 1;
  const rightAxisCount = useMultiYAxis ? Math.floor(displayedAxisOrder.length / 2) : 0;

  const padLeft = leftAxisCount >= 2 ? 22 : 14;
  const padRight = rightAxisCount >= 2 ? 22 : rightAxisCount === 1 ? 14 : 6;
  const padTop = 3.5;
  const padBottom = 8.2;

  const plotX = x + padLeft;
  const plotY = plotTop + padTop;
  const plotW = Math.max(20, width - padLeft - padRight);
  const plotH = Math.max(16, y + height - plotY - padBottom);

  const n = data.length;
  const xForIdx = (idx: number) => (n <= 1 ? plotX + plotW / 2 : plotX + (idx / (n - 1)) * plotW);

  const peerDomains = useMultiYAxis
    ? computePeerAxisDomains(data, visibleTickers, hasGuidanceSeries ? guidedTickers : null)
    : null;
  const sharedDomain = useMultiYAxis
    ? null
    : computeSharedDomain(data, visibleTickers, hasGuidanceSeries ? guidedTickers : []);

  const getDomainForTicker = (ticker: string): [number, number] => {
    if (useMultiYAxis && peerDomains?.[ticker]) {
      return peerDomains[ticker];
    }
    return sharedDomain ?? [0, 1];
  };

  const yForValue = (val: number, domain: [number, number]): number => {
    const [dMin, dMax] = domain;
    const span = dMax - dMin;
    if (span <= 0) return plotY + plotH / 2;
    const ratio = (val - dMin) / span;
    return plotY + plotH - ratio * plotH;
  };

  // Forward guidance zone shading + boundary line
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

  // Gridlines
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

  // X-axis ticks & subtle vertical gridlines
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

  // Zero reference line in Fair Comparison mode
  if (fairComparison && sharedDomain && sharedDomain[0] < 0 && sharedDomain[1] > 0) {
    const zeroY = yForValue(0, sharedDomain);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.24);
    doc.setLineDashPattern([1.5, 1.5], 0);
    doc.line(plotX, zeroY, plotX + plotW, zeroY);
    doc.setLineDashPattern([], 0);
  }

  // Bottom X-axis line + labels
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

  // Y-axis rails & tick labels
  if (useMultiYAxis) {
    displayedAxisOrder.forEach((ticker, slotPos) => {
      const peerEntry = visiblePeersWithIdx.find((p) => p.peer.ticker === ticker);
      const colorHex = getPeerColor(peerEntry?.peerIdx ?? 0, false);
      const [r, g, b] = hexToRgb(colorHex);
      const domain = getDomainForTicker(ticker);
      const isRight = slotPos % 2 === 1;
      const tier = Math.floor(slotPos / 2); // 0 = inner rail, 1 = outer rail
      const railX = isRight
        ? plotX + plotW + tier * 10.5
        : plotX - tier * 10.5;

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

  // Draw Guidance Overlays first (so actual lines sit cleanly on top)
  const guidedSet = new Set(guidedTickers);
  if (hasGuidanceSeries && guidedTickers.length > 0) {
    for (const { peer, peerIdx } of visiblePeersWithIdx) {
      if (!guidedSet.has(peer.ticker)) continue;
      const colorHex = getPeerColor(peerIdx, false);
      const [r, g, b] = hexToRgb(colorHex);
      const domain = getDomainForTicker(peer.ticker);
      const keys = getPeerGuidanceDataKeys(peer.ticker);

      // High & Low dotted lines
      for (const bandKey of [keys.highKey, keys.lowKey]) {
        const seg: { x: number; y: number }[] = [];
        for (let i = 0; i < n; i++) {
          const val = data[i][bandKey];
          if (typeof val === 'number' && Number.isFinite(val)) {
            seg.push({ x: xForIdx(i), y: yForValue(val, domain) });
          }
        }
        if (seg.length >= 2) {
          doc.setDrawColor(r, g, b);
          doc.setLineWidth(0.28);
          doc.setLineDashPattern([0.8, 1.2], 0);
          drawVectorPolyline(doc, seg);
          doc.setLineDashPattern([], 0);
        }
      }

      // Mid dashed line
      const midPts: { x: number; y: number }[] = [];
      for (let i = 0; i < n; i++) {
        const val = data[i][keys.midKey];
        if (typeof val === 'number' && Number.isFinite(val)) {
          midPts.push({ x: xForIdx(i), y: yForValue(val, domain) });
        }
      }
      if (midPts.length >= 2) {
        doc.setDrawColor(r, g, b);
        doc.setLineWidth(0.42);
        doc.setLineDashPattern([2.2, 1.4], 0);
        drawVectorPolyline(doc, midPts);
        doc.setLineDashPattern([], 0);
      }

      // Guidance verdict markers
      for (let i = 0; i < n; i++) {
        const marker: ChartGuidanceMarkerMeta | undefined = data[i].guidMarkers?.[peer.ticker];
        const midVal = data[i][keys.midKey];
        if (!marker || typeof midVal !== 'number' || !Number.isFinite(midVal)) continue;
        const mx = xForIdx(i);
        const my = yForValue(midVal, domain);
        const [vr, vg, vb] = verdictRgb(marker.verdict);
        doc.setFillColor(vr, vg, vb);
        doc.setDrawColor(255, 255, 255);
        doc.setLineWidth(0.25);
        doc.circle(mx, my, 1.05, 'FD');
      }
    }
  }

  // Draw Actual Peer Polylines + Actual Reported Period Dots
  const latestReadouts: { ticker: string; valueText: string; color: [number, number, number] }[] = [];

  for (const { peer, peerIdx } of visiblePeersWithIdx) {
    const colorHex = getPeerColor(peerIdx, false);
    const [r, g, b] = hexToRgb(colorHex);
    const domain = getDomainForTicker(peer.ticker);

    const segments: { x: number; y: number }[][] = [];
    let currentSeg: { x: number; y: number }[] = [];
    let latestVal: number | null = null;

    for (let i = 0; i < n; i++) {
      const val = data[i][peer.ticker];
      if (typeof val === 'number' && Number.isFinite(val)) {
        latestVal = val;
        currentSeg.push({ x: xForIdx(i), y: yForValue(val, domain) });
      } else if (currentSeg.length > 0) {
        segments.push(currentSeg);
        currentSeg = [];
      }
    }
    if (currentSeg.length > 0) segments.push(currentSeg);

    doc.setDrawColor(r, g, b);
    doc.setLineWidth(pane.metric === 'stock_price' ? 0.56 : 0.48);
    for (const seg of segments) {
      if (seg.length === 1) {
        doc.setFillColor(r, g, b);
        doc.circle(seg[0].x, seg[0].y, 0.75, 'F');
      } else {
        drawVectorPolyline(doc, seg);
      }
    }

    // Actual reported dots on fundamental/quarterly panes
    if (metricDef.isStepSeries) {
      for (let i = 0; i < n; i++) {
        if (!data[i].actualDots?.[peer.ticker]) continue;
        const val = data[i][peer.ticker];
        if (typeof val !== 'number' || !Number.isFinite(val)) continue;
        doc.setFillColor(r, g, b);
        doc.setDrawColor(255, 255, 255);
        doc.setLineWidth(0.22);
        doc.circle(xForIdx(i), yForValue(val, domain), 0.78, 'FD');
      }
    }

    if (latestVal !== null) {
      latestReadouts.push({
        ticker: peer.ticker,
        valueText: formatLatestValueForPdf(latestVal, metricDef.unit, fairComparison),
        color: [r, g, b],
      });
    }
  }

  // Compact latest-value readout ribbon at bottom-right inside card footer margin
  if (latestReadouts.length > 0) {
    const shown = latestReadouts.slice(0, 6);
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.2);
    let cursorX = x + 3.2;
    const ribbonY = y + height - 1.5;
    doc.setTextColor(100, 116, 139);
    doc.text('Latest:', cursorX, ribbonY);
    cursorX += 11.2;

    for (const item of shown) {
      const token = sanitizePdfText(`${item.ticker} ${item.valueText}`);
      const tokenW = doc.getTextWidth(token);
      if (cursorX + tokenW > x + width - 3.2) break;
      doc.setTextColor(item.color[0], item.color[1], item.color[2]);
      doc.text(token, cursorX, ribbonY);
      cursorX += tokenW + 4.2;
    }
  }
}

/**
 * Builds a high-resolution vector A4 Landscape PDF document capturing all active chart panes,
 * applied filters (timeframe, active zoom window, Fair Comparison / Multi Y-Axis / Solo / hidden peers,
 * reporting lag), derivation notes, and visible management guidance overlays.
 */
export function buildChartsPdfDocument(params: PdfChartExportParams): jsPDF {
  const {
    peers,
    visiblePeersWithIdx,
    paneDatasets,
    availableMetricOptions,
    timeline,
    zoomWindow,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagDays,
    showGuidanceOverlay,
    focalTicker,
    soloTicker,
    hiddenTickers,
    lastHistoricalDate,
    hasForwardGuidance,
    exportedAt = new Date(),
  } = params;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth(); // 297mm
  const pageH = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 11;
  const marginTop = 9;
  const footerReserve = 8.5;
  const contentW = pageW - marginX * 2;

  const optionByKey = new Map<string, MetricDefinition>(
    availableMetricOptions.map((m) => [m.key, m]),
  );

  const startDate = timeline[zoomWindow.start]?.date ?? '';
  const endDate = timeline[zoomWindow.end]?.date ?? '';
  const visibleWeeks = Math.max(0, zoomWindow.end - zoomWindow.start + 1);
  const isSingleVisible = visiblePeersWithIdx.length === 1;
  const effectiveFairComparison = isSingleVisible ? false : fairComparison;
  const useMultiYAxis = !isSingleVisible && !effectiveFairComparison && multiYAxis;

  const scaleModeLabel = isSingleVisible
    ? soloTicker
      ? `Solo (${soloTicker}) | Actual Values`
      : 'Single Stock | Actual Values'
    : effectiveFairComparison
      ? 'Fair Comparison (0% Indexed)'
      : useMultiYAxis
        ? 'Multi Y-Axis (Per-Peer Scale)'
        : 'Shared Y-Axis (Absolute)';

  const lagLabel = reportingLagDays > 0 ? `+${reportingLagDays}d lag` : '0d lag (quarter-end)';
  const guidedTickersAll = Array.from(
    new Set(paneDatasets.flatMap((d) => d.guidedTickers)),
  );
  const guidanceLabel = showGuidanceOverlay
    ? guidedTickersAll.length > 0
      ? `On (${guidedTickersAll.join(', ')})`
      : 'On (no guidance loaded)'
    : 'Off';

  const hiddenList = peers
    .filter((p) => !soloTicker && hiddenTickers.has(p.ticker))
    .map((p) => p.ticker);

  const generatedStr = exportedAt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  // Page 1 Executive Report Header Banner
  const bannerH = 26;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, marginTop, contentW, 10.5, 1.6, 1.6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('EquityPeerPace', marginX + 4, marginTop + 6.7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Multi-Pane Equity Comparison Report', marginX + 39, marginTop + 6.7);

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    sanitizePdfText(`Generated ${generatedStr} | ${paneDatasets.length} Charts`),
    marginX + contentW - 4,
    marginTop + 6.7,
    { align: 'right' },
  );

  // Filter & Legend Strip beneath dark title bar
  const filterY = marginTop + 12;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.24);
  doc.roundedRect(marginX, filterY, contentW, 14, 1.4, 1.4, 'FD');

  const filterSummary = sanitizePdfText(
    `Window: ${startDate ? formatFullDate(startDate) : '-'} to ${
      endDate ? formatFullDate(endDate) : '-'
    } (${visibleWeeks} wks, ${timeframe.toUpperCase()})  |  Scale: ${scaleModeLabel}  |  Reporting: ${lagLabel}  |  Guidance: ${guidanceLabel}${
      hiddenList.length > 0 ? `  |  Hidden: ${hiddenList.join(', ')}` : ''
    }`,
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(51, 65, 85);
  doc.text(filterSummary, marginX + 3.2, filterY + 4.8, {
    maxWidth: contentW - 6.4,
  });

  // Color-coded visible peer legend inside filter strip
  let legX = marginX + 3.2;
  const legY = filterY + 10.6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text('Peers:', legX, legY);
  legX += 10.5;

  for (const { peer, peerIdx } of visiblePeersWithIdx) {
    const colorHex = getPeerColor(peerIdx, false);
    const [r, g, b] = hexToRgb(colorHex);
    const label = sanitizePdfText(peer.ticker);
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.4);
    const labelW = doc.getTextWidth(label);
    if (legX + 5 + labelW > marginX + contentW - 4) break;

    doc.setDrawColor(r, g, b);
    doc.setLineWidth(0.9);
    doc.line(legX, legY - 1, legX + 3.8, legY - 1);
    doc.setTextColor(15, 23, 42);
    doc.text(label, legX + 4.8, legY);
    legX += 4.8 + labelW + 4.8;
  }

  if (showGuidanceOverlay && guidedTickersAll.length > 0) {
    const keyText = 'Guidance: -- Mid | .. High/Low | Green=Beat Blue=In-Range Red=Missed';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(71, 85, 105);
    doc.text(keyText, marginX + contentW - 3.2, legY, { align: 'right' });
  }

  // Render Chart Panes — 2 per page for crisp high-resolution readability
  const panesPerPage = 2;
  const gapY = 4.5;
  const totalPages = Math.max(1, Math.ceil(paneDatasets.length / panesPerPage));

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    if (pageIdx > 0) {
      doc.addPage('a4', 'landscape');
    }

    const startTop = pageIdx === 0 ? marginTop + bannerH + 3.5 : marginTop;
    const availH = pageH - startTop - footerReserve;
    const slotH = (availH - gapY) / panesPerPage;

    const sliceStart = pageIdx * panesPerPage;
    const slice = paneDatasets.slice(sliceStart, sliceStart + panesPerPage);

    slice.forEach((dataset, localIdx) => {
      const globalIdx = sliceStart + localIdx;
      const cardY = startTop + localIdx * (slotH + gapY);
      const metricDef =
        optionByKey.get(dataset.pane.metric) ?? getMetricDefinition(dataset.pane.metric);
      const derivationNote = getMetricDerivationNote(dataset.pane.metric, reportingLagDays);

      drawChartPaneCard({
        doc,
        x: marginX,
        y: cardY,
        width: contentW,
        height: slotH,
        paneIdx: globalIdx,
        dataset,
        metricDef,
        derivationNote,
        visiblePeersWithIdx,
        fairComparison: effectiveFairComparison,
        useMultiYAxis,
        focalTicker,
        lastHistoricalDate,
        hasForwardGuidance,
      });
    });

    // Crisp page footer on every page
    const footerY = pageH - 4;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.18);
    doc.line(marginX, pageH - 7, marginX + contentW, pageH - 7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    const visibleTickersStr = visiblePeersWithIdx.map(({ peer }) => peer.ticker).join(', ');
    doc.text(
      sanitizePdfText(
        `EquityPeerPace | ${visibleTickersStr} | ${startDate ? formatShortDate(startDate) : ''} - ${
          endDate ? formatShortDate(endDate) : ''
        } | ${scaleModeLabel}`,
      ),
      marginX,
      footerY,
    );
    doc.text(`Page ${pageIdx + 1} of ${totalPages}`, marginX + contentW, footerY, {
      align: 'right',
    });
  }

  return doc;
}

export function exportChartsToPdf(params: PdfChartExportParams): string {
  const doc = buildChartsPdfDocument(params);
  const filename = getPdfExportFilename(
    params.visiblePeersWithIdx.map(({ peer }) => peer.ticker),
    params.exportedAt,
  );
  doc.save(filename);
  return filename;
}
