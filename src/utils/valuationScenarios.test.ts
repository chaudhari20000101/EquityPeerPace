import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import {
  buildChartEventMarkers,
  buildValuationGrowthScatter,
  computePeerScenarioRow,
  generateScenariosCsv,
  generateScatterCsv,
} from './valuationScenarios.ts';
import {
  buildSingleStockGuidancePrompt,
  getSectorProfileByArchetype,
  SECTOR_TEMPLATE_OPTIONS,
} from './guidancePrompt.ts';

function makeMockPeer(
  ticker: string,
  opts: {
    cmp: number;
    pe: number;
    mcapCr: number;
    sales?: number[];
    op?: number[];
    np?: number[];
    eps?: number[];
    roePct?: number;
    rocePct?: number;
    bookValue?: number;
    borrowings?: number;
  },
): CompanyPeerData {
  const cols = ['Mar 2023', 'Mar 2024', 'Mar 2025', 'Mar 2026', 'TTM'];
  const sales = opts.sales ?? [1000, 1200, 1450, 1750, 1800];
  const op = opts.op ?? [200, 240, 290, 350, 360];
  const np = opts.np ?? [120, 150, 185, 225, 230];
  const eps = opts.eps ?? [12, 15, 18.5, 22.5, 23];
  const opm = sales.map((s, i) => Math.round((op[i] / s) * 1000) / 10);
  const mkRow = (label: string, values: number[], isPercent = false) => ({
    label,
    values,
    rawValues: values.map(String),
    isStrong: false,
    isPercent,
  });

  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Limited`,
    latestPrice: opts.cmp,
    dayChangePct: 0.4,
    currency: 'INR',
    weeklyPrices: [
      { date: '2025-11-10', timestamp: Date.parse('2025-11-10T00:00:00Z'), close: opts.cmp * 0.9 },
      { date: '2026-02-16', timestamp: Date.parse('2026-02-16T00:00:00Z'), close: opts.cmp * 0.95 },
      { date: '2026-05-11', timestamp: Date.parse('2026-05-11T00:00:00Z'), close: opts.cmp },
    ],
    screener: {
      ticker,
      companyName: `${ticker} Limited`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/`,
      topRatios: {
        marketCapCr: opts.mcapCr,
        currentPrice: opts.cmp,
        high52W: opts.cmp * 1.15,
        low52W: opts.cmp * 0.75,
        stockPE: opts.pe,
        bookValue: opts.bookValue ?? 120,
        dividendYieldPct: 1.0,
        rocePct: opts.rocePct ?? 24,
        roePct: opts.roePct ?? 19,
        faceValue: 1,
      },
      quarters: {
        columns: ['Jun 2025', 'Sep 2025', 'Dec 2025', 'Mar 2026'],
        rows: [
          mkRow('Sales +', [400, 430, 460, 510]),
          mkRow('Operating Profit', [80, 86, 92, 102]),
          mkRow('OPM %', [20, 20, 20, 20], true),
          mkRow('Net Profit +', [50, 55, 60, 65]),
          mkRow('EPS in Rs', [5, 5.5, 6, 6.5]),
        ],
      },
      profitLoss: {
        columns: cols,
        rows: [
          mkRow('Sales +', sales),
          mkRow('Operating Profit', op),
          mkRow('OPM %', opm, true),
          mkRow('Net Profit +', np),
          mkRow('EPS in Rs', eps),
        ],
      },
      balanceSheet: {
        columns: ['Mar 2026'],
        rows: [mkRow('Borrowings +', [opts.borrowings ?? 100])],
      },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
    fetchedAt: '2026-06-01T00:00:00Z',
  };
}

test('buildValuationGrowthScatter computes quadrants, basket medians, and CSV output', () => {
  const peerA = makeMockPeer('ALPHA', { cmp: 500, pe: 20, mcapCr: 10000, sales: [1000, 1200, 1400, 1600, 2200] });
  const peerB = makeMockPeer('BETA', { cmp: 900, pe: 40, mcapCr: 25000, sales: [1000, 1100, 1200, 1300, 1700] });
  const peerC = makeMockPeer('GAMMA', { cmp: 300, pe: 15, mcapCr: 4000, sales: [1000, 1020, 1040, 1050, 1060] });
  const peerD = makeMockPeer('DELTA', { cmp: 1200, pe: 55, mcapCr: 18000, sales: [1000, 1050, 1080, 1100, 1120] });

  const res = buildValuationGrowthScatter({
    peers: [peerA, peerB, peerC, peerD],
    xMetric: 'ttm_pe',
    yMetric: 'sales_growth_yoy',
  });

  assert.equal(res.points.length, 4);
  assert.equal(res.omittedTickers.length, 0);
  // Medians: P/E [15,20,40,55] -> 30
  assert.equal(res.medianX, 30);

  const alpha = res.points.find((p) => p.ticker === 'ALPHA')!;
  const delta = res.points.find((p) => p.ticker === 'DELTA')!;
  assert.equal(alpha.quadrant, 'ideal'); // low P/E, high growth
  assert.equal(delta.quadrant, 'caution'); // high P/E, low growth

  const csv = generateScatterCsv(res);
  assert.match(csv, /^Ticker,Company,/);
  assert.match(csv, /ALPHA/);
  assert.match(csv, /DELTA/);
});

test('computePeerScenarioRow derives guided and custom Bull/Base/Bear targets in P/E and EV/EBITDA modes', () => {
  const peer = makeMockPeer('ALPHA', { cmp: 500, pe: 25, mcapCr: 5000, eps: [12, 14, 17, 19, 20], borrowings: 200 });
  const guidance: ManagementGuidance = {
    ticker: 'ALPHA',
    companyName: 'ALPHA Limited',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: 26 },
    entries: [
      {
        id: 'e-eps-fy27',
        metric: 'eps',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'eps_inr',
        currentRange: { low: 24, mid: 26, high: 28 },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      },
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concall',
    extractedAt: '2026-05-01T00:00:00Z',
  };

  const guidedPe = computePeerScenarioRow({
    peer,
    peerIndex: 0,
    guidance,
    mode: 'pe',
  });
  assert.ok(guidedPe);
  assert.equal(guidedPe.source, 'guided');
  assert.equal(guidedPe.horizonLabel, 'FY27E');
  assert.ok(guidedPe.bull.impliedPrice > guidedPe.base.impliedPrice);
  assert.ok(guidedPe.base.impliedPrice > guidedPe.bear.impliedPrice);

  const customPe = computePeerScenarioRow({
    peer,
    peerIndex: 0,
    guidance,
    mode: 'pe',
    override: { baseGrowthPct: 20, baseMultiple: 30 },
  });
  assert.ok(customPe);
  assert.equal(customPe.source, 'custom');
  assert.equal(customPe.base.impliedPrice, Math.round(20 * 1.2 * 30));

  const evRow = computePeerScenarioRow({
    peer,
    peerIndex: 0,
    guidance: null,
    mode: 'ev_ebitda',
  });
  assert.ok(evRow);
  assert.equal(evRow.multipleMode, 'ev_ebitda');
  assert.ok(evRow.base.impliedPrice > 0);

  const csv = generateScenariosCsv([guidedPe]);
  assert.match(csv, /Risk\/Reward Ratio/);
  assert.match(csv, /ALPHA/);
});

test('buildChartEventMarkers extracts revision and earnings pins aligned to visible timeline dates', () => {
  const peer = makeMockPeer('ALPHA', { cmp: 500, pe: 25, mcapCr: 5000 });
  const guidance: ManagementGuidance = {
    ticker: 'ALPHA',
    companyName: 'ALPHA Limited',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: 18, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      {
        id: 'rev-entry-1',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'growth_pct',
        currentRange: { low: 17, mid: 18, high: 19 },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [
          {
            id: 'r1',
            asOfQuarter: 'Q1 FY26',
            reportedDate: '2025-08-12',
            low: 12,
            mid: 13,
            high: 14,
            direction: 'initial',
            sourceType: 'concall',
            sourceTitle: 'Q1 FY26 Earnings Call',
            quote: 'Initial FY27 sales growth outlook of 12-14%.',
          },
          {
            id: 'r2',
            asOfQuarter: 'Q2 FY26',
            reportedDate: '2025-11-12',
            low: 17,
            mid: 18,
            high: 19,
            direction: 'raised',
            sourceType: 'concall',
            sourceTitle: 'Q2 FY26 Earnings Call',
            quote: 'Raising FY27 sales growth outlook to 17-19%.',
          },
        ],
      },
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concall',
    extractedAt: '2026-05-01T00:00:00Z',
  };

  const visibleDates = [
    { date: '2025-11-10', timestamp: Date.parse('2025-11-10T00:00:00Z') },
    { date: '2026-02-16', timestamp: Date.parse('2026-02-16T00:00:00Z') },
    { date: '2026-05-11', timestamp: Date.parse('2026-05-11T00:00:00Z') },
  ];

  const markers = buildChartEventMarkers({
    peers: [peer],
    visibleDates,
    guidanceByTicker: { ALPHA: guidance },
    reportingLagDays: 45,
    focalTicker: 'ALPHA',
  });

  const revMarker = markers.find((m) => m.kind === 'guidance_revision');
  assert.ok(revMarker);
  assert.equal(revMarker.date, '2025-11-10');
  assert.equal(revMarker.direction, 'raised');
  assert.equal(revMarker.entryId, 'rev-entry-1');

  assert.ok(markers.some((m) => m.kind === 'earnings'));
});

test('sector-specific external LLM prompt templates apply override archetype, flags, and custom focus', () => {
  const peer = makeMockPeer('ALPHA', { cmp: 500, pe: 25, mcapCr: 5000 });
  assert.ok(SECTOR_TEMPLATE_OPTIONS.some((o) => o.value === 'pharma_healthcare'));
  assert.ok(SECTOR_TEMPLATE_OPTIONS.some((o) => o.value === 'fmcg_staples'));
  assert.ok(SECTOR_TEMPLATE_OPTIONS.some((o) => o.value === 'auto_mobility'));
  assert.ok(SECTOR_TEMPLATE_OPTIONS.some((o) => o.value === 'infra_energy'));

  const pharmaProfile = getSectorProfileByArchetype('pharma_healthcare');
  assert.match(pharmaProfile.driverExamples, /US ANDA|USFDA/i);

  const prompt = buildSingleStockGuidancePrompt(peer, {
    sectorOverride: 'pharma_healthcare',
    includeSimpleMath: false,
    includePast4Q: false,
    horizonYears: 3,
    customFocus: 'Track specialty launch margin ramp',
  });

  assert.match(prompt, /Pharma, APIs & Hospitals/);
  assert.match(prompt, /STRICT DIRECT ONLY/);
  assert.match(prompt, /FORWARD ONLY/);
  assert.match(prompt, /EXTENDED HORIZON/);
  assert.match(prompt, /Track specialty launch margin ramp/);
});
