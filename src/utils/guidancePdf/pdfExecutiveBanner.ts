import type {
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../../types/financial.ts';
import {
  formatIsoTimestamp,
  pdfText,
  type GuidancePdfLayoutCtx,
} from './pdfFormatHelpers.ts';

export function drawExecutiveBannerAndMeta(
  ctx: GuidancePdfLayoutCtx,
  guidance: ManagementGuidance | null,
): void {
  const { doc, marginX, contentW, tickerClean, companyClean, generatedStr } = ctx;
  let cursorY = ctx.getCursorY();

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

  ctx.setCursorY(cursorY + metaH + 4);
}

export function drawCredibilityKpisSection(
  ctx: GuidancePdfLayoutCtx,
  credibility: GuidanceCredibilitySummary,
  entryCount: number,
  driverCount: number,
  sourceCount: number,
  totalRevisionsCount: number,
  archivedSnapshots: GuidanceArchiveSnapshot[],
): void {
  const { doc, marginX, contentW } = ctx;
  ctx.drawSectionHeading('1. Executive Credibility & Coverage Summary');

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
      value: `${entryCount} Ranges | ${archivedSnapshots.length} AI Snaps`,
      sub: `${driverCount} Drivers | ${sourceCount} Sources`,
      rgb: [15, 23, 42],
    },
  ];

  const cursorY = ctx.getCursorY();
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

  ctx.setCursorY(cursorY + cardH + 6);
}
