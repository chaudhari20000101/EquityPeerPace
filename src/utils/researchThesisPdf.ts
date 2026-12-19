import { jsPDF } from 'jspdf';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { computeAnnualCagrPct, computePeerScenarioRow } from './valuationScenarios.ts';
import { computeTrailingEvEbitda, getLatestTtmBaseline } from './valuation.ts';
import { computePriceDistancePct, type StockThesisNote } from './researchThesis.ts';

export function exportStockResearchMemoPdf(params: {
  peer: CompanyPeerData;
  note: StockThesisNote;
  guidance: ManagementGuidance | null;
  credibility: GuidanceCredibilitySummary | null;
}): void {
  const { peer, note, guidance, credibility } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  const maxW = pageW - margin * 2;
  let y = 46;

  const ensureSpace = (needed: number) => {
    if (y + needed > 790) {
      doc.addPage();
      y = 46;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(`${peer.companyName} (${peer.ticker})`, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const updatedStr = note.updatedAt
    ? `Thesis updated ${note.updatedAt.slice(0, 10)}`
    : 'Generated from EquityPeerPace';
  doc.text(
    `Research Memo · Stance: ${note.stance} · Conviction: ${note.conviction} · ${updatedStr}`,
    margin,
    y,
  );
  y += 18;

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageW - margin, y);
  y += 18;

  // Fundamental Snapshot Grid
  const cmp = peer.latestPrice ?? peer.screener.topRatios.currentPrice;
  const r = peer.screener.topRatios;
  const baseline = getLatestTtmBaseline(peer);
  const evEbitda = computeTrailingEvEbitda(peer);
  const salesCagr = computeAnnualCagrPct(peer, ['sales', 'revenue'], 3);
  const patCagr = computeAnnualCagrPct(peer, ['net profit'], 3);

  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y - 6, maxW, 66, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y - 6, maxW, 66);

  const items: Array<[string, string]> = [
    ['CMP', cmp !== null ? `Rs ${Math.round(cmp).toLocaleString('en-IN')}` : '-'],
    ['Market Cap', r.marketCapCr !== null ? `Rs ${Math.round(r.marketCapCr).toLocaleString('en-IN')} Cr` : '-'],
    ['TTM P/E', r.stockPE !== null ? `${r.stockPE.toFixed(1)}x` : '-'],
    ['EV/EBITDA', evEbitda !== null ? `${evEbitda.toFixed(1)}x` : '-'],
    ['TTM Sales', baseline.sales !== null ? `Rs ${Math.round(baseline.sales).toLocaleString('en-IN')} Cr` : '-'],
    ['TTM OPM', baseline.opmPct !== null ? `${baseline.opmPct.toFixed(1)}%` : '-'],
    ['ROCE / ROE', `${r.rocePct !== null ? `${r.rocePct.toFixed(1)}%` : '-'} / ${r.roePct !== null ? `${r.roePct.toFixed(1)}%` : '-'}`],
    ['3Y Sales / PAT CAGR', `${salesCagr !== null ? `${salesCagr}%` : '-'} / ${patCagr !== null ? `${patCagr}%` : '-'}`],
  ];

  const colW = maxW / 4;
  items.forEach(([label, val], idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const ix = margin + col * colW + 10;
    const iy = y + 10 + row * 28;
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), ix, iy);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, ix, iy + 12);
  });
  y += 80;

  // Price Targets & Scenario Summary
  const buyDist = computePriceDistancePct(note.targetBuyPrice, cmp);
  const exitDist = computePriceDistancePct(note.targetExitPrice, cmp);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Valuation Targets & Scenario Range', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const buyText =
    note.targetBuyPrice !== null
      ? `Buy Zone: Rs ${note.targetBuyPrice.toLocaleString('en-IN')}${buyDist !== null ? ` (${buyDist >= 0 ? '+' : ''}${buyDist}% vs CMP)` : ''}`
      : 'Buy Zone: Not set';
  const exitText =
    note.targetExitPrice !== null
      ? `Exit Target: Rs ${note.targetExitPrice.toLocaleString('en-IN')}${exitDist !== null ? ` (${exitDist >= 0 ? '+' : ''}${exitDist}% vs CMP)` : ''}`
      : 'Exit Target: Not set';
  doc.text(`${buyText}   |   ${exitText}`, margin, y);
  y += 14;

  const scenario = computePeerScenarioRow({
    peer,
    peerIndex: 0,
    guidance,
    mode: 'pe',
  });
  if (scenario) {
    doc.text(
      `Forward P/E (${scenario.horizonLabel}, ${scenario.source}): Bear Rs ${scenario.bear.impliedPrice} (${scenario.bear.upsidePct}%)  ·  Base Rs ${scenario.base.impliedPrice} (${scenario.base.upsidePct}%)  ·  Bull Rs ${scenario.bull.impliedPrice} (${scenario.bull.upsidePct}%)`,
      margin,
      y,
      { maxWidth: maxW },
    );
    y += 16;
  }

  if (credibility) {
    doc.text(
      `Management Guidance Credibility: Hit Rate ${credibility.hitRatePct !== null ? `${credibility.hitRatePct}%` : 'Unrated'} · Beat ${credibility.beatCount} / In-Range ${credibility.inRangeCount} / Miss ${credibility.missedCount} · Style: ${credibility.managementStyle}`,
      margin,
      y,
      { maxWidth: maxW },
    );
    y += 20;
  } else {
    y += 10;
  }

  const writeSection = (heading: string, body: string) => {
    ensureSpace(64);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(heading, margin, y);
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const content = body.trim() || 'No notes recorded yet.';
    const lines = doc.splitTextToSize(content, maxW) as string[];
    for (const line of lines) {
      ensureSpace(16);
      doc.text(line, margin, y);
      y += 13;
    }
    y += 12;
  };

  writeSection('Core Investment Thesis', note.thesis);
  writeSection('Key Catalysts & Upcoming Triggers', note.catalysts);
  writeSection('Key Risks & Monitorables', note.risks);

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'EquityPeerPace · Personal local-first equity research memo (not investment advice).',
    margin,
    812,
  );

  doc.save(`equitypeerpace-memo-${peer.ticker.toLowerCase()}.pdf`);
}
