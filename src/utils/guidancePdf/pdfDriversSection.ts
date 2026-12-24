import type { GuidanceDriverReference } from '../../types/financial.ts';
import {
  formatSpeakerAttribution,
  getGuidanceMetricShortLabel,
  getGuidanceSourceLabel,
} from '../guidance.ts';
import {
  formatShortDateOnly,
  pdfText,
  SECTOR_LABELS,
  type GuidancePdfLayoutCtx,
} from './pdfFormatHelpers.ts';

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
