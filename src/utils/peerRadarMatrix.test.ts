import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, GuidanceCredibilitySummary, ManagementGuidance } from '../types/financial.ts';
import {
  DEFAULT_RADAR_PILLAR_WEIGHTS,
  RADAR_WEIGHTS_STORAGE_KEY,
  computePeerRadarMatrix,
  extractMarginTrendMetrics,
  generatePeerRadarMatrixCsv,
  loadStoredRadarWeights,
  saveStoredRadarWeights,
  sortPeerRadarMatrixRows,
} from './peerRadarMatrix.ts';

function makePeer(opts: {
  ticker: string;
  companyName?: string;
  stockPE?: number | null;
  marketCapCr?: number | null;
  rocePct?: number | null;
  roePct?: number | null;
  borrowingsCr?: number | null;
  qCols?: string[];
  qSales?: Array<number | null>;
  qOp?: Array<number | null>;
  qOpm?: Array<number | null>;
  plCols?: string[];
  plSales?: Array<number | null>;
  plOp?: Array<number | null>;
  plOpm?: Array<number | null>;
}): CompanyPeerData {
  const qCols = opts.qCols ?? [
    'Dec 2024',
    'Mar 2025',
    'Jun 2025',
    'Sep 2025',
    'Dec 2025',
    'Mar 2026',
    'Jun 2026',
    'Sep 2026',
  ];
  const plCols = opts.plCols ?? ['Mar 2024', 'Mar 2025', 'Mar 2026', 'TTM'];

  return {
    ticker: opts.ticker,
    yahooSymbol: `${opts.ticker}.NS`,
    companyName: opts.companyName ?? `${opts.ticker} Ltd`,
    latestPrice: 1000,
    dayChangePct: 0,
    currency: 'INR',
    weeklyPrices: [],
    fetchedAt: '2026-12-20T00:00:00Z',
    screener: {
      ticker: opts.ticker,
      companyName: opts.companyName ?? `${opts.ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${opts.ticker}/`,
      topRatios: {
        marketCapCr: opts.marketCapCr ?? 10000,
        currentPrice: 1000,
        high52W: 1200,
        low52W: 800,
        stockPE: opts.stockPE === undefined ? 25 : opts.stockPE,
        bookValue: 100,
        dividendYieldPct: 1,
        rocePct: opts.rocePct === undefined ? 20 : opts.rocePct,
        roePct: opts.roePct === undefined ? 18 : opts.roePct,
        faceValue: 10,
      },
      quarters: {
        columns: qCols,
        rows: [
          {
            label: 'Sales +',
            values: opts.qSales ?? [100, 100, 100, 100, 120, 120, 120, 120],
            rawValues: [],
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'Operating Profit',
            values: opts.qOp ?? [15, 15, 15, 15, 24, 24, 24, 24],
            rawValues: [],
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: opts.qOpm ?? [15, 15, 15, 15, 20, 20, 20, 20],
            rawValues: [],
            isStrong: false,
            isPercent: true,
          },
        ],
      },
      profitLoss: {
        columns: plCols,
        rows: [
          {
            label: 'Sales +',
            values: opts.plSales ?? [350, 400, 480, 480],
            rawValues: [],
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'Operating Profit',
            values: opts.plOp ?? [50, 60, 96, 96],
            rawValues: [],
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: opts.plOpm ?? [14.3, 15, 20, 20],
            rawValues: [],
            isStrong: false,
            isPercent: true,
          },
        ],
      },
      balanceSheet: {
        columns: ['Mar 2025', 'Mar 2026'],
        rows: [
          {
            label: 'Borrowings +',
            values: [opts.borrowingsCr ?? 500, opts.borrowingsCr ?? 500],
            rawValues: [],
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      cashFlow: { columns: [], rows: [] },
      ratios: {
        columns: ['Mar 2024', 'Mar 2025', 'Mar 2026'],
        rows: [
          {
            label: 'ROCE %',
            values: [16, 18, opts.rocePct ?? 20],
            rawValues: [],
            isStrong: false,
            isPercent: true,
          },
          {
            label: 'ROE %',
            values: [14, 16, opts.roePct ?? 18],
            rawValues: [],
            isStrong: false,
            isPercent: true,
          },
        ],
      },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
  };
}

function makeCred(
  evaluatedCount: number,
  beatCount: number,
  inRangeCount: number,
  missedCount: number,
  managementStyle: GuidanceCredibilitySummary['managementStyle'] = 'Accurate',
): GuidanceCredibilitySummary {
  const hitRatePct =
    evaluatedCount > 0
      ? Math.round(((beatCount + inRangeCount) / evaluatedCount) * 1000) / 10
      : null;
  return {
    evaluatedCount,
    beatCount,
    inRangeCount,
    missedCount,
    hitRatePct,
    managementStyle,
    netRevisionTrend: evaluatedCount > 0 ? 'raised' : 'none',
    latestSalesGrowthRange: null,
    latestSalesDirection: null,
  };
}

test('extractMarginTrendMetrics computes seasonality-free 4Q vs Prior 4Q OPM expansion and annual fallback', () => {
  const expandingPeer = makePeer({
    ticker: 'EXPAND',
    // Prior 4Q: Sales 400, OP 60 -> 15.0%; Recent 4Q: Sales 480, OP 96 -> 20.0% => +5.0 pp
    qSales: [100, 100, 100, 100, 120, 120, 120, 120],
    qOp: [15, 15, 15, 15, 24, 24, 24, 24],
    qOpm: [15, 15, 15, 15, 20, 20, 20, 20],
  });

  const m1 = extractMarginTrendMetrics(expandingPeer);
  assert.equal(m1.ttmOpmPct, 20);
  assert.equal(m1.priorOpmPct, 15);
  assert.equal(m1.opmDeltaYoYPp, 5);
  assert.equal(m1.opmPeriodBasis, '4Q vs Prior 4Q');

  // Compact quarterly table (< 8 quarters) falls back to annual P&L TTM vs latest FY
  const fallbackPeer = makePeer({
    ticker: 'ANNUAL',
    qCols: ['Jun 2026', 'Sep 2026'],
    qSales: [100, 110],
    qOp: [18, 22],
    qOpm: [18, 20],
    plCols: ['Mar 2025', 'Mar 2026', 'TTM'],
    plSales: [300, 400, 420],
    plOp: [42, 64, 79.8],
    plOpm: [14, 16, 19],
  });

  const m2 = extractMarginTrendMetrics(fallbackPeer);
  assert.equal(m2.priorOpmPct, 16);
  assert.equal(m2.opmPeriodBasis, 'TTM vs Mar 2026');
  assert.ok(m2.opmDeltaYoYPp !== null && Math.abs(m2.opmDeltaYoYPp - 3) <= 0.2);
});

test('computePeerRadarMatrix scores all 4 pillars across peers and keeps unrated guidance null', () => {
  // Alpha: cheapest P/E (15x), highest RoCE (32%) & ROE (28%), expanding OPM (+4pp, 24% OPM), 100% guidance hit
  const alpha = makePeer({
    ticker: 'ALPHA',
    stockPE: 15,
    marketCapCr: 15000,
    borrowingsCr: 0,
    rocePct: 32,
    roePct: 28,
    qSales: [100, 100, 100, 100, 125, 125, 125, 125],
    qOp: [20, 20, 20, 20, 30, 30, 30, 30], // 20% -> 24% (+4pp)
    qOpm: [20, 20, 20, 20, 24, 24, 24, 24],
    plSales: [400, 400, 500, 500],
    plOp: [80, 80, 120, 120],
    plOpm: [20, 20, 24, 24],
  });

  // Beta: expensive P/E (60x) & EV/EBITDA (225x), lowest RoCE (10%) & ROE (9%), contracting OPM (-3pp, 10% OPM), unrated guidance
  const beta = makePeer({
    ticker: 'BETA',
    stockPE: 60,
    marketCapCr: 8000,
    borrowingsCr: 1000,
    rocePct: 10,
    roePct: 9,
    qSales: [100, 100, 100, 100, 100, 100, 100, 100],
    qOp: [13, 13, 13, 13, 10, 10, 10, 10], // 13% -> 10% (-3pp)
    qOpm: [13, 13, 13, 13, 10, 10, 10, 10],
    plSales: [400, 400, 400, 400],
    plOp: [52, 52, 40, 40],
    plOpm: [13, 13, 10, 10],
  });

  // Gamma: mid valuation (30x), mid RoCE (20%) & ROE (18%), flat OPM (0pp, 16% OPM), 50% hit rate
  const gamma = makePeer({
    ticker: 'GAMMA',
    stockPE: 30,
    marketCapCr: 12000,
    borrowingsCr: 200,
    rocePct: 20,
    roePct: 18,
    qSales: [100, 100, 100, 100, 110, 110, 110, 110],
    qOp: [16, 16, 16, 16, 17.6, 17.6, 17.6, 17.6], // 16% -> 16% (0pp)
    qOpm: [16, 16, 16, 16, 16, 16, 16, 16],
    plSales: [400, 400, 440, 440],
    plOp: [64, 64, 70.4, 70.4],
    plOpm: [16, 16, 16, 16],
  });

  const credibilityByTicker: Record<string, GuidanceCredibilitySummary> = {
    ALPHA: makeCred(4, 3, 1, 0, 'Conservative'),
    BETA: makeCred(0, 0, 0, 0, 'Unrated'),
    GAMMA: makeCred(4, 1, 1, 2, 'Aggressive'),
  };

  const result = computePeerRadarMatrix(
    [alpha, beta, gamma],
    credibilityByTicker,
    {} as Record<string, ManagementGuidance>,
  );

  assert.equal(result.isSinglePeer, false);
  assert.equal(result.hasAnyData, true);
  assert.equal(result.pillarAxes.length, 4);
  assert.equal(result.subMetricAxes.length, 7);

  const rAlpha = result.rows.find((r) => r.ticker === 'ALPHA')!;
  const rBeta = result.rows.find((r) => r.ticker === 'BETA')!;
  const rGamma = result.rows.find((r) => r.ticker === 'GAMMA')!;

  assert.equal(rAlpha.valuationScore, 100);
  assert.equal(rAlpha.capitalReturnScore, 100);
  assert.equal(rAlpha.marginTrendScore, 100);
  assert.equal(rAlpha.guidanceScore, 100);
  assert.equal(rAlpha.compositeScore, 100);
  assert.equal(rAlpha.ratedPillarCount, 4);

  assert.equal(rBeta.valuationScore, 0);
  assert.equal(rBeta.capitalReturnScore, 0);
  assert.equal(rBeta.marginTrendScore, 0);
  assert.equal(rBeta.guidanceScore, null);
  assert.equal(rBeta.ratedPillarCount, 3);

  assert.equal(rGamma.guidanceScore, 50);
  assert.equal(rGamma.valuationScore, 50);
  assert.equal(rGamma.capitalReturnScore, 50);
  assert.equal(rGamma.marginTrendScore, 50);

  // Sorting places nulls last even in ascending mode
  const sortedByGuidanceAsc = sortPeerRadarMatrixRows(result.rows, 'guidanceScore', 'asc');
  assert.deepEqual(
    sortedByGuidanceAsc.map((r) => r.ticker),
    ['GAMMA', 'ALPHA', 'BETA'],
  );

  const sortedCompositeDesc = sortPeerRadarMatrixRows(result.rows, 'compositeScore', 'desc');
  assert.equal(sortedCompositeDesc[0].ticker, 'ALPHA');
  assert.equal(sortedCompositeDesc[sortedCompositeDesc.length - 1].ticker, 'BETA');
});

test('computePeerRadarMatrix handles empty and single-peer baskets cleanly and exports safe CSV', () => {
  const empty = computePeerRadarMatrix([], {});
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.hasAnyData, false);

  const solo = makePeer({
    ticker: 'SOLO',
    companyName: '=HYPERLINK("bad")',
    stockPE: 28,
    rocePct: 24,
    roePct: 20,
  });
  const single = computePeerRadarMatrix([solo], {
    SOLO: makeCred(5, 2, 2, 1, 'Accurate'),
  });

  assert.equal(single.isSinglePeer, true);
  assert.equal(single.rows[0].valuationScore, 50);
  assert.equal(single.rows[0].capitalReturnScore, 50);
  assert.equal(single.rows[0].marginTrendScore, 50);
  assert.equal(single.rows[0].guidanceScore, 80); // exact 4/5 = 80%

  const csv = generatePeerRadarMatrixCsv(single.rows, {
    valuation: 40,
    capital_return: 30,
    margin_trend: 20,
    guidance: 10,
  });
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes('80'));
  assert.ok(csv.includes('Val 40% / RoCE 30% / OPM 20% / Guid 10%'));
});

test('computePeerRadarMatrix re-weights composite scores cleanly and ignores unrated pillars', () => {
  // Peer A: cheap valuation (100), lower RoCE (0)
  // Peer B: expensive valuation (0), high RoCE (100), unrated guidance
  const a = makePeer({
    ticker: 'VALUECO',
    stockPE: 10,
    marketCapCr: 1000,
    borrowingsCr: 0,
    rocePct: 8,
    roePct: 7,
    qSales: [100, 100, 100, 100, 100, 100, 100, 100],
    qOp: [15, 15, 15, 15, 10, 10, 10, 10], // 15% -> 10% (-5pp)
    qOpm: [15, 15, 15, 15, 10, 10, 10, 10],
    plSales: [400, 400, 400, 400],
    plOp: [60, 60, 40, 40],
    plOpm: [15, 15, 10, 10],
  });
  const b = makePeer({
    ticker: 'QUALCO',
    stockPE: 60,
    marketCapCr: 6000,
    borrowingsCr: 0,
    rocePct: 38,
    roePct: 30,
    qSales: [100, 100, 100, 100, 100, 100, 100, 100],
    qOp: [20, 20, 20, 20, 25, 25, 25, 25], // 20% -> 25% (+5pp)
    qOpm: [20, 20, 20, 20, 25, 25, 25, 25],
    plSales: [400, 400, 400, 400],
    plOp: [80, 80, 100, 100],
    plOpm: [20, 20, 25, 25],
  });

  // Under heavy Valuation weight (80/10/10/0), VALUECO wins
  const valueTilted = computePeerRadarMatrix(
    [a, b],
    { VALUECO: makeCred(0, 0, 0, 0, 'Unrated'), QUALCO: makeCred(0, 0, 0, 0, 'Unrated') },
    {},
    { valuation: 80, capital_return: 10, margin_trend: 10, guidance: 0 },
  );
  const vVal = valueTilted.rows.find((r) => r.ticker === 'VALUECO')!;
  const qVal = valueTilted.rows.find((r) => r.ticker === 'QUALCO')!;
  assert.ok((vVal.compositeScore ?? 0) > (qVal.compositeScore ?? 0));

  // Under heavy Quality weight (10/80/10/0), QUALCO wins and unrated guidance does not penalize it
  const qualityTilted = computePeerRadarMatrix(
    [a, b],
    { VALUECO: makeCred(0, 0, 0, 0, 'Unrated'), QUALCO: makeCred(0, 0, 0, 0, 'Unrated') },
    {},
    { valuation: 10, capital_return: 80, margin_trend: 10, guidance: 0 },
  );
  const vQual = qualityTilted.rows.find((r) => r.ticker === 'VALUECO')!;
  const qQual = qualityTilted.rows.find((r) => r.ticker === 'QUALCO')!;
  assert.ok((qQual.compositeScore ?? 0) > (vQual.compositeScore ?? 0));
  assert.equal(qQual.guidanceScore, null);
  assert.equal(qQual.compositeScore, 90); // (0*10 + 100*80 + 100*10) / 100 = 90

  // Zero-weight guard: all rated pillar weights set to 0 falls back to equal mean over rated pillars
  const zeroWeighted = computePeerRadarMatrix(
    [a, b],
    {},
    {},
    { valuation: 0, capital_return: 0, margin_trend: 0, guidance: 0 },
  );
  assert.ok(zeroWeighted.rows[0].compositeScore !== null);
});

test('loadStoredRadarWeights and saveStoredRadarWeights persist, sanitize, and fallback safely', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  (globalThis as { window?: unknown }).window = { localStorage: mockLocalStorage };

  try {
    assert.deepEqual(loadStoredRadarWeights(), DEFAULT_RADAR_PILLAR_WEIGHTS);

    store.set(RADAR_WEIGHTS_STORAGE_KEY, '{not-valid-json');
    assert.deepEqual(loadStoredRadarWeights(), DEFAULT_RADAR_PILLAR_WEIGHTS);

    saveStoredRadarWeights({
      valuation: -10,
      capital_return: 140,
      margin_trend: 30,
      guidance: 15,
    });

    const loaded = loadStoredRadarWeights();
    assert.deepEqual(loaded, {
      valuation: 0,
      capital_return: 100,
      margin_trend: 30,
      guidance: 15,
    });
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

