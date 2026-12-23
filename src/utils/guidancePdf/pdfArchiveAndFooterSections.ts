import type {
  GuidanceArchiveSnapshot,
  GuidancePeriodEntry,
  GuidanceSourceCitation,
} from '../../types/financial.ts';
import {
  getGuidanceMetricShortLabel,
  recomputeRevisionDirections,
} from '../guidance.ts';
import {
  formatIsoTimestamp,
  formatRangeTripletPdf,
  pdfText,
  type GuidancePdfLayoutCtx,
} from './pdfFormatHelpers.ts';

export function drawArchivedSnapshotsSection(
  ctx: GuidancePdfLayoutCtx,
  archivedSnapshots: GuidanceArchiveSnapshot[],
  sectionNumSnapshots: number,
): void {
  const { doc, marginX, contentW, tickerClean } = ctx;

  ctx.drawSectionHeading(
    `${sectionNumSnapshots}. Archived Historical AI Guidance Snapshots`,
    `${archivedSnapshots.length} archived ${archivedSnapshots.length === 1 ? 'snapshot' : 'snapshots'}`,
  );

  if (archivedSnapshots.length === 0) {
    ctx.ensureSpace(13);
    const cursorY = ctx.getCursorY();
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
    ctx.setCursorY(cursorY + 15);
    return;
  }

  const snapCols = {
    period: 28,
    metric: 28,
    range: 42,
    revs: 18,
    quote: 70,
  };

  const drawSnapTableHeader = () => {
    const cursorY = ctx.getCursorY();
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
    ctx.setCursorY(cursorY + 5.2);
  };

  archivedSnapshots.forEach((snap, sIdx) => {
    const snapSummaryLines = snap.sourceSummary
      ? (doc.splitTextToSize(
          pdfText(`Summary: ${snap.sourceSummary}`),
          contentW - 6,
        ) as string[])
      : [];
    const snapHeaderH = 10.5 + snapSummaryLines.length * 3.2;

    ctx.ensureSpace(snapHeaderH + 10);
    const cursorY = ctx.getCursorY();

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.22);
    doc.roundedRect(marginX, cursorY, contentW, snapHeaderH, 1.1, 1.1, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      pdfText(`Snapshot #${sIdx + 1} | Archived ${formatIsoTimestamp(snap.archivedAt)}`),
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

    ctx.setCursorY(cursorY + snapHeaderH + 1);

    const snapEntries: GuidancePeriodEntry[] = [...(snap.entries ?? [])].sort(
      (a, b) =>
        a.periodEndDate.localeCompare(b.periodEndDate) ||
        a.metric.localeCompare(b.metric),
    );

    if (snapEntries.length > 0) {
      ctx.ensureSpace(12);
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

        ctx.ensureSpace(rowH, drawSnapTableHeader);
        const rowY = ctx.getCursorY();

        if (seIdx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(marginX, rowY, contentW, rowH, 'F');
        }
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.15);
        doc.line(marginX, rowY + rowH, marginX + contentW, rowY + rowH);

        let sx = marginX + 2;
        const topY = rowY + 3.5;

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

        ctx.setCursorY(rowY + rowH);
      });
    }

    ctx.setCursorY(ctx.getCursorY() + 4.5);
  });
}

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
