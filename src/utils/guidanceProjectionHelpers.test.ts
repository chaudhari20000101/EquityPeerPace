import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompanyPeerData, ManagementGuidance, ProjectedPeriodColumn } from '../types/financial.ts';
import {
  buildLegacyForwardEntries,
  computeForwardValuationHorizon,
  normalizeMultipleRange,
} from './guidance/guidanceProjectionHelpers.ts';

test('normalizeMultipleRange bounds valid multiples and rejects outliers or non-positive midpoints', () => {
  assert.deepEqual(normalizeMultipleRange(20, 25, 30, 500), { low: 20, mid: 25, high: 30 });
  assert.deepEqual(normalizeMultipleRange(30, 25, 20, 500), { low: 20, mid: 25, high: 30 });
  assert.deepEqual(normalizeMultipleRange(900, 25, -5, 500), { low: 25, mid: 25, high: 25 });
  assert.equal(normalizeMultipleRange(10, 0, 20, 500), null);
  assert.equal(normalizeMultipleRange(10, 600, 20, 500), null);
  assert.equal(normalizeMultipleRange(10, null, 20, 500), null);
});

test('buildLegacyForwardEntries maps legacy targets to yearly structured entries', () => {
  const emptyGuidance = {
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
  } as ManagementGuidance;
  assert.equal(buildLegacyForwardEntries(emptyGuidance), null);

  const populated = {
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: 16, opmPct: 22.5, netProfitGrowthPct: 18, epsTarget: 42 },
  } as ManagementGuidance;
  const built = buildLegacyForwardEntries(populated);
  assert.ok(built);
  assert.equal(built.horizonLabel, 'FY27E');
  assert.equal(built.entries.length, 4);
  assert.deepEqual(
    built.entries.map((e) => e.metric),
    ['sales', 'opm', 'net_profit', 'eps'],
  );
});

test('computeForwardValuationHorizon computes P/E and EV/EBITDA for non-banks and skips EV/EBITDA for banks', () => {
  const col = {
    horizonLabel: 'FY27E',
    periodEndDate: '2027-03-31',
    sales: { low: 1000, mid: 1100, high: 1200 },
    opmPct: { low: 20, mid: 21, high: 22 },
    operatingProfit: { low: 200, mid: 230, high: 260 },
    netProfit: { low: 140, mid: 160, high: 180 },
    eps: { low: 35, mid: 40, high: 45 },
    basisNote: 'Guided',
  } as unknown as ProjectedPeriodColumn;

  const peer = {
    ticker: 'ACME',
    companyName: 'Acme Corp',
    screener: { topRatios: { marketCapCr: 4000, currentPrice: 1000 }, balanceSheet: { headers: [], rows: [] } },
  } as unknown as CompanyPeerData;

  const nonBank = computeForwardValuationHorizon({
    peer,
    col,
    allEntries: [],
    isBank: false,
    mcapCr: 4000,
    currentPrice: 1000,
    latestBorrowings: 600,
  });
  assert.ok(nonBank.forwardPe);
  assert.equal(nonBank.forwardPe.mid, 25);
  assert.ok(nonBank.forwardEvEbitda);
  assert.equal(nonBank.forwardEvEbitda.mid, 20);

  const bank = computeForwardValuationHorizon({
    peer,
    col,
    allEntries: [],
    isBank: true,
    mcapCr: 4000,
    currentPrice: 1000,
    latestBorrowings: 600,
  });
  assert.ok(bank.forwardPe);
  assert.equal(bank.forwardEvEbitda, null);
});
