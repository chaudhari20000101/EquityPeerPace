import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CompanyPeerData,
  CustomFormulaMetric,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  BUILT_IN_CHART_LAYOUTS,
  computeValuationBandStats,
  evaluateFormulaExpression,
  isValuationBandSupportedMetric,
  validateCustomFormula,
} from './chartEnhancements.ts';
import {
  BUILTIN_METRIC_KEYS,
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  getAvailableMetricOptions,
  getMetricDefinition,
} from './valuation.ts';
import { buildCrossPeerGuidanceScorecard } from './guidance.ts';

function makePeer(ticker: string, opts?: { salesMult?: number; npMult?: number }): CompanyPeerData {
  const salesMult = opts?.salesMult ?? 1;
  const npMult = opts?.npMult ?? 1;
  const startMs = Date.UTC(2024, 0, 5);
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const weeklyPrices = Array.from({ length: 100 }, (_, i) => {
    const ts = startMs + i * weekMs;
    const d = new Date(ts);
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
    return { date, timestamp: ts, close: 1000 + i * 5 };
  });

  const qCols = ['Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025'];
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Ltd`,
    latestPrice: weeklyPrices[weeklyPrices.length - 1].close,
    dayChangePct: 0.4,
    currency: 'INR',
    weeklyPrices,
    fetchedAt: '2025-11-30T00:00:00.000Z',
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/`,
      topRatios: {
        marketCapCr: 25000,
        currentPrice: weeklyPrices[weeklyPrices.length - 1].close,
        high52W: 1600,
        low52W: 950,
        stockPE: 40,
        bookValue: 250,
        dividendYieldPct: 0.4,
        rocePct: 22,
        roePct: 19,
        faceValue: 1,
      },
      quarters: {
        columns: qCols,
        rows: [
          {
            label: 'Sales',
            values: [1000, 1100, 1200, 1300].map((v) => v * salesMult),
            rawValues: ['1000', '1100', '1200', '1300'],
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: [18, 19, 20, 21],
            rawValues: ['18%', '19%', '20%', '21%'],
            isStrong: false,
            isPercent: true,
          },
          {
            label: 'Net Profit',
            values: [100, 110, 120, 130].map((v) => v * npMult),
            rawValues: ['100', '110', '120', '130'],
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'EPS in Rs',
            values: [10, 11, 12, 13],
            rawValues: ['10', '11', '12', '13'],
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025', 'TTM'],
        rows: [
          { label: 'Sales', values: [3800, 4200, 4600].map((v) => v * salesMult), rawValues: [], isStrong: false, isPercent: false },
          { label: 'OPM %', values: [18, 19, 20], rawValues: [], isStrong: false, isPercent: true },
          { label: 'Net Profit', values: [380, 420, 460].map((v) => v * npMult), rawValues: [], isStrong: true, isPercent: false },
          { label: 'EPS in Rs', values: [38, 42, 46], rawValues: [], isStrong: false, isPercent: false },
        ],
      },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: [
          { label: 'ROCE %', values: [20, 22], rawValues: ['20%', '22%'], isStrong: false, isPercent: true },
          { label: 'ROE %', values: [17, 19], rawValues: ['17%', '19%'], isStrong: false, isPercent: true },
        ],
      },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
  };
}

test('computeValuationBandStats computes median, ±1σ, and zScore while ignoring future points', () => {
  assert.equal(isValuationBandSupportedMetric('hist_pe'), true);
  assert.equal(isValuationBandSupportedMetric('val_fwd_pe'), true);
  assert.equal(isValuationBandSupportedMetric('q_sales'), false);

  const rows = [
    { hist: false, A: 20 },
    { isFuture: false, A: 22 },
    { isFuture: false, A: 24 },
    { isFuture: false, A: 26 },
    { isFuture: false, A: 28 },
    // Future guided point should not shift historical distribution
    { isFuture: true, A: 80 },
  ];

  const stats = computeValuationBandStats(rows, 'A', 'hist_pe');
  assert.ok(stats);
  assert.equal(stats.sampleCount, 5);
  assert.equal(stats.current, 28);
  assert.equal(stats.median, 24);
  assert.equal(stats.mean, 24);
  assert.equal(stats.p25, 22);
  assert.equal(stats.p75, 26);
  // Population SD of [20,22,24,26,28] = sqrt((16+4+0+4+16)/5) = sqrt(8) = 2.83
  assert.equal(stats.stdDev, 2.83);
  assert.equal(stats.upper1Sd, 26.83);
  assert.equal(stats.lower1Sd, 21.17);
  assert.equal(stats.zScore, 1.41);

  assert.equal(computeValuationBandStats([{ A: 20 }, { A: 22 }], 'A', 'hist_pe'), null);
  assert.equal(computeValuationBandStats(rows, 'A', 'q_sales'), null);
});

test('safe recursive-descent formula parser validates syntax, dependencies, and guards division by zero', () => {
  const validKeys = new Set(BUILTIN_METRIC_KEYS);

  const ok = validateCustomFormula('(q_net_profit / q_sales) * 100', validKeys);
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.dependencies.sort(), ['q_net_profit', 'q_sales']);

  const unknownKey = validateCustomFormula('q_sales / unknown_metric', validKeys);
  assert.equal(unknownKey.valid, false);
  assert.match(unknownKey.error ?? '', /unknown_metric/i);

  const noIdent = validateCustomFormula('10 + 20 * 2', validKeys);
  assert.equal(noIdent.valid, false);

  const badParen = validateCustomFormula('(q_sales + 5', validKeys);
  assert.equal(badParen.valid, false);

  // Precedence & evaluation checks
  assert.equal(
    evaluateFormulaExpression('10 + 2 * 5 + (-q_sales / 100)', { q_sales: 500 }),
    15,
  );
  assert.equal(
    evaluateFormulaExpression('(q_net_profit / q_sales) * 100', { q_net_profit: 130, q_sales: 1300 }),
    10,
  );
  // Division by zero and missing operands safely return null
  assert.equal(evaluateFormulaExpression('q_net_profit / q_sales', { q_net_profit: 100, q_sales: 0 }), null);
  assert.equal(evaluateFormulaExpression('q_net_profit / q_sales', { q_net_profit: 100 }), null);
});

test('custom formula metrics integrate cleanly into getAvailableMetricOptions and buildAlignedPaneData', () => {
  const peerA = makePeer('ALPHA', { salesMult: 1, npMult: 1 }); // Qtr NPM = 10% flat
  const customNpm: CustomFormulaMetric = {
    id: 'cm-q-npm',
    key: 'custom_q_npm',
    label: 'Quarterly Net Margin (%)',
    shortLabel: 'Qtr NPM %',
    formula: '(q_net_profit / q_sales) * 100',
    unit: '%',
    description: 'Quarterly PAT / Sales * 100',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const options = getAvailableMetricOptions([peerA], [customNpm]);
  const found = options.find((o) => o.key === 'custom_q_npm');
  assert.ok(found);
  assert.equal(found.category, 'Custom Ratios');

  const def = getMetricDefinition('custom_q_npm', [customNpm]);
  assert.equal(def.label, 'Quarterly Net Margin (%)');
  assert.equal(def.isStepSeries, true);

  const timeline = buildMasterWeeklyTimeline([peerA], '3y');
  const alignedRaw = buildAlignedPaneData({
    peers: [peerA],
    timeline,
    metric: 'custom_q_npm',
    fairComparison: false,
    reportingLagDays: 0,
    customMetrics: [customNpm],
  });

  const populatedValues = alignedRaw
    .map((r) => r.ALPHA)
    .filter((v): v is number => typeof v === 'number');
  assert.ok(populatedValues.length > 0);
  assert.ok(populatedValues.every((v) => Math.abs(v - 10) < 0.01));

  // Built-in layouts strictly reference valid built-in keys
  const builtInSet = new Set<string>(BUILTIN_METRIC_KEYS);
  for (const layout of BUILT_IN_CHART_LAYOUTS) {
    assert.ok(layout.metrics.length >= 2);
    for (const m of layout.metrics) {
      assert.ok(builtInSet.has(m), `Layout "${layout.name}" contains unknown key ${m}`);
    }
  }
});

test('buildCrossPeerGuidanceScorecard aggregates multi-peer hit rates, metric breakdowns, drift, and 4Q strips', () => {
  const peerA = makePeer('ALPHA');
  const peerB = makePeer('BETA');
  const peerC = makePeer('GAMMA');

  // ALPHA: Beat Dec 2024 Sales (actual 1000 vs guided 850-900) and In-Range Sep 2025 OPM (actual 21% vs 20.5-21.5%)
  const alphaGuidance: ManagementGuidance = {
    ticker: 'ALPHA',
    companyName: 'ALPHA Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: 18, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      {
        id: 'a-s-dec24',
        metric: 'sales',
        frequency: 'quarterly',
        periodLabel: 'Dec 2024',
        periodEndDate: '2024-12-31',
        valueType: 'absolute_cr',
        currentRange: { low: 850, mid: 875, high: 900 },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
      {
        id: 'a-o-sep25',
        metric: 'opm',
        frequency: 'quarterly',
        periodLabel: 'Sep 2025',
        periodEndDate: '2025-09-30',
        valueType: 'margin_pct',
        currentRange: { low: 20.5, mid: 21.0, high: 21.5 },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
      {
        id: 'a-s-fy27',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'growth_pct',
        currentRange: { low: 16, mid: 18, high: 20 },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      },
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concalls',
    extractedAt: '2025-11-30T00:00:00.000Z',
  };

  // BETA: Missed Mar 2025 PAT (actual 110 vs guided 150-170)
  const betaGuidance: ManagementGuidance = {
    ticker: 'BETA',
    companyName: 'BETA Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      {
        id: 'b-p-mar25',
        metric: 'net_profit',
        frequency: 'quarterly',
        periodLabel: 'Mar 2025',
        periodEndDate: '2025-03-31',
        valueType: 'absolute_cr',
        currentRange: { low: 150, mid: 160, high: 170 },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concalls',
    extractedAt: '2025-11-30T00:00:00.000Z',
  };

  const rows = buildCrossPeerGuidanceScorecard([peerA, peerB, peerC], {
    ALPHA: alphaGuidance,
    BETA: betaGuidance,
  });

  assert.equal(rows.length, 3);
  const alphaRow = rows.find((r) => r.ticker === 'ALPHA')!;
  const betaRow = rows.find((r) => r.ticker === 'BETA')!;
  const gammaRow = rows.find((r) => r.ticker === 'GAMMA')!;

  assert.equal(alphaRow.evaluatedCount, 2);
  assert.equal(alphaRow.beatCount, 1);
  assert.equal(alphaRow.inRangeCount, 1);
  assert.equal(alphaRow.missedCount, 0);
  assert.equal(alphaRow.hitRatePct, 100);
  assert.equal(alphaRow.reliabilityTier, 'High');
  assert.equal(alphaRow.metricVerdicts.sales?.hits, 1);
  assert.equal(alphaRow.metricVerdicts.opm?.hits, 1);
  assert.ok(alphaRow.quarterVerdicts[0].primaryEntryId === 'a-s-dec24');
  assert.ok(alphaRow.quarterVerdicts[3].primaryEntryId === 'a-o-sep25');
  assert.equal(alphaRow.latestSalesRange?.mid, 18);

  assert.equal(betaRow.evaluatedCount, 1);
  assert.equal(betaRow.missedCount, 1);
  assert.equal(betaRow.hitRatePct, 0);
  assert.equal(betaRow.reliabilityTier, 'Low');
  assert.equal(betaRow.metricVerdicts.net_profit?.missed, 1);
  assert.ok(betaRow.avgDriftPct !== null && betaRow.avgDriftPct < 0);

  assert.equal(gammaRow.evaluatedCount, 0);
  assert.equal(gammaRow.hitRatePct, null);
  assert.equal(gammaRow.reliabilityTier, 'Unrated');
});
