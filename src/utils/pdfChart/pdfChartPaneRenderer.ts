import type { jsPDF } from 'jspdf';
import type {
  ChartGuidanceMarkerMeta,
  CompanyPeerData,
  MetricDefinition,
} from '../../types/financial.ts';
import { computePeerAxisDomains } from '../valuation.ts';
import { getPeerGuidanceDataKeys } from '../guidance.ts';
import { getPeerColor } from '../formatters.ts';
import {
  computeSharedDomain,
  drawVectorPolyline,
  formatLatestValueForPdf,
  hexToRgb,
  sanitizePdfText,
  verdictRgb,
  type PdfPaneDatasetInput,
} from './pdfChartHelpers.ts';
import {
  drawChartPaneAxesAndGrid,
  drawChartPaneHeaderAndNote,
} from './pdfChartPaneLayout.ts';

export function drawChartPaneCard(params: {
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

  const plotTop = drawChartPaneHeaderAndNote({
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
    visibleTickersCount: visibleTickers.length,
    fairComparison,
    useMultiYAxis,
  });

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

  drawChartPaneAxesAndGrid({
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
  });

  const guidedSet = new Set(guidedTickers);
  if (hasGuidanceSeries && guidedTickers.length > 0) {
    for (const { peer, peerIdx } of visiblePeersWithIdx) {
      if (!guidedSet.has(peer.ticker)) continue;
      const colorHex = getPeerColor(peerIdx, false);
      const [r, g, b] = hexToRgb(colorHex);
      const domain = getDomainForTicker(peer.ticker);
      const keys = getPeerGuidanceDataKeys(peer.ticker);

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
