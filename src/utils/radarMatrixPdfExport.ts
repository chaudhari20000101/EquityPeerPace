import {
  normalizeWeightShares,
  type PeerRadarMatrixRow,
  type RadarMatrixPillarWeights,
} from './peerRadarMatrix.ts';

function fmtScore(score: number | null): string {
  return score !== null && Number.isFinite(score) ? `${Math.round(score)}` : '-';
}

function fmtMult(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '-';
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)}x`;
}

function fmtPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '-';
  return `${val.toFixed(1)}%`;
}

function fmtSignedPp(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '-';
  return `${val > 0 ? '+' : ''}${val.toFixed(1)}pp`;
}

export async function exportRadarMatrixToPdf(params: {
  rows: ReadonlyArray<PeerRadarMatrixRow>;
  weights: RadarMatrixPillarWeights;
  tickers: string[];
  focalTicker: string | null;
}): Promise<void> {
  const { rows, weights, tickers, focalTicker } = params;
  if (rows.length === 0) return;

  const shares = normalizeWeightShares(weights);
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('EquityPeerPace - Multi-Axis Peer Radar Matrix Scorecard', 36, 40);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  const focalLabel = focalTicker ? ` · Focal: ${focalTicker}` : '';
  doc.text(
    `Generated ${new Date().toLocaleDateString('en-IN')} · ${rows.length} peers${focalLabel} · Weights: Valuation ${shares.valuation}% / RoCE-ROE ${shares.capital_return}% / Margin ${shares.margin_trend}% / Guidance ${shares.guidance}%`,
    36,
    56,
  );

  const headers = [
    'Ticker',
    'Company',
    'Composite',
    'Valuation',
    'P/E & EV/EB',
    'RoCE / ROE',
    'RoCE % / ROE %',
    'Margin Sc',
    'OPM & YoY',
    'Guidance',
    'Track Record',
  ];
  const colWidths = [64, 128, 60, 56, 78, 56, 82, 54, 84, 52, 86];
  const tableWidth = colWidths.reduce((a, b) => a + b, 0);

  const drawHeader = (headerY: number) => {
    let hx = 36;
    doc.setFillColor(241, 245, 249);
    doc.rect(36, headerY - 14, tableWidth, 20, 'F');
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    headers.forEach((h, i) => {
      doc.text(h, hx + 4, headerY, { maxWidth: colWidths[i] - 6 });
      hx += colWidths[i];
    });
  };

  let y = 84;
  drawHeader(y);
  y += 20;

  for (const r of rows) {
    if (y > 540) {
      doc.addPage();
      y = 48;
      drawHeader(y);
      y += 20;
    }

    const isFocal = focalTicker === r.ticker;
    if (isFocal) {
      doc.setFillColor(239, 246, 255);
      doc.rect(36, y - 13, tableWidth, 18, 'F');
    }

    let x = 36;
    doc.setFont('helvetica', isFocal ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);

    const metTotal = r.beatCount + r.inRangeCount;
    const vals = [
      isFocal ? `${r.ticker} *` : r.ticker,
      r.companyName.slice(0, 26),
      r.compositeScore !== null ? `${Math.round(r.compositeScore)} (${r.ratedPillarCount}/4)` : '-',
      fmtScore(r.valuationScore),
      `${fmtMult(r.stockPE)} / ${fmtMult(r.trailingEvEbitda)}`,
      fmtScore(r.capitalReturnScore),
      `${fmtPct(r.rocePct)} / ${fmtPct(r.roePct)}`,
      fmtScore(r.marginTrendScore),
      `${fmtPct(r.ttmOpmPct)} (${fmtSignedPp(r.opmDeltaYoYPp)})`,
      r.guidanceScore !== null ? `${Math.round(r.guidanceScore)}%` : 'Unrated',
      r.evaluatedCount > 0 ? `${metTotal}/${r.evaluatedCount} · ${r.managementStyle}` : 'Unrated',
    ];

    vals.forEach((val, i) => {
      doc.text(val, x + 4, y, { maxWidth: colWidths[i] - 6 });
      x += colWidths[i];
    });

    y += 18;
    doc.setDrawColor(226, 232, 240);
    doc.line(36, y - 10, 36 + tableWidth, y - 10);
  }

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Note: Composite averages active pillar weights over rated pillars only so unrated guidance does not penalize a company.',
    36,
    Math.min(570, y + 12),
  );

  const slug = tickers
    .slice(0, 4)
    .map((t) => t.toLowerCase())
    .join('-');
  doc.save(`equitypeerpace-radar-scorecard-${slug || 'basket'}.pdf`);
}
