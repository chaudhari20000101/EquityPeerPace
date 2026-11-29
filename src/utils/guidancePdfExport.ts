import { jsPDF } from 'jspdf';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  GuidanceDriverSector,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceRevisionDirection,
  GuidanceValueType,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  computeGuidanceCredibility,
  evaluateEntryPromiseVsDelivery,
  formatSpeakerAttribution,
  getGuidanceMetricLabel,
  getGuidanceMetricShortLabel,
  getGuidanceSourceLabel,
  isLowerBetterMetric,
  recomputeRevisionDirections,
} from './guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatPercent,
} from './formatters.ts';
import { sanitizePdfText } from './pdfChartExport.ts';

export interface GuidancePdfExportParams {
  peer: CompanyPeerData;
  guidance: ManagementGuidance | null;
  credibility?: GuidanceCredibilitySummary | null;
  archivedSnapshots?: GuidanceArchiveSnapshot[];
  exportedAt?: Date;
}

const SECTOR_LABELS: Record<GuidanceDriverSector, string> = {
  retail: 'Retail',
  manufacturing: 'Mfg / Chem / EMS',
  it_banks: 'IT / Banks',
  general: 'General',
};

export function getGuidancePdfFilename(ticker: string, date = new Date()): string {
  const cleanTicker = ticker.replace(/[^A-Z0-9_-]/gi, '').toUpperCase() || 'COMPANY';
  const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
  return `EquityPeerPace_Guidance_${cleanTicker}_${isoDate}.pdf`;
}

function pdfText(text: string | null | undefined): string {
  if (!text) return '';
  return sanitizePdfText(text);
}

function formatRangeValPdf(val: number, valueType: GuidanceValueType): string {
  if (!Number.isFinite(val)) return '-';
  if (valueType === 'growth_pct') return pdfText(formatPercent(val, 1, true));
  if (valueType === 'margin_pct') return pdfText(formatPercent(val, 1));
  if (valueType === 'eps_inr') return pdfText(formatCurrencyInr(val, 1));
  if (valueType === 'days') return pdfText(`${formatIndianNumber(val, 0)} d`);
  return pdfText(formatCrores(val, 0));
}

function formatRangeTripletPdf(
  low: number,
  mid: number,
  high: number,
  valueType: GuidanceValueType,
): string {
  return `${formatRangeValPdf(low, valueType)} / ${formatRangeValPdf(mid, valueType)} / ${formatRangeValPdf(
    high,
    valueType,
  )}`;
}

function formatActualValPdf(val: number, metric: GuidanceMetric): string {
  if (!Number.isFinite(val)) return '-';
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return pdfText(formatPercent(val, 1));
  }
  if (metric === 'eps') return pdfText(formatCurrencyInr(val, 1));
  if (metric === 'inventory_days') return pdfText(`${formatIndianNumber(val, 0)} d`);
  return pdfText(formatCrores(val, 0));
}

function formatIsoTimestamp(iso: string | null | undefined): string {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return pdfText(iso);
  const d = new Date(ms);
  return pdfText(
    d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }) + ' IST',
  );
}

function formatShortDateOnly(iso: string | null | undefined): string {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return pdfText(iso);
  const d = new Date(ms);
  return pdfText(
    d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }),
  );
}

function getDirectionStyle(
  dir: GuidanceRevisionDirection,
  metric: GuidanceMetric = 'sales',
): { label: string; rgb: [number, number, number] } {
  const lowerBetter = isLowerBetterMetric(metric);
  switch (dir) {
    case 'raised':
      return {
        label: '+ Raised',
        rgb: lowerBetter ? [185, 28, 28] : [4, 120, 87],
      };
    case 'lowered':
      return {
        label: '- Lowered',
        rgb: lowerBetter ? [4, 120, 87] : [185, 28, 28],
      };
    case 'narrowed':
      return { label: '<> Narrowed', rgb: [29, 78, 216] };
    case 'widened':
      return { label: '<> Widened', rgb: [180, 83, 9] };
    case 'reiterated':
      return { label: '-> Reiterated', rgb: [71, 85, 105] };
    default:
      return { label: '* Initial', rgb: [100, 116, 139] };
  }
}

function getVerdictStyle(verdict: string): { label: string; rgb: [number, number, number] } {
  switch (verdict) {
    case 'beat':
      return { label: 'Beat', rgb: [4, 120, 87] };
    case 'in_range':
      return { label: 'In-Range', rgb: [29, 78, 216] };
    case 'missed':
      return { label: 'Missed', rgb: [185, 28, 28] };
    default:
      return { label: 'Forward', rgb: [71, 85, 105] };
  }
}

function getOriginLabel(origin?: string): string {
  if (origin === 'manual') return 'Manual';
  if (origin === 'document') return 'Doc';
  return 'AI';
}

export function buildGuidancePdfDocument(params: GuidancePdfExportParams): jsPDF {
  const {
    peer,
    guidance,
    credibility: providedCredibility,
    archivedSnapshots = [],
    exportedAt = new Date(),
  } = params;

  const credibility =
    providedCredibility ?? computeGuidanceCredibility(peer, guidance);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 12;
  const marginTop = 12;
  const footerReserve = 12;
  const maxY = pageH - footerReserve;
  const contentW = pageW - marginX * 2; // 186mm

  const tickerClean = pdfText(peer.ticker);
  const companyClean = pdfText(peer.companyName || peer.ticker);
  const generatedStr = pdfText(
    exportedAt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }) + ' IST',
  );

  let cursorY = marginTop;

  const drawContinuationHeader = (): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      pdfText(`EquityPeerPace | ${tickerClean} - Management Guidance & Revision Report`),
      marginX,
      marginTop + 3.5,
    );

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfText(`Generated ${generatedStr}`), marginX + contentW, marginTop + 3.5, {
      align: 'right',
    });

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, marginTop + 5.5, marginX + contentW, marginTop + 5.5);
    return marginTop + 10;
  };

  const addNewPage = (): number => {
    doc.addPage('a4', 'portrait');
    cursorY = drawContinuationHeader();
    return cursorY;
  };

  const ensureSpace = (neededHeight: number, onNewPage?: () => void): void => {
    if (cursorY + neededHeight > maxY) {
      addNewPage();
      if (onNewPage) onNewPage();
    }
  };

  const drawSectionHeading = (title: string, subtitle?: string): void => {
    ensureSpace(14);
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(marginX, cursorY, contentW, 7.2, 1.1, 1.1, 'F');
    doc.setFillColor(29, 78, 216);
    doc.rect(marginX, cursorY, 1.6, 7.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(title), marginX + 4, cursorY + 4.9);

    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(71, 85, 105);
      doc.text(pdfText(subtitle), marginX + contentW - 3, cursorY + 4.9, { align: 'right' });
    }
    cursorY += 10;
  };

  // =========================================================================
  // PAGE 1 EXECUTIVE BANNER
  // =========================================================================
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, cursorY, contentW, 14, 1.6, 1.6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(255, 255, 255);
  doc.text('EquityPeerPace', marginX + 4.5, cursorY + 6.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(148, 163, 184);
  doc.text('Management Guidance & Revision History Report', marginX + 4.5, cursorY + 10.9);

  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(tickerClean, marginX + contentW - 4.5, cursorY + 6.2, { align: 'right' });

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(203, 213, 225);
  doc.text(pdfText(`Generated ${generatedStr}`), marginX + contentW - 4.5, cursorY + 10.9, {
    align: 'right',
  });

  cursorY += 16.5;

  // Company Metadata Box
  const horizonText = guidance?.horizonLabel ? pdfText(guidance.horizonLabel) : 'No horizon set';
  const extractedText = guidance?.extractedAt ? formatIsoTimestamp(guidance.extractedAt) : '-';
  const aiFetchedText = guidance?.aiFetchedAt ? formatIsoTimestamp(guidance.aiFetchedAt) : '-';
  const sourceSummaryText = guidance?.sourceSummary
    ? pdfText(guidance.sourceSummary)
    : 'No guidance source summary available yet.';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const sourceLines = doc.splitTextToSize(
    `Source Summary: ${sourceSummaryText}`,
    contentW - 7,
  ) as string[];
  const metaH = 12 + sourceLines.length * 3.4;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, cursorY, contentW, metaH, 1.3, 1.3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${companyClean} (${tickerClean})`, marginX + 3.5, cursorY + 5.2);

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(51, 65, 85);
  doc.text(
    pdfText(`Horizon: ${horizonText} | Updated: ${extractedText} | Last AI: ${aiFetchedText}`),
    marginX + 3.5,
    cursorY + 9.5,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(sourceLines, marginX + 3.5, cursorY + 13.5);

  cursorY += metaH + 4;

  // =========================================================================
  // SECTION 1: CREDIBILITY & DELIVERY EXECUTIVE KPI CARDS
  // =========================================================================
  drawSectionHeading('1. Executive Credibility & Coverage Summary');

  const entries = guidance?.entries ?? [];
  const drivers = guidance?.drivers ?? [];
  const statements = guidance?.statements ?? [];
  const sources = guidance?.sources ?? [];
  const totalRevisionsCount = entries.reduce((sum, e) => sum + e.revisions.length, 0);

  const hitRateValue =
    credibility.evaluatedCount > 0
      ? `${credibility.beatCount + credibility.inRangeCount}/${credibility.evaluatedCount} (${
          credibility.hitRatePct ?? 0
        }%)`
      : 'Unrated';
  const hitRateSub =
    credibility.evaluatedCount > 0
      ? `${credibility.beatCount} Beat | ${credibility.inRangeCount} In-Range | ${credibility.missedCount} Miss`
      : 'No historical actuals matched';

  const trendLabel =
    credibility.netRevisionTrend === 'raised'
      ? '+ Net Raised'
      : credibility.netRevisionTrend === 'lowered'
        ? '- Net Lowered'
        : credibility.netRevisionTrend === 'steady'
          ? '-> Steady'
          : 'No Trend';

  const cardGap = 3;
  const cardW = (contentW - cardGap * 3) / 4;
  const cardH = 16.5;
  const kpis: { title: string; value: string; sub: string; rgb: [number, number, number] }[] = [
    {
      title: 'MANAGEMENT STYLE',
      value: credibility.managementStyle,
      sub: credibility.evaluatedCount > 0 ? 'Promise vs. delivery tier' : 'Awaiting evaluated quarters',
      rgb:
        credibility.managementStyle === 'Conservative'
          ? [4, 120, 87]
          : credibility.managementStyle === 'Accurate'
            ? [29, 78, 216]
            : credibility.managementStyle === 'Aggressive'
              ? [185, 28, 28]
              : [51, 65, 85],
    },
    {
      title: 'DELIVERY HIT-RATE',
      value: hitRateValue,
      sub: hitRateSub,
      rgb: [15, 23, 42],
    },
    {
      title: 'REVISION MOMENTUM',
      value: trendLabel,
      sub: `${totalRevisionsCount} logged ${totalRevisionsCount === 1 ? 'revision' : 'revisions'}`,
      rgb:
        credibility.netRevisionTrend === 'raised'
          ? [4, 120, 87]
          : credibility.netRevisionTrend === 'lowered'
            ? [185, 28, 28]
            : [51, 65, 85],
    },
    {
      title: 'COVERAGE & ARCHIVES',
      value: `${entries.length} Ranges | ${archivedSnapshots.length} AI Snaps`,
      sub: `${drivers.length} Drivers | ${sources.length} Sources`,
      rgb: [15, 23, 42],
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (cardW + cardGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.24);
    doc.roundedRect(x, cursorY, cardW, cardH, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfText(kpi.title), x + 2.5, cursorY + 4.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(kpi.rgb[0], kpi.rgb[1], kpi.rgb[2]);
    doc.text(pdfText(kpi.value), x + 2.5, cursorY + 9.6, { maxWidth: cardW - 5 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfText(kpi.sub), x + 2.5, cursorY + 13.8, { maxWidth: cardW - 5 });
  });

  cursorY += cardH + 6;

  // =========================================================================
  // SECTION 2: CURRENT GUIDANCE TARGETS & PROMISE VS. DELIVERY LEDGER
  // =========================================================================
  const sortedEntries = [...entries].sort(
    (a, b) =>
      a.periodEndDate.localeCompare(b.periodEndDate) ||
      a.metric.localeCompare(b.metric),
  );

  drawSectionHeading(
    '2. Current Guidance Targets & Actual vs. Promise Ledger',
    `${sortedEntries.length} ${sortedEntries.length === 1 ? 'target' : 'targets'}`,
  );

  if (sortedEntries.length === 0) {
    ensureSpace(12);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, cursorY, contentW, 10, 1.1, 1.1, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfText(`No current guidance target ranges have been captured for ${tickerClean}.`),
      marginX + 3.5,
      cursorY + 6.2,
    );
    cursorY += 14;
  } else {
    const colWidths = {
      period: 30,
      metric: 28,
      range: 40,
      actual: 20,
      verdict: 22,
      attribution: 46,
    };

    const drawTargetsHeader = () => {
      doc.setFillColor(226, 232, 240);
      doc.rect(marginX, cursorY, contentW, 6.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(30, 41, 59);

      let x = marginX + 2;
      doc.text('PERIOD & BASIS', x, cursorY + 4.2);
      x += colWidths.period;
      doc.text('PARAMETER', x, cursorY + 4.2);
      x += colWidths.metric;
      doc.text('LOW / MID / HIGH', x + colWidths.range - 2, cursorY + 4.2, { align: 'right' });
      x += colWidths.range;
      doc.text('ACTUAL', x + colWidths.actual - 2, cursorY + 4.2, { align: 'right' });
      x += colWidths.actual;
      doc.text('VERDICT', x + 1, cursorY + 4.2);
      x += colWidths.verdict;
      doc.text('LATEST REV & PHRASING', x, cursorY + 4.2);
      cursorY += 6.2;
    };

    ensureSpace(14);
    drawTargetsHeader();

    sortedEntries.forEach((entry, idx) => {
      const evalRes = evaluateEntryPromiseVsDelivery(peer, entry, entries);
      const orderedRevs = recomputeRevisionDirections(entry.revisions);
      const latestRev = orderedRevs[orderedRevs.length - 1] ?? null;
      const vStyle = getVerdictStyle(evalRes.verdict);
      const dStyle = getDirectionStyle(latestRev?.direction ?? 'initial', entry.metric);

      const basisLabel = entry.guidanceBasis === 'estimated' ? 'Estimated' : 'Direct';
      const originLabel = getOriginLabel(entry.origin);
      const horizonKind = entry.isHistorical ? 'Hist' : 'Fwd';
      const periodLine1 = pdfText(entry.periodLabel);
      const periodLine2 = pdfText(`${horizonKind} | ${entry.frequency} | ${basisLabel} | ${originLabel}`);

      const metricLines = doc.splitTextToSize(
        pdfText(getGuidanceMetricLabel(entry.metric)),
        colWidths.metric - 2.5,
      ) as string[];

      const rangeText = formatRangeTripletPdf(
        entry.currentRange.low,
        entry.currentRange.mid,
        entry.currentRange.high,
        entry.valueType,
      );
      const rangeLines = doc.splitTextToSize(rangeText, colWidths.range - 3) as string[];

      const actualText =
        evalRes.actual !== null ? formatActualValPdf(evalRes.actual, entry.metric) : '-';

      const varianceStr =
        evalRes.variancePct !== null
          ? pdfText(formatPercent(evalRes.variancePct, 1, true))
          : '';

      const attrParts: string[] = [];
      if (latestRev) {
        const spk = formatSpeakerAttribution(
          latestRev.speaker,
          latestRev.speakerName,
          latestRev.speakerDesignation,
        );
        attrParts.push(
          pdfText(
            `${dStyle.label} (${latestRev.asOfQuarter}${orderedRevs.length > 1 ? `, ${orderedRevs.length} revs` : ''})`,
          ),
        );
        attrParts.push(pdfText(`${spk} | ${getGuidanceSourceLabel(latestRev.sourceType)}`));
      } else {
        attrParts.push('No revision snapshots logged');
      }
      if (entry.currentRange.rawPhrase) {
        attrParts.push(pdfText(`"${entry.currentRange.rawPhrase}"`));
      }
      if (entry.derivationBasis) {
        attrParts.push(pdfText(`Basis: ${entry.derivationBasis}`));
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      const attrLines = doc.splitTextToSize(
        attrParts.join(' | '),
        colWidths.attribution - 3,
      ) as string[];

      const rowLineCount = Math.max(2, metricLines.length, rangeLines.length, attrLines.length);
      const rowH = Math.max(9.5, rowLineCount * 3.2 + 3.2);

      ensureSpace(rowH, drawTargetsHeader);

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, cursorY, contentW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.18);
      doc.line(marginX, cursorY + rowH, marginX + contentW, cursorY + rowH);

      let x = marginX + 2;
      const topPad = cursorY + 3.8;

      // Period
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(15, 23, 42);
      doc.text(periodLine1, x, topPad);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(periodLine2, x, topPad + 3.3, { maxWidth: colWidths.period - 2.5 });
      x += colWidths.period;

      // Parameter
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(30, 41, 59);
      doc.text(metricLines, x, topPad);
      x += colWidths.metric;

      // Low / Mid / High
      doc.setFont('courier', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      doc.text(rangeLines, x + colWidths.range - 2, topPad, { align: 'right' });
      x += colWidths.range;

      // Actual
      doc.setFont('courier', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(15, 23, 42);
      doc.text(actualText, x + colWidths.actual - 2, topPad, { align: 'right' });
      x += colWidths.actual;

      // Verdict
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(vStyle.rgb[0], vStyle.rgb[1], vStyle.rgb[2]);
      doc.text(vStyle.label, x + 1, topPad);
      if (varianceStr) {
        doc.setFont('courier', 'normal');
        doc.setFontSize(6.3);
        doc.setTextColor(100, 116, 139);
        doc.text(varianceStr, x + 1, topPad + 3.3);
      }
      x += colWidths.verdict;

      // Attribution & phrasing
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(51, 65, 85);
      doc.text(attrLines, x, topPad);

      cursorY += rowH;
    });

    cursorY += 5;
  }

  // =========================================================================
  // SECTION 3: FULL CHRONOLOGICAL REVISION HISTORY PER PERIOD
  // =========================================================================
  const entriesWithRevisions = sortedEntries.filter((e) => e.revisions.length > 0);
  drawSectionHeading(
    '3. Full Chronological Revision History (Quarter-by-Quarter Audit Trail)',
    `${totalRevisionsCount} ${totalRevisionsCount === 1 ? 'snapshot' : 'snapshots'} across ${
      entriesWithRevisions.length
    } ${entriesWithRevisions.length === 1 ? 'target' : 'targets'}`,
  );

  if (entriesWithRevisions.length === 0) {
    ensureSpace(12);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, cursorY, contentW, 10, 1.1, 1.1, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'No quarter-by-quarter revision snapshots have been logged for active targets.',
      marginX + 3.5,
      cursorY + 6.2,
    );
    cursorY += 14;
  } else {
    const revCols = {
      quarter: 27,
      direction: 23,
      range: 38,
      source: 44,
      quote: 54,
    };

    const drawRevisionTableCols = (entryHeaderLabel: string) => {
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.rect(marginX, cursorY, contentW, 6, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfText(entryHeaderLabel), marginX + 2.5, cursorY + 4.1);
      cursorY += 6;

      doc.setFillColor(226, 232, 240);
      doc.rect(marginX, cursorY, contentW, 5.4, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.setTextColor(51, 65, 85);

      let rx = marginX + 2;
      doc.text('QUARTER / DATE', rx, cursorY + 3.8);
      rx += revCols.quarter;
      doc.text('DIRECTION', rx, cursorY + 3.8);
      rx += revCols.direction;
      doc.text('GUIDED L / M / H', rx, cursorY + 3.8);
      rx += revCols.range;
      doc.text('SPEAKER & SOURCE', rx, cursorY + 3.8);
      rx += revCols.source;
      doc.text('VERBATIM QUOTE / NOTES', rx, cursorY + 3.8);
      cursorY += 5.4;
    };

    for (const entry of entriesWithRevisions) {
      const orderedRevs = recomputeRevisionDirections(entry.revisions);
      const entryLabel = `${entry.periodLabel} | ${getGuidanceMetricLabel(entry.metric)} (${
        entry.frequency
      }) | Current: ${formatRangeTripletPdf(
        entry.currentRange.low,
        entry.currentRange.mid,
        entry.currentRange.high,
        entry.valueType,
      )} | ${orderedRevs.length} ${orderedRevs.length === 1 ? 'Revision' : 'Revisions'}`;

      ensureSpace(22);
      drawRevisionTableCols(entryLabel);

      orderedRevs.forEach((rev, rIdx) => {
        const dStyle = getDirectionStyle(rev.direction, entry.metric);
        const speakerStr = formatSpeakerAttribution(
          rev.speaker,
          rev.speakerName,
          rev.speakerDesignation,
        );
        const srcText = `${speakerStr} | ${getGuidanceSourceLabel(rev.sourceType)}${
          rev.sourceTitle ? ` - ${rev.sourceTitle}` : ''
        }`;
        const revRangeStr = `${formatRangeTripletPdf(
          rev.low,
          rev.mid,
          rev.high,
          entry.valueType,
        )}${rev.rawPhrase ? `\n"${rev.rawPhrase}"` : ''}`;

        const quoteParts: string[] = [];
        if (rev.quote) quoteParts.push(`"${rev.quote}"`);
        if (rev.derivationBasis) quoteParts.push(`Basis: ${rev.derivationBasis}`);
        const quoteStr = quoteParts.length > 0 ? quoteParts.join(' | ') : '-';

        doc.setFont('courier', 'normal');
        doc.setFontSize(6.5);
        const rangeLines = doc.splitTextToSize(pdfText(revRangeStr), revCols.range - 2.5) as string[];

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        const sourceLines = doc.splitTextToSize(pdfText(srcText), revCols.source - 2.5) as string[];
        const quoteLines = doc.splitTextToSize(pdfText(quoteStr), revCols.quote - 3) as string[];

        const lineCount = Math.max(2, rangeLines.length, sourceLines.length, quoteLines.length);
        const rowH = Math.max(9, lineCount * 3.1 + 3);

        ensureSpace(rowH, () => drawRevisionTableCols(`${entryLabel} (cont.)`));

        if (rIdx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(marginX, cursorY, contentW, rowH, 'F');
        }
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.16);
        doc.line(marginX, cursorY + rowH, marginX + contentW, cursorY + rowH);

        let rx = marginX + 2;
        const topY = cursorY + 3.6;

        // Quarter & date
        doc.setFont('courier', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(15, 23, 42);
        doc.text(pdfText(rev.asOfQuarter || '-'), rx, topY);
        doc.setFont('courier', 'normal');
        doc.setFontSize(6.1);
        doc.setTextColor(100, 116, 139);
        doc.text(formatShortDateOnly(rev.reportedDate), rx, topY + 3.2);
        rx += revCols.quarter;

        // Direction
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(dStyle.rgb[0], dStyle.rgb[1], dStyle.rgb[2]);
        doc.text(dStyle.label, rx, topY);
        rx += revCols.direction;

        // Range
        doc.setFont('courier', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(15, 23, 42);
        doc.text(rangeLines, rx, topY);
        rx += revCols.range;

        // Speaker & source
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(51, 65, 85);
        doc.text(sourceLines, rx, topY);
        rx += revCols.source;

        // Verbatim quote
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.4);
        doc.setTextColor(30, 41, 59);
        doc.text(quoteLines, rx, topY);

        cursorY += rowH;
      });

      cursorY += 3.5;
    }

    cursorY += 2.5;
  }

  // =========================================================================
  // SECTION 4: OPERATIONAL UNIT DRIVERS & ATTRIBUTION
  // =========================================================================
  if (drivers.length > 0) {
    drawSectionHeading(
      '4. Operational Unit Drivers & Bottom-Up Attribution',
      `${drivers.length} ${drivers.length === 1 ? 'driver' : 'drivers'}`,
    );

    const drvCols = {
      driver: 40,
      range: 34,
      metrics: 28,
      logic: 48,
      source: 36,
    };

    const drawDriversHeader = () => {
      doc.setFillColor(226, 232, 240);
      doc.rect(marginX, cursorY, contentW, 5.6, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(30, 41, 59);
      let dx = marginX + 2;
      doc.text('DRIVER & SECTOR', dx, cursorY + 3.9);
      dx += drvCols.driver;
      doc.text('GUIDED TARGET', dx, cursorY + 3.9);
      dx += drvCols.range;
      doc.text('IMPACTS', dx, cursorY + 3.9);
      dx += drvCols.metrics;
      doc.text('DERIVATION LOGIC', dx, cursorY + 3.9);
      dx += drvCols.logic;
      doc.text('ATTRIBUTION', dx, cursorY + 3.9);
      cursorY += 5.6;
    };

    ensureSpace(14);
    drawDriversHeader();

    drivers.forEach((drv, dIdx) => {
      const sectorLbl = SECTOR_LABELS[drv.sectorType] ?? drv.sectorType;
      const driverTitleLines = doc.splitTextToSize(
        pdfText(`${drv.driverName} (${sectorLbl})`),
        drvCols.driver - 2.5,
      ) as string[];
      const targetLines = doc.splitTextToSize(
        pdfText(drv.guidedRangeText || '-'),
        drvCols.range - 2.5,
      ) as string[];
      const impactText = drv.targetMetrics.map((m) => getGuidanceMetricShortLabel(m)).join(', ');
      const impactLines = doc.splitTextToSize(
        pdfText(impactText || '-'),
        drvCols.metrics - 2.5,
      ) as string[];
      const logicLines = doc.splitTextToSize(
        pdfText(drv.derivationNote || '-'),
        drvCols.logic - 2.5,
      ) as string[];
      const spk = formatSpeakerAttribution(
        drv.speaker,
        drv.speakerName,
        drv.speakerDesignation,
      );
      const attrText = `${spk} | ${getGuidanceSourceLabel(drv.sourceType)}${
        drv.sourceDate ? ` (${formatShortDateOnly(drv.sourceDate)})` : ''
      }${drv.sourceTitle ? ` - ${drv.sourceTitle}` : ''}`;
      const attrLines = doc.splitTextToSize(pdfText(attrText), drvCols.source - 3) as string[];

      const lineCount = Math.max(
        2,
        driverTitleLines.length,
        targetLines.length,
        impactLines.length,
        logicLines.length,
        attrLines.length,
      );
      const rowH = Math.max(9, lineCount * 3.1 + 3);

      ensureSpace(rowH, drawDriversHeader);

      if (dIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, cursorY, contentW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.16);
      doc.line(marginX, cursorY + rowH, marginX + contentW, cursorY + rowH);

      let dx = marginX + 2;
      const topY = cursorY + 3.6;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(15, 23, 42);
      doc.text(driverTitleLines, dx, topY);
      dx += drvCols.driver;

      doc.setFont('courier', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(29, 78, 216);
      doc.text(targetLines, dx, topY);
      dx += drvCols.range;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(51, 65, 85);
      doc.text(impactLines, dx, topY);
      dx += drvCols.metrics;

      doc.text(logicLines, dx, topY);
      dx += drvCols.logic;

      doc.text(attrLines, dx, topY);

      cursorY += rowH;
    });

    cursorY += 5;
  }

  // =========================================================================
  // SECTION 5: ARCHIVED HISTORICAL AI GUIDANCE SNAPSHOTS
  // =========================================================================
  const sectionNumSnapshots = drivers.length > 0 ? 5 : 4;
  drawSectionHeading(
    `${sectionNumSnapshots}. Archived Historical AI Guidance Snapshots`,
    `${archivedSnapshots.length} archived ${archivedSnapshots.length === 1 ? 'snapshot' : 'snapshots'}`,
  );

  if (archivedSnapshots.length === 0) {
    ensureSpace(13);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, cursorY, contentW, 11, 1.1, 1.1, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfText(
        `No prior AI snapshots are archived yet for ${tickerClean}. Whenever an AI refetch replaces AI entries, the previous AI snapshot is saved here automatically.`,
      ),
      marginX + 3.5,
      cursorY + 4.8,
      { maxWidth: contentW - 7 },
    );
    cursorY += 15;
  } else {
    const snapCols = {
      period: 28,
      metric: 28,
      range: 42,
      revs: 18,
      quote: 70,
    };

    const drawSnapTableHeader = () => {
      doc.setFillColor(226, 232, 240);
      doc.rect(marginX, cursorY, contentW, 5.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.3);
      doc.setTextColor(51, 65, 85);
      let sx = marginX + 2;
      doc.text('PERIOD', sx, cursorY + 3.6);
      sx += snapCols.period;
      doc.text('METRIC', sx, cursorY + 3.6);
      sx += snapCols.metric;
      doc.text('ARCHIVED L / M / H', sx, cursorY + 3.6);
      sx += snapCols.range;
      doc.text('REVS', sx, cursorY + 3.6);
      sx += snapCols.revs;
      doc.text('PHRASE / LATEST SNAPSHOT QUOTE', sx, cursorY + 3.6);
      cursorY += 5.2;
    };

    archivedSnapshots.forEach((snap, sIdx) => {
      const snapSummaryLines = snap.sourceSummary
        ? (doc.splitTextToSize(
            pdfText(`Summary: ${snap.sourceSummary}`),
            contentW - 6,
          ) as string[])
        : [];
      const snapHeaderH = 10.5 + snapSummaryLines.length * 3.2;

      ensureSpace(snapHeaderH + 10);

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.22);
      doc.roundedRect(marginX, cursorY, contentW, snapHeaderH, 1.1, 1.1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(
        pdfText(
          `Snapshot #${sIdx + 1} | Archived ${formatIsoTimestamp(snap.archivedAt)}`,
        ),
        marginX + 3,
        cursorY + 4.4,
      );

      doc.setFont('courier', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(71, 85, 105);
      doc.text(
        pdfText(
          `AI Fetched: ${formatIsoTimestamp(snap.aiFetchedAt)} | Horizon: ${
            snap.horizonLabel || '-'
          } | Reason: ${snap.reason || 'ai_refetch'} | ${snap.entryCount} entries`,
        ),
        marginX + 3,
        cursorY + 8.4,
      );

      if (snapSummaryLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(snapSummaryLines, marginX + 3, cursorY + 12);
      }

      cursorY += snapHeaderH + 1;

      const snapEntries: GuidancePeriodEntry[] = [...(snap.entries ?? [])].sort(
        (a, b) =>
          a.periodEndDate.localeCompare(b.periodEndDate) ||
          a.metric.localeCompare(b.metric),
      );

      if (snapEntries.length > 0) {
        ensureSpace(12);
        drawSnapTableHeader();

        snapEntries.forEach((se, seIdx) => {
          const orderedSnapRevs = recomputeRevisionDirections(se.revisions ?? []);
          const lastRev = orderedSnapRevs[orderedSnapRevs.length - 1] ?? null;
          const noteText =
            lastRev?.quote || se.currentRange.rawPhrase || se.derivationBasis || '-';
          const rangeStr = formatRangeTripletPdf(
            se.currentRange.low,
            se.currentRange.mid,
            se.currentRange.high,
            se.valueType,
          );

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.4);
          const quoteLines = doc.splitTextToSize(pdfText(noteText), snapCols.quote - 3) as string[];
          const lineCount = Math.max(1, quoteLines.length);
          const rowH = Math.max(6.8, lineCount * 3.1 + 2.6);

          ensureSpace(rowH, drawSnapTableHeader);

          if (seIdx % 2 === 1) {
            doc.setFillColor(248, 250, 252);
            doc.rect(marginX, cursorY, contentW, rowH, 'F');
          }
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.15);
          doc.line(marginX, cursorY + rowH, marginX + contentW, cursorY + rowH);

          let sx = marginX + 2;
          const topY = cursorY + 3.5;

          doc.setFont('courier', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(15, 23, 42);
          doc.text(pdfText(`${se.periodLabel} (${se.frequency === 'quarterly' ? 'Q' : 'Y'})`), sx, topY);
          sx += snapCols.period;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.6);
          doc.setTextColor(30, 41, 59);
          doc.text(pdfText(getGuidanceMetricShortLabel(se.metric)), sx, topY);
          sx += snapCols.metric;

          doc.setFont('courier', 'normal');
          doc.setFontSize(6.5);
          doc.setTextColor(15, 23, 42);
          doc.text(rangeStr, sx, topY, { maxWidth: snapCols.range - 2 });
          sx += snapCols.range;

          doc.text(String(orderedSnapRevs.length), sx, topY);
          sx += snapCols.revs;

          doc.setFont('helvetica', 'italic');
          doc.setFontSize(6.3);
          doc.setTextColor(71, 85, 105);
          doc.text(quoteLines, sx, topY);

          cursorY += rowH;
        });
      }

      cursorY += 4.5;
    });
  }

  // =========================================================================
  // SECTION 6: MANAGEMENT COMMENTARY STATEMENTS & GROUNDED SOURCES
  // =========================================================================
  if (statements.length > 0 || sources.length > 0) {
    const sectionNumNotes = sectionNumSnapshots + 1;
    drawSectionHeading(
      `${sectionNumNotes}. Management Commentary & Grounded Citations`,
      `${statements.length} statements | ${sources.length} sources`,
    );

    if (statements.length > 0) {
      ensureSpace(8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);
      doc.text('Key Management Commentary', marginX + 1, cursorY + 3.5);
      cursorY += 5.5;

      statements.forEach((stmt) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.1);
        const lines = doc.splitTextToSize(pdfText(`- ${stmt}`), contentW - 4) as string[];
        const needed = lines.length * 3.3 + 1.5;
        ensureSpace(needed);
        doc.setTextColor(51, 65, 85);
        doc.text(lines, marginX + 2, cursorY + 3);
        cursorY += needed;
      });

      cursorY += 3;
    }

    if (sources.length > 0) {
      ensureSpace(8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);
      doc.text('Source Citations', marginX + 1, cursorY + 3.5);
      cursorY += 5.5;

      sources.forEach((src, sIdx) => {
        const titleLine = `${sIdx + 1}. ${src.title || src.url}`;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        const titleLines = doc.splitTextToSize(pdfText(titleLine), contentW - 4) as string[];
        const urlLines = src.url
          ? (doc.splitTextToSize(pdfText(src.url), contentW - 8) as string[])
          : [];
        const needed = titleLines.length * 3.2 + urlLines.length * 3 + 2;

        ensureSpace(needed);

        doc.setTextColor(15, 23, 42);
        doc.text(titleLines, marginX + 2, cursorY + 3);
        let nextY = cursorY + 3 + titleLines.length * 3.2;

        if (urlLines.length > 0) {
          doc.setFont('courier', 'normal');
          doc.setFontSize(6.3);
          doc.setTextColor(29, 78, 216);
          doc.text(urlLines, marginX + 5, nextY);
          nextY += urlLines.length * 3;
        }
        cursorY = nextY + 1;
      });
    }
  }

  // =========================================================================
  // GLOBAL PAGE FOOTERS (Page X of Y)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    const footerY = pageH - 5.5;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageH - 9, marginX + contentW, pageH - 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfText(
        `EquityPeerPace | ${companyClean} (${tickerClean}) | Guidance Snapshots & Revision Audit`,
      ),
      marginX,
      footerY,
    );
    doc.text(`Page ${pageNum} of ${totalPages}`, marginX + contentW, footerY, {
      align: 'right',
    });
  }

  return doc;
}

export function exportGuidanceToPdf(params: GuidancePdfExportParams): string {
  const doc = buildGuidancePdfDocument(params);
  const filename = getGuidancePdfFilename(params.peer.ticker, params.exportedAt);
  doc.save(filename);
  return filename;
}
