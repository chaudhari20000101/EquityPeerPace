import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, FinancialTable, WeeklyPricePoint } from '../types/financial.ts';
import {
  computeCorrelationTickerOrder,
  computePearsonCorrelation,
  computePriceCorrelationMatrix,
  formatCorrelationValue,
  getCorrelationCellStyle,
  toIsoWeekMondayKey,
} from './priceCorrelationMatrix.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function buildWeeklySeries(
  startIso: string,
  returns: number[],
  dayOffset = 0,
  startPrice = 100
): WeeklyPricePoint[] {
  const startMs = Date.parse(startIso);
  const points: WeeklyPricePoint[] = [];
  let price = startPrice;
  const firstMs = startMs + dayOffset * 86_400_000;
  points.push({
    date: new Date(firstMs).toISOString().slice(0, 10),
    timestamp: firstMs,
    close: price,
  });
  for (let i = 0; i < returns.length; i++) {
    price = Math.round(price * (1 + returns[i]) * 1000) / 1000;
    const ms = firstMs + (i + 1) * 7 * 86_400_000;
    points.push({
      date: new Date(ms).toISOString().slice(0, 10),
      timestamp: ms,
      close: price,
    });
  }
  return points;
}

function makePeerWithPrices(ticker: string, weeklyPrices: WeeklyPricePoint[]): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Ltd`,
    latestPrice: weeklyPrices[weeklyPrices.length - 1]?.close ?? null,
    dayChangePct: 0,
    currency: 'INR',
    fetchedAt: '2026-11-29T00:00:00.000Z',
    weeklyPrices,
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 10000,
        currentPrice: 100,
        high52W: 120,
        low52W: 80,
        stockPE: 30,
        bookValue: 50,
        dividendYieldPct: 1,
        rocePct: 20,
        roePct: 18,
        faceValue: 10,
      },
      quarters: emptyTable(),
      profitLoss: emptyTable(),
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

test('computePearsonCorrelation accurately calculates +1, -1, orthogonal, and guards low overlap / zero variance', () => {
  assert.equal(computePearsonCorrelation([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]), 1);
  assert.equal(computePearsonCorrelation([1, 2, 3, 4, 5], [-1, -2, -3, -4, -5]), -1);
  assert.equal(computePearsonCorrelation([1, -1, 1, -1], [1, 1, -1, -1]), 0);
  // Fewer than MIN_CORRELATION_OVERLAP_WEEKS (4)
  assert.equal(computePearsonCorrelation([1, 2, 3], [1, 2, 3]), null);
  // Constant series (zero variance)
  assert.equal(computePearsonCorrelation([5, 5, 5, 5], [1, 2, 3, 4]), null);
});

test('computePriceCorrelationMatrix aligns weekly returns across slight feed day offsets and extracts basket insights', () => {
  const baseReturns = [0.02, -0.015, 0.03, 0.01, -0.025, 0.04, -0.01, 0.02];
  const inverseReturns = baseReturns.map((r) => -r);
  const uncorrelatedReturns = [0.02, 0.02, -0.02, -0.02, 0.02, 0.02, -0.02, -0.02];

  // ALPHA uses Monday closes, BETA uses Thursday closes (+3 days in same ISO week)
  const alpha = makePeerWithPrices('ALPHA', buildWeeklySeries('2026-09-07', baseReturns, 0));
  const beta = makePeerWithPrices('BETA', buildWeeklySeries('2026-09-07', baseReturns, 3));
  const gamma = makePeerWithPrices('GAMMA', buildWeeklySeries('2026-09-07', inverseReturns, 0));
  const delta = makePeerWithPrices('DELTA', buildWeeklySeries('2026-09-07', uncorrelatedReturns, 0));

  const matrix = computePriceCorrelationMatrix([alpha, beta, gamma, delta], '1Y');

  assert.equal(matrix.hasAnyCorrelation, true);
  assert.equal(matrix.validPairCount, 6);
  assert.equal(matrix.totalPairCount, 6);

  // ALPHA vs BETA should be ~+1.00 despite 3-day intra-week timestamp offset
  assert.equal(matrix.cellsByTicker.ALPHA.BETA.correlation, 1);
  assert.equal(matrix.cellsByTicker.BETA.ALPHA.correlation, 1);
  assert.equal(matrix.cellsByTicker.ALPHA.BETA.overlapWeeks, baseReturns.length);

  // ALPHA vs GAMMA should be ~-1.00
  assert.equal(matrix.cellsByTicker.ALPHA.GAMMA.correlation, -1);

  // Diagonal self-correlation is 1
  assert.equal(matrix.cellsByTicker.ALPHA.ALPHA.isDiagonal, true);
  assert.equal(matrix.cellsByTicker.ALPHA.ALPHA.correlation, 1);

  // Strongest & weakest pair insights
  assert.equal(matrix.strongestPair?.correlation, 1);
  assert.equal(matrix.weakestPair?.correlation, -1);
});

test('computePriceCorrelationMatrix respects lookback windows (1Y vs ALL) and handles insufficient history cleanly', () => {
  // 85 weeks (~1.6 years): first 30 weeks inversely correlated, last 55 weeks (> 52w 1Y) positively correlated
  const first30A = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 0.03 : -0.02));
  const first30B = first30A.map((r) => -r);
  const last55A = Array.from({ length: 55 }, (_, i) => (i % 3 === 0 ? 0.025 : -0.01));
  const last55B = last55A.map((r) => r);

  const pA = makePeerWithPrices('PA', buildWeeklySeries('2025-04-07', [...first30A, ...last55A]));
  const pB = makePeerWithPrices('PB', buildWeeklySeries('2025-04-07', [...first30B, ...last55B]));
  const pShort = makePeerWithPrices('SHORT', buildWeeklySeries('2026-11-02', [0.01, 0.02]));

  const oneYear = computePriceCorrelationMatrix([pA, pB, pShort], '1Y');
  const allTime = computePriceCorrelationMatrix([pA, pB, pShort], 'ALL');

  // Within last 1Y (~52 wks), PA & PB are identically correlated (+1.00)
  assert.equal(oneYear.cellsByTicker.PA.PB.correlation, 1);
  // Over ALL (85 wks including 30 inverse weeks), correlation drops significantly
  assert.ok(
    (allTime.cellsByTicker.PA.PB.correlation ?? 1) < (oneYear.cellsByTicker.PA.PB.correlation ?? 0) - 0.5
  );
  // SHORT has only 2 returns (< 4 minimum) => null
  assert.equal(oneYear.cellsByTicker.PA.SHORT.correlation, null);
  assert.equal(oneYear.validPairCount, 1);
});

test('toIsoWeekMondayKey, getCorrelationCellStyle, and formatCorrelationValue map bands accurately', () => {
  // 2026-11-29 is Sunday -> Monday of that ISO week is 2026-11-23
  assert.equal(toIsoWeekMondayKey(Date.UTC(2026, 10, 29)), '2026-11-23');
  assert.equal(toIsoWeekMondayKey(Date.UTC(2026, 10, 23)), '2026-11-23');

  assert.equal(getCorrelationCellStyle(1, true).band, 'diagonal');
  assert.equal(getCorrelationCellStyle(0.85, false).band, 'strong_pos');
  assert.equal(getCorrelationCellStyle(0.45, false).band, 'mod_pos');
  assert.equal(getCorrelationCellStyle(0.2, false).band, 'mild_pos');
  assert.equal(getCorrelationCellStyle(0.05, false).band, 'neutral');
  assert.equal(getCorrelationCellStyle(-0.2, false).band, 'mild_neg');
  assert.equal(getCorrelationCellStyle(-0.5, false).band, 'mod_neg');
  assert.equal(getCorrelationCellStyle(-0.85, false).band, 'strong_neg');
  assert.equal(getCorrelationCellStyle(null, false).band, 'missing');

  assert.equal(formatCorrelationValue(1, true), '1.00');
  assert.equal(formatCorrelationValue(0.742, false), '+0.74');
  assert.equal(formatCorrelationValue(-0.318, false), '-0.32');
  assert.equal(formatCorrelationValue(null, false), '—');
});

test('computeCorrelationTickerOrder groups strongly correlated peers together in clustered mode', () => {
  const baseReturns = [0.02, -0.015, 0.03, 0.01, -0.025, 0.04, -0.01, 0.02];
  const inverseReturns = baseReturns.map((r) => -r);
  const mildPosReturns = baseReturns.map((r, i) => (i % 2 === 0 ? r : r * 0.25 + 0.01));

  // Put inverse ticker (GAMMA) right in the middle of basket order to verify clustering moves it out
  const alpha = makePeerWithPrices('ALPHA', buildWeeklySeries('2026-09-07', baseReturns));
  const gamma = makePeerWithPrices('GAMMA', buildWeeklySeries('2026-09-07', inverseReturns));
  const beta = makePeerWithPrices('BETA', buildWeeklySeries('2026-09-07', baseReturns));
  const delta = makePeerWithPrices('DELTA', buildWeeklySeries('2026-09-07', mildPosReturns));

  const matrix = computePriceCorrelationMatrix([alpha, gamma, beta, delta], '1Y');

  assert.deepEqual(computeCorrelationTickerOrder(matrix, 'basket'), [
    'ALPHA',
    'GAMMA',
    'BETA',
    'DELTA',
  ]);

  const clustered = computeCorrelationTickerOrder(matrix, 'clustered');
  // ALPHA & BETA (+1.00) must sit adjacent at the front, GAMMA (-1.00) pushed to the end
  assert.equal(clustered.length, 4);
  assert.ok(
    (clustered[0] === 'ALPHA' && clustered[1] === 'BETA') ||
      (clustered[0] === 'BETA' && clustered[1] === 'ALPHA')
  );
  assert.equal(clustered[3], 'GAMMA');

  const byAvg = computeCorrelationTickerOrder(matrix, 'avg_corr');
  assert.equal(byAvg[3], 'GAMMA');
});

