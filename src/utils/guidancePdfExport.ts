import { jsPDF } from 'jspdf';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { computeGuidanceCredibility } from './guidance.ts';
import {
  drawArchivedSnapshotsSection,
  drawCommentaryAndSourcesSection,
  drawDriversSection,
  drawGlobalFooters,
  drawRevisionHistorySection,
} from './guidancePdf/pdfAuditSections.ts';
import {
  drawCredibilityKpisSection,
  drawExecutiveBannerAndMeta,
  drawTargetsLedgerSection,
} from './guidancePdf/pdfExecutiveSections.ts';
import { pdfText, type GuidancePdfLayoutCtx } from './guidancePdf/pdfFormatHelpers.ts';

export interface GuidancePdfExportParams {
  peer: CompanyPeerData;
  guidance: ManagementGuidance | null;
  credibility?: GuidanceCredibilitySummary | null;
  archivedSnapshots?: GuidanceArchiveSnapshot[];
  exportedAt?: Date;
}

export function getGuidancePdfFilename(ticker: string, date = new Date()): string {
  const cleanTicker = ticker.replace(/[^A-Z0-9_-]/gi, '').toUpperCase() || 'COMPANY';
  const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
  return `EquityPeerPace_Guidance_${cleanTicker}_${isoDate}.pdf`;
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

  const ctx: GuidancePdfLayoutCtx = {
    doc,
    pageW,
    pageH,
    marginX,
    marginTop,
    maxY,
    contentW,
    tickerClean,
    companyClean,
    generatedStr,
    getCursorY: () => cursorY,
    setCursorY: (y) => {
      cursorY = y;
    },
    addNewPage,
    ensureSpace,
    drawSectionHeading,
  };

  const entries = guidance?.entries ?? [];
  const drivers = guidance?.drivers ?? [];
  const statements = guidance?.statements ?? [];
  const sources = guidance?.sources ?? [];
  const totalRevisionsCount = entries.reduce((sum, e) => sum + e.revisions.length, 0);
  const sortedEntries = [...entries].sort(
    (a, b) =>
      a.periodEndDate.localeCompare(b.periodEndDate) ||
      a.metric.localeCompare(b.metric),
  );
  const sectionNumSnapshots = drivers.length > 0 ? 5 : 4;

  drawExecutiveBannerAndMeta(ctx, guidance);
  drawCredibilityKpisSection(
    ctx,
    credibility,
    entries.length,
    drivers.length,
    sources.length,
    totalRevisionsCount,
    archivedSnapshots,
  );
  drawTargetsLedgerSection(ctx, peer, sortedEntries, entries);
  drawRevisionHistorySection(ctx, sortedEntries, totalRevisionsCount);
  drawDriversSection(ctx, drivers);
  drawArchivedSnapshotsSection(ctx, archivedSnapshots, sectionNumSnapshots);
  drawCommentaryAndSourcesSection(ctx, statements, sources, sectionNumSnapshots + 1);
  drawGlobalFooters(ctx);

  return doc;
}

export function exportGuidanceToPdf(params: GuidancePdfExportParams): string {
  const doc = buildGuidancePdfDocument(params);
  const filename = getGuidancePdfFilename(params.peer.ticker, params.exportedAt);
  doc.save(filename);
  return filename;
}
