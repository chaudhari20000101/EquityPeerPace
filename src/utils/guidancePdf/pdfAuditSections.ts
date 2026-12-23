import type {
  GuidanceDriverReference,
  GuidancePeriodEntry,
} from '../../types/financial.ts';
import {
  formatSpeakerAttribution,
  getGuidanceMetricLabel,
  getGuidanceMetricShortLabel,
  getGuidanceSourceLabel,
  recomputeRevisionDirections,
} from '../guidance.ts';
import {
  formatRangeTripletPdf,
  formatShortDateOnly,
  getDirectionStyle,
  pdfText,
  SECTOR_LABELS,
  type GuidancePdfLayoutCtx,
} from './pdfFormatHelpers.ts';

export {
  drawArchivedSnapshotsSection,
  drawCommentaryAndSourcesSection,
  drawGlobalFooters,
} from './pdfArchiveAndFooterSections.ts';

export function drawRevisionHistorySection(
  ctx: GuidancePdfLayoutCtx,
  sortedEntries: GuidancePeriodEntry[],
  totalRevisionsCount: number,
): void {
  const { doc, marginX, contentW } = ctx;
  const entriesWithRevisions = sortedEntries.filter((e) => e.revisions.length > 0);

  ctx.drawSectionHeading(
    '3. Full Chronological Revision History (Quarter-by-Quarter Audit Trail)',
    `${totalRevisionsCount} ${totalRevisionsCount === 1 ? 'snapshot' : 'snapshots'} across ${
      entriesWithRevisions.length
    } ${entriesWithRevisions.length === 1 ? 'target' : 'targets'}`,
  );

  if (entriesWithRevisions.length === 0) {
    ctx.ensureSpace(12);
    const cursorY = ctx.getCursorY();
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
    ctx.setCursorY(cursorY + 14);
    return;
  }

  const revCols = {
    quarter: 27,
    direction: 23,
    range: 38,
    source: 44,
    quote: 54,
  };

  const drawRevisionTableCols = (entryHeaderLabel: string) => {
    let cursorY = ctx.getCursorY();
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
    ctx.setCursorY(cursorY + 5.4);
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

    ctx.ensureSpace(22);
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

      ctx.ensureSpace(rowH, () => drawRevisionTableCols(`${entryLabel} (cont.)`));
      const cursorY = ctx.getCursorY();

      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, cursorY, contentW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.16);
      doc.line(marginX, cursorY + rowH, marginX + contentW, cursorY + rowH);

      let rx = marginX + 2;
      const topY = cursorY + 3.6;

      doc.setFont('courier', 'bold');
      doc.setFontSize(6.9);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfText(rev.asOfQuarter || '-'), rx, topY);
      doc.setFont('courier', 'normal');
      doc.setFontSize(6.1);
      doc.setTextColor(100, 116, 139);
      doc.text(formatShortDateOnly(rev.reportedDate), rx, topY + 3.2);
      rx += revCols.quarter;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(dStyle.rgb[0], dStyle.rgb[1], dStyle.rgb[2]);
      doc.text(dStyle.label, rx, topY);
      rx += revCols.direction;

      doc.setFont('courier', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(15, 23, 42);
      doc.text(rangeLines, rx, topY);
      rx += revCols.range;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(51, 65, 85);
      doc.text(sourceLines, rx, topY);
      rx += revCols.source;

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(6.4);
      doc.setTextColor(30, 41, 59);
      doc.text(quoteLines, rx, topY);

      ctx.setCursorY(cursorY + rowH);
    });

    ctx.setCursorY(ctx.getCursorY() + 3.5);
  }

  ctx.setCursorY(ctx.getCursorY() + 2.5);
}

export function drawDriversSection(
  ctx: GuidancePdfLayoutCtx,
  drivers: GuidanceDriverReference[],
): void {
  if (drivers.length === 0) return;
  const { doc, marginX, contentW } = ctx;

  ctx.drawSectionHeading(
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
    const cursorY = ctx.getCursorY();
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
    ctx.setCursorY(cursorY + 5.6);
  };

  ctx.ensureSpace(14);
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

    ctx.ensureSpace(rowH, drawDriversHeader);
    const cursorY = ctx.getCursorY();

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

    ctx.setCursorY(cursorY + rowH);
  });

  ctx.setCursorY(ctx.getCursorY() + 5);
}
