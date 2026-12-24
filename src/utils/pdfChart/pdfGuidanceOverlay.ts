import type { jsPDF } from 'jspdf';
import type { ChartGuidanceMarkerMeta, CompanyPeerData } from '../../types/financial.ts';
import type { AlignedChartRow } from '../valuation.ts';
import { getPeerGuidanceDataKeys } from '../guidance.ts';
import { getPeerColor } from '../formatters.ts';
import { drawVectorPolyline, hexToRgb, verdictRgb } from './pdfChartHelpers.ts';

export function drawChartPaneGuidanceOverlay(params: {
  doc: jsPDF;
  data: AlignedChartRow[];
  guidedTickers: string[];
  visiblePeersWithIdx: { peer: CompanyPeerData; peerIdx: number }[];
  xForIdx: (idx: number) => number;
  yForValue: (val: number, domain: [number, number]) => number;
  getDomainForTicker: (ticker: string) => [number, number];
}) {
  const { doc, data, guidedTickers, visiblePeersWithIdx, xForIdx, yForValue, getDomainForTicker } =
    params;
  const guidedSet = new Set(guidedTickers);
  const n = data.length;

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
