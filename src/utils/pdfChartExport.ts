import { jsPDF } from 'jspdf';
import type { MetricDefinition } from '../types/financial.ts';
import { getMetricDefinition, getMetricDerivationNote } from './valuation.ts';
import { formatFullDate, formatShortDate, getPeerColor } from './formatters.ts';
import {
  getPdfExportFilename,
  hexToRgb,
  sanitizePdfText,
  type PdfChartExportParams,
  type PdfPaneDatasetInput,
} from './pdfChart/pdfChartHelpers.ts';
import { drawChartPaneCard } from './pdfChart/pdfChartPaneRenderer.ts';

export {
  getPdfExportFilename,
  sanitizePdfText,
  type PdfChartExportParams,
  type PdfPaneDatasetInput,
};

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

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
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
