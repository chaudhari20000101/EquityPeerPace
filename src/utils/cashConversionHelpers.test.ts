import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBarComparisonData,
  fmtDays,
  fmtPct,
  pctTone,
  sortCashConversionSummaries,
} from '../components/cashConversion/cashConversionHelpers.ts';
import type { PeerCashConversionSummary } from './cashWorkingCapital.ts';

function makeSummary(
  ticker: string,
  overrides: Partial<PeerCashConversionSummary> = {},
): PeerCashConversionSummary {
  return {
    ticker,
    companyName: ticker,
    peerIndex: 0,
    isBank: false,
    latestPeriodLabel: 'Mar 2026',
    salesCr: 1000,
    ebitdaCr: 200,
    patCr: 120,
    cfoCr: 100,
    capexCr: 20,
    fcfCr: 80,
    cfoToEbitdaPct: 50,
    cfoToPatPct: 83,
    fcfToPatPct: 67,
    fcfMarginPct: 8,
    avg3yCfoToPatPct: 80,
    debtorDays: 30,
    inventoryDays: 40,
    daysPayable: 25,
    cashConversionCycle: 45,
    cccDeltaYoy: -5,
    workingCapitalDays: 40,
    wcDeltaYoy: -2,
    ...overrides,
  };
}

describe('cashConversionHelpers', () => {
  it('formats percentages, days, and threshold tones', () => {
    assert.equal(fmtPct(87.4), '87%');
    assert.equal(fmtPct(null), '—');
    assert.equal(fmtDays(42.6), '43d');
    assert.equal(fmtDays(null), '—');
    assert.match(pctTone(90), /emerald/);
    assert.match(pctTone(40), /amber/);
    assert.match(pctTone(null), /slate-400/);
  });

  it('sorts summaries with nulls pinned last in both directions', () => {
    const items = [
      makeSummary('ALPHA', { cfoToPatPct: 60 }),
      makeSummary('BETA', { cfoToPatPct: null }),
      makeSummary('GAMMA', { cfoToPatPct: 110 }),
    ];
    assert.deepEqual(
      sortCashConversionSummaries(items, 'cfoToPatPct', 'desc').map((x) => x.ticker),
      ['GAMMA', 'ALPHA', 'BETA'],
    );
    assert.deepEqual(
      sortCashConversionSummaries(items, 'cfoToPatPct', 'asc').map((x) => x.ticker),
      ['ALPHA', 'GAMMA', 'BETA'],
    );
  });

  it('excludes banks and clamps bar comparison metrics to [-100, 250]', () => {
    const out = buildBarComparisonData([
      makeSummary('HDFCBANK', { isBank: true, cfoToPatPct: 100 }),
      makeSummary('TRENT', { cfoToPatPct: 320, fcfToPatPct: -140 }),
    ]);
    assert.deepEqual(out, [{ ticker: 'TRENT', cfoToPatPct: 250, fcfToPatPct: -100 }]);
  });
});
