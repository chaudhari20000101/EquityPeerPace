import assert from 'node:assert/strict';
import test from 'node:test';
import { jsPDF } from 'jspdf';
import { exportScenariosToPdf } from './scenarioPdfExport.ts';
import type { PeerScenarioRow } from './valuationScenarios.ts';

function makeScenarioRow(ticker: string, idx = 0): PeerScenarioRow {
  return {
    ticker,
    companyName: `${ticker} Ltd`,
    peerIndex: idx,
    isBank: false,
    cmp: 1250,
    marketCapCr: 50000,
    baseTtmMetric: 43.8,
    currentMultiple: 28.5,
    horizonLabel: 'FY27E',
    source: 'guided',
    multipleMode: 'pe',
    bear: { growthPct: 8, impliedMetric: 47.3, targetMultiple: 22, impliedPrice: 1041, upsidePct: -16.7 },
    base: { growthPct: 14, impliedMetric: 49.9, targetMultiple: 26, impliedPrice: 1298, upsidePct: 3.8 },
    bull: { growthPct: 20, impliedMetric: 52.6, targetMultiple: 30, impliedPrice: 1577, upsidePct: 26.2 },
    riskRewardRatio: 1.57,
    hasCustomOverride: false,
  };
}

async function withPatchedJsPdfSave(
  fn: (saved: Array<{ filename: string; header: string; size: number }>) => Promise<void>,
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
    await fn(saved);
  } finally {
    api.save = origSave;
  }
}

test('exportScenariosToPdf returns early when rows array is empty', async () => {
  await withPatchedJsPdfSave(async (saved) => {
    await exportScenariosToPdf({ rows: [], mode: 'pe', tickers: [] });
    assert.equal(saved.length, 0);
  });
});

test('exportScenariosToPdf generates valid PDF bytes for P/E and EV/EBITDA modes', async () => {
  await withPatchedJsPdfSave(async (saved) => {
    await exportScenariosToPdf({
      rows: [makeScenarioRow('TCS', 0), makeScenarioRow('INFY', 1)],
      mode: 'pe',
      tickers: ['TCS', 'INFY'],
    });
    await exportScenariosToPdf({
      rows: Array.from({ length: 30 }, (_, i) => makeScenarioRow(`STK${i + 1}`, i)),
      mode: 'ev_ebitda',
      tickers: ['STK1', 'STK2', 'STK3', 'STK4', 'STK5'],
    });

    assert.equal(saved.length, 2);
    assert.equal(saved[0].filename, 'equitypeerpace-scenarios-pe-tcs-infy.pdf');
    assert.equal(saved[0].header, '%PDF-');
    assert.ok(saved[0].size > 1000);

    assert.equal(saved[1].filename, 'equitypeerpace-scenarios-ev_ebitda-stk1-stk2-stk3-stk4.pdf');
    assert.equal(saved[1].header, '%PDF-');
    assert.ok(saved[1].size > saved[0].size);
  });
});
