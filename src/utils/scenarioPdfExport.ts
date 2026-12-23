import type { PeerScenarioRow, ScenarioMultipleMode } from './valuationScenarios.ts';

function formatSignedPct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
}

export async function exportScenariosToPdf(params: {
  rows: PeerScenarioRow[];
  mode: ScenarioMultipleMode;
  tickers: string[];
}): Promise<void> {
  const { rows, mode, tickers } = params;
  if (rows.length === 0) return;

  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `EquityPeerPace — Bull / Base / Bear Forward Valuation (${mode === 'pe' ? 'Forward P/E' : 'Forward EV/EBITDA'})`,
    36,
    40,
  );
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100);
  doc.text(
    `Generated ${new Date().toLocaleDateString('en-IN')} · ${rows.length} peers · Local-first scenario assumptions`,
    36,
    56,
  );

  const headers = [
    'Ticker',
    'Horizon',
    'Source',
    'CMP (INR)',
    'Bear G%',
    'Bear Mult',
    'Bear Target',
    'Base G%',
    'Base Mult',
    'Base Target',
    'Bull G%',
    'Bull Mult',
    'Bull Target',
    'R/R',
  ];
  const colWidths = [68, 52, 52, 56, 48, 48, 68, 48, 48, 68, 48, 48, 68, 42];
  let y = 84;
  let x = 36;
  doc.setFillColor(241, 245, 249);
  doc.rect(36, y - 14, colWidths.reduce((a, b) => a + b, 0), 20, 'F');
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  headers.forEach((h, i) => {
    doc.text(h, x + 3, y, { maxWidth: colWidths[i] - 4 });
    x += colWidths[i];
  });

  y += 18;
  doc.setFont('helvetica', 'normal');
  for (const r of rows) {
    if (y > 540) {
      doc.addPage();
      y = 48;
    }
    x = 36;
    const vals = [
      r.ticker,
      r.horizonLabel,
      r.source,
      `Rs ${Math.round(r.cmp)}`,
      formatSignedPct(r.bear.growthPct),
      `${r.bear.targetMultiple.toFixed(1)}x`,
      `Rs ${r.bear.impliedPrice} (${formatSignedPct(r.bear.upsidePct)})`,
      formatSignedPct(r.base.growthPct),
      `${r.base.targetMultiple.toFixed(1)}x`,
      `Rs ${r.base.impliedPrice} (${formatSignedPct(r.base.upsidePct)})`,
      formatSignedPct(r.bull.growthPct),
      `${r.bull.targetMultiple.toFixed(1)}x`,
      `Rs ${r.bull.impliedPrice} (${formatSignedPct(r.bull.upsidePct)})`,
      r.riskRewardRatio !== null ? `${r.riskRewardRatio.toFixed(2)}x` : '-',
    ];
    vals.forEach((val, i) => {
      doc.text(val, x + 3, y, { maxWidth: colWidths[i] - 4 });
      x += colWidths[i];
    });
    y += 18;
    doc.setDrawColor(226, 232, 240);
    doc.line(36, y - 10, 36 + colWidths.reduce((a, b) => a + b, 0), y - 10);
  }

  const slug = tickers
    .slice(0, 4)
    .map((t) => t.toLowerCase())
    .join('-');
  doc.save(`equitypeerpace-scenarios-${mode}-${slug || 'basket'}.pdf`);
}
