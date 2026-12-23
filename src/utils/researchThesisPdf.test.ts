import assert from 'node:assert/strict';
import test from 'node:test';
import { jsPDF } from 'jspdf';
import type { CompanyPeerData } from '../types/financial.ts';
import { exportStockResearchMemoPdf } from './researchThesisPdf.ts';
import { createEmptyThesisNote } from './researchThesis.ts';

function makeMinimalPeer(ticker: string): CompanyPeerData {
  return {
    ticker,
    companyName: `${ticker} Technologies Limited`,
    yahooSymbol: `${ticker}.NS`,
    latestPrice: 1850,
    fetchedAt: '2026-06-01T00:00:00.000Z',
    sourceUrls: { screener: `https://www.screener.in/company/${ticker}/` },
    prices: [],
    screener: {
      topRatios: {
        marketCapCr: 45000,
        currentPrice: 1850,
        stockPE: 32.4,
        bookValue: 220,
        rocePct: 24.5,
        roePct: 19.2,
        faceValue: 1,
        dividendYieldPct: 1.1,
        high52W: 2100,
        low52W: 1400,
      },
      quarters: { columns: [], rows: [] },
      profitLoss: {
        columns: ['Mar 2023', 'Mar 2024', 'Mar 2025', 'Mar 2026'],
        rows: [
          { label: 'Sales', values: [1000, 1150, 1320, 1520] },
          { label: 'Operating Profit', values: [220, 255, 300, 350] },
          { label: 'OPM %', values: [22, 22.2, 22.7, 23] },
          { label: 'Net Profit', values: [150, 180, 215, 260] },
        ],
      },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
    },
  } as unknown as CompanyPeerData;
}

function withPatchedJsPdfSave(
  fn: (saved: Array<{ filename: string; header: string; size: number }>) => void,
) {
  const api = jsPDF.API as unknown as Record<string, unknown>;
  const origSave = api.save;
  const saved: Array<{ filename: string; header: string; size: number }> = [];
  api.save = function (this: jsPDF, filename?: string) {
    const bytes = new Uint8Array(this.output('arraybuffer'));
    saved.push({
      filename: String(filename ?? ''),
      header: new TextDecoder().decode(bytes.slice(0, 5)),
      size: bytes.byteLength,
    });
    return this;
  };
  try {
    fn(saved);
  } finally {
    api.save = origSave;
  }
}

test('exportStockResearchMemoPdf generates valid PDF bytes with thesis, targets, and credibility', () => {
  withPatchedJsPdfSave((saved) => {
    const peer = makeMinimalPeer('PERSISTENT');
    const note = {
      ...createEmptyThesisNote('PERSISTENT'),
      stance: 'Bullish' as const,
      conviction: 'High' as const,
      targetBuyPrice: 1650,
      targetExitPrice: 2300,
      thesis: 'Strong AI-led engineering deal wins supporting steady margin expansion.',
      catalysts: 'Large BFSI ramp-up over next 2 quarters.',
      risks: 'US discretionary IT spending slowdown.',
      updatedAt: '2026-06-15T10:00:00.000Z',
    };
    exportStockResearchMemoPdf({
      peer,
      note,
      guidance: null,
      credibility: {
        ticker: 'PERSISTENT',
        evaluatedCount: 6,
        beatCount: 4,
        inRangeCount: 2,
        missedCount: 0,
        pendingCount: 1,
        hitRatePct: 100,
        avgVariancePct: 2.3,
        managementStyle: 'Conservative',
        recentTrend: 'Stable',
      } as never,
    });

    assert.equal(saved.length, 1);
    assert.equal(saved[0].filename, 'equitypeerpace-memo-persistent.pdf');
    assert.equal(saved[0].header, '%PDF-');
    assert.ok(saved[0].size > 1500);
  });
});

test('exportStockResearchMemoPdf handles empty notes and null credibility safely', () => {
  withPatchedJsPdfSave((saved) => {
    const peer = makeMinimalPeer('WIPRO');
    exportStockResearchMemoPdf({
      peer,
      note: createEmptyThesisNote('WIPRO'),
      guidance: null,
      credibility: null,
    });

    assert.equal(saved.length, 1);
    assert.equal(saved[0].filename, 'equitypeerpace-memo-wipro.pdf');
    assert.equal(saved[0].header, '%PDF-');
  });
});
