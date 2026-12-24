import type { GuidanceSourceCitation } from '../../types/financial.ts';
import { pdfText, type GuidancePdfLayoutCtx } from './pdfFormatHelpers.ts';

export function drawCommentaryAndSourcesSection(
  ctx: GuidancePdfLayoutCtx,
  statements: string[],
  sources: GuidanceSourceCitation[],
  sectionNumNotes: number,
): void {
  if (statements.length === 0 && sources.length === 0) return;
  const { doc, marginX, contentW } = ctx;

  ctx.drawSectionHeading(
    `${sectionNumNotes}. Management Commentary & Grounded Citations`,
    `${statements.length} statements | ${sources.length} sources`,
  );

  if (statements.length > 0) {
    ctx.ensureSpace(8);
    const cursorY = ctx.getCursorY();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text('Key Management Commentary', marginX + 1, cursorY + 3.5);
    ctx.setCursorY(cursorY + 5.5);

    statements.forEach((stmt) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      const lines = doc.splitTextToSize(pdfText(`- ${stmt}`), contentW - 4) as string[];
      const needed = lines.length * 3.3 + 1.5;
      ctx.ensureSpace(needed);
      const y = ctx.getCursorY();
      doc.setTextColor(51, 65, 85);
      doc.text(lines, marginX + 2, y + 3);
      ctx.setCursorY(y + needed);
    });

    ctx.setCursorY(ctx.getCursorY() + 3);
  }

  if (sources.length > 0) {
    ctx.ensureSpace(8);
    const cursorY = ctx.getCursorY();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text('Source Citations', marginX + 1, cursorY + 3.5);
    ctx.setCursorY(cursorY + 5.5);

    sources.forEach((src, sIdx) => {
      const titleLine = `${sIdx + 1}. ${src.title || src.url}`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      const titleLines = doc.splitTextToSize(pdfText(titleLine), contentW - 4) as string[];
      const urlLines = src.url
        ? (doc.splitTextToSize(pdfText(src.url), contentW - 8) as string[])
        : [];
      const needed = titleLines.length * 3.2 + urlLines.length * 3 + 2;

      ctx.ensureSpace(needed);
      const y = ctx.getCursorY();

      doc.setTextColor(15, 23, 42);
      doc.text(titleLines, marginX + 2, y + 3);
      let nextY = y + 3 + titleLines.length * 3.2;

      if (urlLines.length > 0) {
        doc.setFont('courier', 'normal');
        doc.setFontSize(6.3);
        doc.setTextColor(29, 78, 216);
        doc.text(urlLines, marginX + 5, nextY);
        nextY += urlLines.length * 3;
      }
      ctx.setCursorY(nextY + 1);
    });
  }
}

export function drawGlobalFooters(ctx: GuidancePdfLayoutCtx): void {
  const { doc, pageH, marginX, contentW, companyClean, tickerClean } = ctx;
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
}
