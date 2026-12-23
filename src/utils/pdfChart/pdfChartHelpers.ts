import type { jsPDF } from 'jspdf';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  GuidanceVerdict,
  MetricDefinition,
  MetricUnit,
  TimeframeRange,
} from '../../types/financial.ts';
import type { AlignedChartRow, TimelineSlot, ZoomWindow } from '../valuation.ts';
import { getPeerGuidanceDataKeys } from '../guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatMultiple,
  formatPercent,
} from '../formatters.ts';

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

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [30, 64, 175];
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return [30, 64, 175];
  return [r, g, b];
}

export function formatAxisTickForPdf(value: number, unit: MetricUnit, fairComparison: boolean): string {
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

export function formatLatestValueForPdf(value: number, unit: MetricUnit, fairComparison: boolean): string {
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

export function verdictRgb(verdict: GuidanceVerdict): [number, number, number] {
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

export function computeSharedDomain(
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

export function drawVectorPolyline(
  doc: jsPDF,
  points: { x: number; y: number }[],
) {
  if (points.length < 2) return;
  for (let i = 1; i < points.length; i++) {
    doc.line(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
  }
}
