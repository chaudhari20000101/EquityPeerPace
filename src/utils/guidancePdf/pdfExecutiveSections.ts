import type {
  CompanyPeerData,
  GuidancePeriodEntry,
} from '../../types/financial.ts';
import {
  evaluateEntryPromiseVsDelivery,
  formatSpeakerAttribution,
  getGuidanceMetricLabel,
  getGuidanceSourceLabel,
  recomputeRevisionDirections,
} from '../guidance.ts';
import { formatPercent } from '../formatters.ts';
import {
  formatActualValPdf,
  formatRangeTripletPdf,
  getDirectionStyle,
  getOriginLabel,
  getVerdictStyle,
  pdfText,
  type GuidancePdfLayoutCtx,
} from './pdfFormatHelpers.ts';

export {
  drawCredibilityKpisSection,
  drawExecutiveBannerAndMeta,
} from './pdfExecutiveBanner.ts';

export function drawTargetsLedgerSection(
  ctx: GuidancePdfLayoutCtx,
  peer: CompanyPeerData,
  sortedEntries: GuidancePeriodEntry[],
  allEntries: GuidancePeriodEntry[],
): void {
  const { doc, marginX, contentW, tickerClean } = ctx;

  ctx.drawSectionHeading(
    '2. Current Guidance Targets & Actual vs. Promise Ledger',
    `${sortedEntries.length} ${sortedEntries.length === 1 ? 'target' : 'targets'}`,
  );

  if (sortedEntries.length === 0) {
    ctx.ensureSpace(12);
    const cursorY = ctx.getCursorY();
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
    ctx.setCursorY(cursorY + 14);
    return;
  }

  const colWidths = {
    period: 30,
    metric: 28,
    range: 40,
    actual: 20,
    verdict: 22,
    attribution: 46,
  };

  const drawTargetsHeader = () => {
    const cursorY = ctx.getCursorY();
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
    ctx.setCursorY(cursorY + 6.2);
  };

  ctx.ensureSpace(14);
  drawTargetsHeader();

  sortedEntries.forEach((entry, idx) => {
    const evalRes = evaluateEntryPromiseVsDelivery(peer, entry, allEntries);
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

    ctx.ensureSpace(rowH, drawTargetsHeader);
    const cursorY = ctx.getCursorY();

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, cursorY, contentW, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.18);
    doc.line(marginX, cursorY + rowH, marginX + contentW, cursorY + rowH);

    let x = marginX + 2;
    const topPad = cursorY + 3.8;

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(15, 23, 42);
    doc.text(periodLine1, x, topPad);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text(periodLine2, x, topPad + 3.3, { maxWidth: colWidths.period - 2.5 });
    x += colWidths.period;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(30, 41, 59);
    doc.text(metricLines, x, topPad);
    x += colWidths.metric;

    doc.setFont('courier', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text(rangeLines, x + colWidths.range - 2, topPad, { align: 'right' });
    x += colWidths.range;

    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text(actualText, x + colWidths.actual - 2, topPad, { align: 'right' });
    x += colWidths.actual;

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

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(51, 65, 85);
    doc.text(attrLines, x, topPad);

    ctx.setCursorY(cursorY + rowH);
  });

  ctx.setCursorY(ctx.getCursorY() + 5);
}
