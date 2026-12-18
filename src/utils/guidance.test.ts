import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CompanyPeerData,
  GuidancePeriodEntry,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  applyGuidanceOverlayToPaneRows,
  applyMultiPeerGuidanceOverlayToPaneRows,
  classifyRevisionDirection,
  computeGuidanceCredibility,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
  computePeerForwardValuation,
  computeProjectedColumnsFromGuidance,
  createGuidanceExportJson,
  evaluateEntryPromiseVsDelivery,
  formatSpeakerAttribution,
  getGuidanceMappingForChartMetric,
  getMaxForwardGuidanceDateMs,
  getMaxForwardGuidanceDateMsForPeers,
  getPeerGuidanceDataKeys,
  isGuidanceOverlaySupportedMetric,
  isLowerBetterMetric,
  lookupActualValueForPeriod,
  mergeManagementGuidance,
  normalizeHalfYearPeriodLabel,
  parseImportedGuidancePayload,
  parseQualitativeGuidancePhrase,
  parseSpeakerAttribution,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from './guidance.ts';
import {
  buildBatchPeersGuidancePrompt,
  buildSingleStockGuidancePrompt,
  detectPeerSectorProfile,
  parseExternalLlmGuidanceText,
} from './guidancePrompt.ts';
import {
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  computePeerAxisDomains,
} from './valuation.ts';

function makeMockPeer(ticker = 'TRENT'): CompanyPeerData {
  const startMs = Date.UTC(2024, 0, 5); // Jan 5 2024
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  // 100 weeks -> ~Nov 2025
  const weeklyPrices = Array.from({ length: 100 }, (_, i) => {
    const ts = startMs + i * weekMs;
    const d = new Date(ts);
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
    return { date, timestamp: ts, close: 4000 + i * 10 };
  });

  const qCols = [
    'Jun 2024',
    'Sep 2024',
    'Dec 2024',
    'Mar 2025',
    'Jun 2025',
    'Sep 2025',
  ];

  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Ltd`,
    latestPrice: weeklyPrices[weeklyPrices.length - 1].close,
    dayChangePct: 0.5,
    currency: 'INR',
    weeklyPrices,
    fetchedAt: '2025-11-30T00:00:00.000Z',
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 150000,
        currentPrice: 4990,
        high52W: 5200,
        low52W: 3900,
        stockPE: 85,
        bookValue: 200,
        dividendYieldPct: 0.1,
        rocePct: 30,
        roePct: 26,
        faceValue: 1,
      },
      quarters: {
        columns: qCols,
        rows: [
          {
            label: 'Sales',
            values: [4000, 4100, 4400, 4600, 4800, 5100],
            rawValues: ['4,000', '4,100', '4,400', '4,600', '4,800', '5,100'],
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: [14.5, 15.0, 15.2, 15.5, 16.0, 16.4],
            rawValues: ['14.5%', '15.0%', '15.2%', '15.5%', '16.0%', '16.4%'],
            isStrong: false,
            isPercent: true,
          },
          {
            label: 'Net Profit',
            values: [350, 380, 410, 440, 470, 520],
            rawValues: ['350', '380', '410', '440', '470', '520'],
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'EPS in Rs',
            values: [10, 11, 12, 13, 14, 15],
            rawValues: ['10', '11', '12', '13', '14', '15'],
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025', 'TTM'],
        rows: [
          { label: 'Sales', values: [12000, 17100, 18900], rawValues: ['12,000', '17,100', '18,900'], isStrong: false, isPercent: false },
          { label: 'Expenses', values: [10200, 14500, 15900], rawValues: ['10,200', '14,500', '15,900'], isStrong: false, isPercent: false },
          { label: 'Operating Profit', values: [1800, 2600, 3000], rawValues: ['1,800', '2,600', '3,000'], isStrong: true, isPercent: false },
          { label: 'OPM %', values: [15.0, 15.2, 15.9], rawValues: ['15.0%', '15.2%', '15.9%'], isStrong: false, isPercent: true },
          { label: 'Net Profit', values: [1100, 1580, 1840], rawValues: ['1,100', '1,580', '1,840'], isStrong: true, isPercent: false },
          { label: 'EPS in Rs', values: [31, 45, 52], rawValues: ['31', '45', '52'], isStrong: false, isPercent: false },
        ],
      },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
  };
}

test('parseQualitativeGuidancePhrase maps qualitative phrases and explicit ranges accurately', () => {
  const lowDouble = parseQualitativeGuidancePhrase('low double-digit growth');
  assert.ok(lowDouble);
  assert.equal(lowDouble.low, 10);
  assert.equal(lowDouble.mid, 11.5);
  assert.equal(lowDouble.high, 13);
  assert.equal(lowDouble.rawPhrase, 'low double-digit growth');

  const highSingle = parseQualitativeGuidancePhrase('high single-digit SSSG');
  assert.ok(highSingle);
  assert.equal(highSingle.low, 7);
  assert.equal(highSingle.high, 9);

  const explicit = parseQualitativeGuidancePhrase('20-25% revenue growth');
  assert.ok(explicit);
  assert.equal(explicit.low, 20);
  assert.equal(explicit.mid, 22.5);
  assert.equal(explicit.high, 25);

  assert.equal(resolveGuidancePeriodDate('FY27E', 'yearly'), '2027-03-31');
  assert.equal(resolveGuidancePeriodDate('Q2 FY26', 'quarterly'), '2025-09-30');
});

test('classifyRevisionDirection & recomputeRevisionDirections track Q1->Q4 raises, cuts, and narrowing', () => {
  assert.equal(classifyRevisionDirection(null, { low: 15, mid: 17.5, high: 20 }), 'initial');
  assert.equal(
    classifyRevisionDirection({ low: 15, mid: 17.5, high: 20 }, { low: 20, mid: 22.5, high: 25 }),
    'raised',
  );
  assert.equal(
    classifyRevisionDirection({ low: 20, mid: 22.5, high: 25 }, { low: 14, mid: 16, high: 18 }),
    'lowered',
  );
  assert.equal(
    classifyRevisionDirection({ low: 14, mid: 17, high: 20 }, { low: 16, mid: 17, high: 18 }),
    'narrowed',
  );

  const ordered = recomputeRevisionDirections([
    {
      id: 'r2',
      asOfQuarter: 'Q2 FY26',
      reportedDate: '2025-11-05',
      low: 22,
      mid: 24,
      high: 26,
      direction: 'initial',
      speaker: 'CEO',
      sourceType: 'concall',
      sourceTitle: 'Q2 Call',
      quote: 'Raised to 22-26%',
    },
    {
      id: 'r1',
      asOfQuarter: 'Q1 FY26',
      reportedDate: '2025-08-05',
      low: 18,
      mid: 20,
      high: 22,
      direction: 'initial',
      speaker: 'CEO',
      sourceType: 'concall',
      sourceTitle: 'Q1 Call',
      quote: 'Guided 18-22%',
    },
  ]);

  assert.equal(ordered[0].asOfQuarter, 'Q1 FY26');
  assert.equal(ordered[0].direction, 'initial');
  assert.equal(ordered[1].asOfQuarter, 'Q2 FY26');
  assert.equal(ordered[1].direction, 'raised');
});

test('Promise vs Delivery verdict and Management Style classification', () => {
  const peer = makeMockPeer('TRENT');

  // Jun 2025 actual Sales = 4800, Jun 2024 actual Sales = 4000 (+20% YoY)
  // Guided 12-16% YoY => 4480..4640 => actual 4800 is a BEAT
  const beatEntry: GuidancePeriodEntry = {
    id: 'e1',
    metric: 'sales',
    frequency: 'quarterly',
    periodLabel: 'Jun 2025',
    periodEndDate: '2025-06-30',
    valueType: 'growth_pct',
    currentRange: { low: 12, mid: 14, high: 16, rawPhrase: '12-16%' },
    isHistorical: true,
    derivedFromDriverIds: [],
    revisions: [],
  };

  // Sep 2025 actual OPM = 16.4%. Guided 15.0–15.8% => BEAT
  const opmBeatEntry: GuidancePeriodEntry = {
    id: 'e2',
    metric: 'opm',
    frequency: 'quarterly',
    periodLabel: 'Sep 2025',
    periodEndDate: '2025-09-30',
    valueType: 'margin_pct',
    currentRange: { low: 15.0, mid: 15.4, high: 15.8, rawPhrase: '15-15.8%' },
    isHistorical: true,
    derivedFromDriverIds: [],
    revisions: [],
  };

  const eval1 = evaluateEntryPromiseVsDelivery(peer, beatEntry, [beatEntry, opmBeatEntry]);
  assert.equal(eval1.actual, 4800);
  assert.equal(eval1.verdict, 'beat');

  const guidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'TRENT Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [beatEntry, opmBeatEntry],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concalls',
    extractedAt: '2025-11-30T00:00:00.000Z',
  };

  const cred = computeGuidanceCredibility(peer, guidance);
  assert.equal(cred.evaluatedCount, 2);
  assert.equal(cred.beatCount, 2);
  assert.equal(cred.managementStyle, 'Conservative');
});

test('multi-year P&L projected columns chain FY26E -> FY27E ranges and return [] when unguided', () => {
  const peer = makeMockPeer('TRENT');
  assert.deepEqual(computeProjectedColumnsFromGuidance(peer, null), []);

  const guidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'TRENT Ltd',
    horizonLabel: 'FY26E–FY27E',
    targets: { salesGrowthPct: 22.5, opmPct: 16.5, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      {
        id: 'fy26-sales',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY26E',
        periodEndDate: '2026-03-31',
        valueType: 'growth_pct',
        currentRange: { low: 20, mid: 22.5, high: 25, rawPhrase: '20-25%' },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      },
      {
        id: 'fy27-sales',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'growth_pct',
        currentRange: { low: 18, mid: 20, high: 22, rawPhrase: '18-22%' },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      },
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concall',
    extractedAt: '2025-11-30T00:00:00.000Z',
  };

  const cols = computeProjectedColumnsFromGuidance(peer, guidance);
  assert.equal(cols.length, 2);
  assert.equal(cols[0].horizonLabel, 'FY26E');
  // TTM Sales = 18900 -> +20% = 22680, +25% = 23625
  assert.equal(cols[0].sales.low, 22680);
  assert.equal(cols[0].sales.high, 23625);
  assert.equal(cols[1].horizonLabel, 'FY27E');
  assert.ok((cols[1].sales.mid ?? 0) > (cols[0].sales.mid ?? 0));
});

test('fundamental pane overlays past & future Low/Mid/High guidance while stock_price stays strictly unguided', () => {
  const peer = makeMockPeer('TRENT');
  const guidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'TRENT Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: 22, opmPct: 16.5, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      {
        id: 'q-opm-past',
        metric: 'opm',
        frequency: 'quarterly',
        periodLabel: 'Sep 2025',
        periodEndDate: '2025-09-30',
        valueType: 'margin_pct',
        currentRange: { low: 15.5, mid: 16.0, high: 16.5, rawPhrase: '15.5-16.5%' },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
      {
        id: 'y-opm-fwd',
        metric: 'opm',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'margin_pct',
        currentRange: { low: 16.5, mid: 17.5, high: 18.5, rawPhrase: '16.5-18.5%' },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      },
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concall',
    extractedAt: '2025-11-30T00:00:00.000Z',
  };

  const forwardEndMs = getMaxForwardGuidanceDateMs(peer, guidance, 45);
  assert.ok(forwardEndMs !== null);
  const timeline = buildMasterWeeklyTimeline([peer], '5y', forwardEndMs);
  assert.ok(timeline.some((slot) => slot.isFuture));

  // 1) Stock price must NEVER receive guidance overlay or future synthetic price points
  const priceBase = buildAlignedPaneData({
    peers: [peer],
    timeline,
    metric: 'stock_price',
    fairComparison: false,
    reportingLagDays: 45,
  });
  const priceOverlay = applyGuidanceOverlayToPaneRows({
    rows: priceBase,
    peer,
    guidance,
    metric: 'stock_price',
    fairComparison: false,
    reportingLagDays: 45,
  });
  assert.equal(priceOverlay.hasGuidanceSeries, false);
  assert.equal(priceOverlay.rows.filter((r) => r.isFuture && r['TRENT'] !== null).length, 0);

  // 2) Quarterly OPM pane receives both historical Sep 2025 and forward FY27E markers + Low/Mid/High
  const opmBase = buildAlignedPaneData({
    peers: [peer],
    timeline,
    metric: 'q_opm',
    fairComparison: false,
    reportingLagDays: 45,
  });
  const opmOverlay = applyGuidanceOverlayToPaneRows({
    rows: opmBase,
    peer,
    guidance,
    metric: 'q_opm',
    fairComparison: false,
    reportingLagDays: 45,
  });
  assert.equal(opmOverlay.hasGuidanceSeries, true);
  const markers = opmOverlay.rows.filter((r) => Boolean(r.guidMarker));
  assert.equal(markers.length, 2);
  assert.equal(markers[0].guidMarker?.periodLabel, 'Sep 2025');
  assert.equal(markers[1].guidMarker?.periodLabel, 'FY27E');

  // 3) computePeerAxisDomains includes guidHigh (18.5) so dashed lines never clip
  const domains = computePeerAxisDomains(opmOverlay.rows, ['TRENT'], 'TRENT');
  assert.ok(domains['TRENT'][1] >= 18.5);
});

test('JSON export and import round-trips guidance state cleanly and rejects invalid payloads', () => {
  const sample: Record<string, ManagementGuidance> = {
    TRENT: {
      ticker: 'TRENT',
      companyName: 'Trent Ltd',
      horizonLabel: 'FY27E',
      targets: { salesGrowthPct: 22.5, opmPct: 16, netProfitGrowthPct: null, epsTarget: null },
      entries: [],
      drivers: [],
      statements: ['20-25% growth outlook'],
      sources: [],
      sourceSummary: 'Q2 Call',
      extractedAt: '2026-01-01T00:00:00.000Z',
    },
  };

  const exported = createGuidanceExportJson(sample);
  const parsed = parseImportedGuidancePayload(JSON.parse(exported));
  assert.equal(parsed.importedCount, 1);
  assert.equal(parsed.guidanceByTicker['TRENT'].targets.salesGrowthPct, 22.5);

  assert.throws(() => parseImportedGuidancePayload({ bad: 'shape' }));
});

test('external LLM prompt builders inject exact Screener baselines, last 4Q, and forward FYs for single stock and batch peers', () => {
  const trent = makeMockPeer('TRENT');
  const vmart = makeMockPeer('VMART');

  const singlePrompt = buildSingleStockGuidancePrompt(trent);
  assert.ok(singlePrompt.includes('TRENT'));
  assert.ok(singlePrompt.includes('18,900')); // TTM Sales
  assert.ok(singlePrompt.includes('15.9%')); // TTM OPM
  assert.ok(singlePrompt.includes('Sep 2025')); // Recent reported quarter
  assert.ok(singlePrompt.includes('FY26E, FY27E')); // Primary 2 forward FYs after Mar 2025
  assert.ok(singlePrompt.includes('FY28E')); // Conditional 3rd FY
  assert.ok(singlePrompt.includes('PRIMARY SOURCES ONLY'));
  assert.ok(singlePrompt.includes('OMIT OVER FABRICATE'));
  assert.ok(singlePrompt.includes('"src": "s1"'));

  const batchPrompt = buildBatchPeersGuidancePrompt([trent, vmart]);
  assert.ok(batchPrompt.includes('ALL 2 Indian NSE/BSE peers below'));
  assert.ok(batchPrompt.includes('TRENT, VMART'));
  assert.ok(batchPrompt.includes('[1/2]'));
  assert.ok(batchPrompt.includes('[2/2]'));
  assert.ok(batchPrompt.includes('"guidanceByTicker"'));
});

test('detectPeerSectorProfile adapts metrics and avoids retail leakage on exchanges/banks', () => {
  const bse = makeMockPeer('BSE');
  bse.companyName = 'BSE Ltd';
  bse.screener.basicIndustry = 'Exchange and Data Platform';
  const bseProfile = detectPeerSectorProfile(bse);
  assert.equal(bseProfile.archetype, 'capital_markets');
  const bsePrompt = buildSingleStockGuidancePrompt(bse);
  assert.ok(bsePrompt.includes('Capital Markets'));
  assert.equal(bsePrompt.includes('Zudio'), false);
  assert.equal(bsePrompt.includes('Venkatesalu'), false);

  const retail = makeMockPeer('TRENT');
  retail.companyName = 'Trent Ltd';
  retail.screener.basicIndustry = 'Speciality Retail';
  assert.equal(detectPeerSectorProfile(retail).archetype, 'retail');
});

test('parseExternalLlmGuidanceText handles compact src lookup, omitted revisions, and citation verification warnings', () => {
  const bse = makeMockPeer('BSE');
  bse.companyName = 'BSE Ltd';

  const compactJson = JSON.stringify({
    ticker: 'BSE',
    companyName: 'BSE Ltd',
    sources: [
      {
        id: 's1',
        sourceType: 'concall',
        title: 'Q3 FY26 Earnings Call Transcript',
        date: '2026-02-06',
        url: 'https://www.bseindia.com/xml-data/corpfiling/AttachLive/concall.pdf',
      },
      {
        id: 's2',
        sourceType: 'analyst',
        title: 'Brokerage Note',
        url: 'https://example.com/broker-note',
      },
    ],
    entries: [
      {
        metric: 'sales',
        period: 'FY27E',
        valueType: 'growth_pct',
        low: 18,
        high: 22,
        rawPhrase: 'high teens to low 20s growth',
        asOf: 'Q3 FY26',
        speaker: 'MD & CEO',
        src: 's1',
        quote: 'Options premium and clearing revenue should grow 18-22% in FY27.',
      },
      {
        metric: 'ebitda',
        period: 'FY27E',
        valueType: 'absolute_cr',
        basis: 'estimated',
        derivationBasis: 'Guided FY27E Sales × Guided OPM 65% = ₹4,200–4,500 Cr.',
        low: 4200,
        high: 4500,
        asOf: 'Q3 FY26',
        src: 's1',
        quote: 'Operating leverage should sustain around 65% EBITDA margin.',
      },
    ],
    drivers: [
      {
        sector: 'general',
        name: 'Index Options ADT',
        value: '₹18,000–22,000 Cr daily premium',
        targetMetrics: ['sales', 'ebitda'],
        note: 'Core transaction revenue driver.',
        src: 's1',
      },
    ],
  });

  const parsed = parseExternalLlmGuidanceText(compactJson, {
    fallbackTicker: 'BSE',
    peers: [bse],
  });

  assert.equal(parsed.importedCount, 1);
  const summary = parsed.summaries[0];
  assert.equal(summary.directCount, 1);
  assert.equal(summary.estimatedCount, 1);
  assert.equal(summary.verifiedCitationCount, 2);
  assert.equal(summary.unverifiedCitationCount, 0);
  assert.equal(summary.analystSourceCount, 1);
  assert.ok(parsed.warnings.some((w) => w.includes('analyst/third-party')));

  const guid = parsed.guidanceByTicker['BSE'];
  assert.equal(guid.sources.length, 2);
  assert.equal(
    guid.entries[0].revisions[0].sourceUrl,
    'https://www.bseindia.com/xml-data/corpfiling/AttachLive/concall.pdf',
  );
  assert.equal(guid.entries[0].revisions[0].reportedDate, '2026-02-06');
  assert.equal(guid.drivers[0].sourceUrl, 'https://www.bseindia.com/xml-data/corpfiling/AttachLive/concall.pdf');
});

test('computePeerForwardValuation and val_fwd_pe / val_fwd_ev_ebitda chart overlays compute accurate forward multiples', () => {
  const trent = makeMockPeer('TRENT');
  // Baseline TTM: Sales 18900, OP 3000, PAT 1600, EPS 45; MCap 180,000; Price ~4990
  const guidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'Trent Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: 20, opmPct: 16, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      {
        id: 'g-eps-27',
        metric: 'eps',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'eps_inr',
        currentRange: { low: 80, mid: 100, high: 120 },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [
          {
            id: 'r-eps-27',
            asOfQuarter: 'Q2 FY26',
            reportedDate: '2025-11-05',
            low: 80,
            mid: 100,
            high: 120,
            direction: 'initial',
            speaker: 'MD',
            sourceType: 'concall',
            sourceTitle: 'Q2 Call',
            quote: 'EPS runway Rs 80-120 by FY27E.',
          },
        ],
      },
      {
        id: 'g-ebitda-27',
        metric: 'ebitda',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'absolute_cr',
        currentRange: { low: 4500, mid: 5000, high: 6000 },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      },
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Test',
    extractedAt: '2025-11-05T00:00:00.000Z',
  };

  // Add borrowings row to balanceSheet so trailing EV/EBITDA works
  trent.screener.balanceSheet.columns = ['Mar 2024', 'Mar 2025'];
  trent.screener.balanceSheet.rows = [
    { label: 'Borrowings', values: [400, 500], rawValues: ['400', '500'], isStrong: false, isPercent: false },
  ];
  trent.screener.topRatios.marketCapCr = 180000;
  trent.latestPrice = 4990;

  const summary = computePeerForwardValuation(trent, guidance);
  assert.equal(summary.horizonLabel, 'FY27E');
  // Forward P/E = 4990 / [120, 100, 80] => low: 41.58, mid: 49.9, high: 62.38
  assert.ok(summary.forwardPe);
  assert.equal(summary.forwardPe.mid, 49.9);
  assert.equal(summary.forwardPe.low, 41.58);
  assert.equal(summary.forwardPe.high, 62.38);

  // EV = 180000 + 500 = 180500; EBITDA [4500, 5000, 6000] => mid 36.1
  assert.ok(summary.forwardEvEbitda);
  assert.equal(summary.forwardEvEbitda.mid, 36.1);

  assert.equal(isGuidanceOverlaySupportedMetric('val_fwd_pe'), true);
  assert.equal(isGuidanceOverlaySupportedMetric('val_fwd_ev_ebitda'), true);
  assert.equal(isGuidanceOverlaySupportedMetric('val_q_pe'), false);

  const forwardEndMs = getMaxForwardGuidanceDateMsForPeers([trent], { TRENT: guidance }, 45);
  const timeline = buildMasterWeeklyTimeline([trent], '5y', forwardEndMs);
  const peBase = buildAlignedPaneData({
    peers: [trent],
    timeline,
    metric: 'val_fwd_pe',
    fairComparison: false,
    reportingLagDays: 45,
  });
  const peOverlaid = applyMultiPeerGuidanceOverlayToPaneRows({
    rows: peBase,
    peers: [trent],
    guidanceByTicker: { TRENT: guidance },
    metric: 'val_fwd_pe',
    fairComparison: false,
    reportingLagDays: 45,
  });
  assert.equal(peOverlaid.hasGuidanceSeries, true);
  const fwdPeRow = peOverlaid.rows.find((r) => r.guidMarkers?.['TRENT']?.periodLabel === 'FY27E');
  assert.ok(fwdPeRow);
  assert.equal(fwdPeRow['guidMid__TRENT'], 49.9);
  assert.equal(fwdPeRow.guidMarkers?.['TRENT']?.unit, 'x');
});

test('parseExternalLlmGuidanceText resiliently handles markdown fences, single-stock, batch, qualitative ranges, and Q1->Q4 revisions', () => {
  const trent = makeMockPeer('TRENT');
  const vmart = makeMockPeer('VMART');

  // 1) Fenced markdown response with conversational preamble, single-stock shape, omitted ticker & IDs, qualitative phrase, and unsafe URL
  const fencedSingleReply = `Here is the verified management guidance I found from recent concalls:

\`\`\`json
{
  "companyName": "Trent Ltd",
  "sourceSummary": "Q2 FY26 Earnings Call",
  "sources": [
    { "title": "Q2 Transcript", "url": "https://example.com/q2-call" },
    { "title": "Bad Link", "url": "javascript:alert(1)" }
  ],
  "entries": [
    {
      "metric": "revenue",
      "frequency": "quarterly",
      "periodLabel": "Sep 2025",
      "valueType": "growth_pct",
      "rawPhrase": "low double-digit"
    },
    {
      "metric": "sales",
      "frequency": "yearly",
      "periodLabel": "FY27E",
      "valueType": "growth_pct",
      "low": 20,
      "high": 25,
      "rawPhrase": "20-25% growth",
      "revisions": [
        {
          "asOfQuarter": "Q1 FY26",
          "reportedDate": "2025-08-05",
          "low": 16,
          "high": 20,
          "speaker": "MD",
          "sourceType": "concall",
          "quote": "Initial 16-20% runway"
        },
        {
          "asOfQuarter": "Q2 FY26",
          "reportedDate": "2025-11-05",
          "low": 20,
          "high": 25,
          "speaker": "MD",
          "sourceType": "concall",
          "quote": "Raised FY27E outlook to 20-25%"
        }
      ]
    }
  ],
  "drivers": [
    {
      "sectorType": "retail",
      "driverName": "Zudio Store Additions",
      "guidedRangeText": "200-240 stores in FY27",
      "targetMetrics": ["sales", "opm"],
      "derivationNote": "Store expansion adds incremental top-line runway.",
      "speaker": "MD",
      "sourceType": "concall",
      "sourceDate": "2025-11-05",
      "sourceTitle": "Q2 FY26 Call"
    }
  ]
}
\`\`\`

Hope this helps!`;

  const parsedSingle = parseExternalLlmGuidanceText(fencedSingleReply, {
    fallbackTicker: 'TRENT',
    peers: [trent, vmart],
  });

  assert.equal(parsedSingle.importedCount, 1);
  const trentGuid = parsedSingle.guidanceByTicker['TRENT'];
  assert.ok(trentGuid);
  assert.equal(trentGuid.sources.length, 1); // javascript: URL filtered out
  assert.equal(trentGuid.entries.length, 2);

  const histEntry = trentGuid.entries.find((e) => e.periodLabel === 'Sep 2025');
  assert.ok(histEntry);
  assert.equal(histEntry.metric, 'sales');
  assert.equal(histEntry.isHistorical, true); // Auto-inferred against Screener quarters
  assert.equal(histEntry.currentRange.low, 10);
  assert.equal(histEntry.currentRange.high, 13);

  const fwdEntry = trentGuid.entries.find((e) => e.periodLabel === 'FY27E');
  assert.ok(fwdEntry);
  assert.equal(fwdEntry.isHistorical, false);
  assert.equal(fwdEntry.revisions.length, 2);
  assert.equal(fwdEntry.revisions[0].direction, 'initial');
  assert.equal(fwdEntry.revisions[1].direction, 'raised');
  assert.equal(fwdEntry.derivedFromDriverIds.length, 1);

  // 2) Batch array payload covering multiple stocks
  const arrayPayload = JSON.stringify([
    {
      ticker: 'TRENT.NS',
      entries: [{ metric: 'opm', periodLabel: 'FY27E', low: 16, high: 17 }],
    },
    {
      ticker: 'VMART',
      entries: [{ metric: 'sales', periodLabel: 'FY27E', low: 14, high: 18 }],
    },
  ]);

  const parsedBatch = parseExternalLlmGuidanceText(arrayPayload, { peers: [trent, vmart] });
  assert.equal(parsedBatch.importedCount, 2);
  assert.ok(parsedBatch.guidanceByTicker['TRENT']);
  assert.ok(parsedBatch.guidanceByTicker['VMART']);

  // 3) Invalid / truncated JSON throws clear diagnostic error
  assert.throws(
    () => parseExternalLlmGuidanceText('```json\n{"ticker": "TRENT", "entries": [\n```'),
    /Could not parse valid JSON/i,
  );
});

test('multi-peer guidance overlay plots every visible peer simultaneously without collisions and scales Multi Y-Axis per peer', () => {
  const trent = makeMockPeer('TRENT');
  const vmart = makeMockPeer('VMART');
  // Differentiate VMART OPM scale cleanly (around 9-10% vs TRENT 14.5-16.4%)
  const vmartOpmRow = vmart.screener.quarters.rows.find((r) => r.label === 'OPM %');
  if (vmartOpmRow) {
    vmartOpmRow.values = [8.5, 9.0, 9.2, 9.5, 9.8, 10.0];
  }

  const guidanceByTicker: Record<string, ManagementGuidance> = {
    TRENT: {
      ticker: 'TRENT',
      companyName: 'TRENT Ltd',
      horizonLabel: 'FY27E',
      targets: { salesGrowthPct: null, opmPct: 18, netProfitGrowthPct: null, epsTarget: null },
      entries: [
        {
          id: 'trent-opm-fy27',
          metric: 'opm',
          frequency: 'yearly',
          periodLabel: 'FY27E',
          periodEndDate: '2027-03-31',
          valueType: 'margin_pct',
          currentRange: { low: 17.0, mid: 18.0, high: 19.0, rawPhrase: '17-19%' },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
      ],
      drivers: [],
      statements: [],
      sources: [],
      sourceSummary: 'Concall',
      extractedAt: '2025-11-30T00:00:00.000Z',
    },
    VMART: {
      ticker: 'VMART',
      companyName: 'VMART Ltd',
      horizonLabel: 'FY27E–FY28E',
      targets: { salesGrowthPct: null, opmPct: 12, netProfitGrowthPct: null, epsTarget: null },
      entries: [
        {
          id: 'vmart-opm-fy27',
          metric: 'opm',
          frequency: 'yearly',
          periodLabel: 'FY27E',
          periodEndDate: '2027-03-31',
          valueType: 'margin_pct',
          currentRange: { low: 11.0, mid: 12.0, high: 13.0, rawPhrase: '11-13%' },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
        {
          id: 'vmart-opm-fy28',
          metric: 'opm',
          frequency: 'yearly',
          periodLabel: 'FY28E',
          periodEndDate: '2028-03-31',
          valueType: 'margin_pct',
          currentRange: { low: 12.5, mid: 13.5, high: 14.5, rawPhrase: '12.5-14.5%' },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
      ],
      drivers: [],
      statements: [],
      sources: [],
      sourceSummary: 'Concall',
      extractedAt: '2025-11-30T00:00:00.000Z',
    },
  };

  // Forward horizon extends to VMART's FY28E even though TRENT stops at FY27E
  const maxFwd = getMaxForwardGuidanceDateMsForPeers([trent, vmart], guidanceByTicker, 45);
  assert.ok(maxFwd !== null);
  assert.ok(maxFwd >= Date.UTC(2028, 3, 1));

  const timeline = buildMasterWeeklyTimeline([trent, vmart], '5y', maxFwd);

  // Absolute values pane
  const opmBase = buildAlignedPaneData({
    peers: [trent, vmart],
    timeline,
    metric: 'q_opm',
    fairComparison: false,
    reportingLagDays: 45,
  });

  const overlaid = applyMultiPeerGuidanceOverlayToPaneRows({
    rows: opmBase,
    peers: [trent, vmart],
    guidanceByTicker,
    metric: 'q_opm',
    fairComparison: false,
    reportingLagDays: 45,
  });

  assert.equal(overlaid.hasGuidanceSeries, true);
  assert.deepEqual(overlaid.guidedTickers, ['TRENT', 'VMART']);

  // Shared FY27E date holds BOTH peers' markers & Low/Mid/High keys simultaneously
  const sharedRow = overlaid.rows.find(
    (r) => r.guidMarkers?.TRENT && r.guidMarkers?.VMART,
  );
  assert.ok(sharedRow);
  const tKeys = getPeerGuidanceDataKeys('TRENT');
  const vKeys = getPeerGuidanceDataKeys('VMART');
  assert.equal(sharedRow[tKeys.highKey], 19);
  assert.equal(sharedRow[vKeys.highKey], 13);

  // Multi Y-Axis domains expand independently for BOTH TRENT (>= 19) and VMART (>= 14.5)
  const domains = computePeerAxisDomains(overlaid.rows, ['TRENT', 'VMART'], ['TRENT', 'VMART']);
  assert.ok(domains.TRENT[1] >= 19);
  assert.ok(domains.VMART[1] >= 14.5);

  // Fair Comparison Mode indexes each peer strictly against its own base
  const fairBase = buildAlignedPaneData({
    peers: [trent, vmart],
    timeline,
    metric: 'q_opm',
    fairComparison: true,
    reportingLagDays: 45,
  });
  const fairOverlaid = applyMultiPeerGuidanceOverlayToPaneRows({
    rows: fairBase,
    peers: [trent, vmart],
    guidanceByTicker,
    metric: 'q_opm',
    fairComparison: true,
    reportingLagDays: 45,
  });
  const fairSharedRow = fairOverlaid.rows.find(
    (r) => r.guidMarkers?.TRENT && r.guidMarkers?.VMART,
  );
  assert.ok(fairSharedRow);
  assert.equal(typeof fairSharedRow[tKeys.midKey], 'number');
  assert.equal(typeof fairSharedRow[vKeys.midKey], 'number');
  assert.notEqual(fairSharedRow[tKeys.midKey], fairSharedRow[vKeys.midKey]);

  // Stock price remains strictly unguided
  const priceBase = buildAlignedPaneData({
    peers: [trent, vmart],
    timeline,
    metric: 'stock_price',
    fairComparison: false,
    reportingLagDays: 45,
  });
  const priceOverlay = applyMultiPeerGuidanceOverlayToPaneRows({
    rows: priceBase,
    peers: [trent, vmart],
    guidanceByTicker,
    metric: 'stock_price',
    fairComparison: false,
    reportingLagDays: 45,
  });
  assert.equal(priceOverlay.hasGuidanceSeries, false);
  assert.deepEqual(priceOverlay.guidedTickers, []);
});

test('computeGuidanceReliabilityHeatmap evaluates last 4 Screener quarters with In Range, Beat, Missed, Mixed rollups, and tiers', () => {
  const peer = makeMockPeer('TRENT');
  // makeMockPeer quarters are: ['Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025']
  // Last 4 quarters: Dec 2024, Mar 2025, Jun 2025, Sep 2025
  // Actual OPM % for those 4: 15.5, 16.0, 15.8, 16.4
  // Actual Sales for those 4: 4400, 4600, 4800, 5100
  const guidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'TRENT Ltd',
    horizonLabel: 'FY26E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      // Dec 2024 (Q3 FY25): OPM guided 15.0–16.0 (actual 15.5 -> in_range)
      {
        id: 'opm-dec24',
        metric: 'opm',
        frequency: 'quarterly',
        periodLabel: 'Q3 FY25',
        periodEndDate: resolveGuidancePeriodDate('Q3 FY25', 'quarterly'),
        valueType: 'margin_pct',
        currentRange: { low: 15.0, mid: 15.5, high: 16.0, rawPhrase: '15–16%' },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
      // Mar 2025: OPM guided 14.0–15.0 (actual 15.5 -> beat)
      {
        id: 'opm-mar25',
        metric: 'opm',
        frequency: 'quarterly',
        periodLabel: 'Mar 2025',
        periodEndDate: '2025-03-31',
        valueType: 'margin_pct',
        currentRange: { low: 14.0, mid: 14.5, high: 15.0 },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
      // Jun 2025: OPM guided 16.5–17.5 (actual 15.8 -> missed), Sales guided 4700–4900 (actual 4800 -> in_range) => quarter status 'mixed'
      {
        id: 'opm-jun25',
        metric: 'opm',
        frequency: 'quarterly',
        periodLabel: 'Jun 2025',
        periodEndDate: '2025-06-30',
        valueType: 'margin_pct',
        currentRange: { low: 16.5, mid: 17.0, high: 17.5 },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
      {
        id: 'sales-jun25',
        metric: 'sales',
        frequency: 'quarterly',
        periodLabel: 'Jun 2025',
        periodEndDate: '2025-06-30',
        valueType: 'absolute_cr',
        currentRange: { low: 4700, mid: 4800, high: 4900 },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
      // Sep 2025: Sales guided 5000–5200 (actual 5100 -> in_range)
      {
        id: 'sales-sep25',
        metric: 'sales',
        frequency: 'quarterly',
        periodLabel: 'Sep 2025',
        periodEndDate: '2025-09-30',
        valueType: 'absolute_cr',
        currentRange: { low: 5000, mid: 5100, high: 5200 },
        isHistorical: true,
        derivedFromDriverIds: [],
        revisions: [],
      },
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Test concalls',
    extractedAt: new Date().toISOString(),
  };

  const heatmap = computeGuidanceReliabilityHeatmap(peer, guidance);
  assert.equal(heatmap.quarters.length, 4);
  assert.deepEqual(
    heatmap.quarters.map((q) => q.quarterLabel),
    ['Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025'],
  );
  assert.deepEqual(
    heatmap.quarters.map((q) => q.status),
    ['in_range', 'beat', 'mixed', 'in_range'],
  );

  // 5 evaluated cells: 3 in_range, 1 beat, 1 missed -> 60% exact in-range, 80% within-or-beat -> High reliability
  assert.equal(heatmap.evaluatedCount, 5);
  assert.equal(heatmap.inRangeCount, 3);
  assert.equal(heatmap.beatCount, 1);
  assert.equal(heatmap.missedCount, 1);
  assert.equal(heatmap.strictInRangePct, 60);
  assert.equal(heatmap.withinOrBeatPct, 80);
  assert.equal(heatmap.reliabilityTier, 'High');

  // Empty guidance returns 4 real Screener quarters all untracked and Unrated tier
  const emptyHeatmap = computeGuidanceReliabilityHeatmap(peer, null);
  assert.equal(emptyHeatmap.quarters.length, 4);
  assert.equal(emptyHeatmap.evaluatedCount, 0);
  assert.equal(emptyHeatmap.reliabilityTier, 'Unrated');
  assert.ok(emptyHeatmap.quarters.every((q) => q.status === 'untracked'));
});

test('computeGuidanceDriftSeries plots 4-quarter % actual-vs-midpoint drift with zero-midpoint guard', () => {
  const peer = makeMockPeer('TRENT');
  // Last 4 quarters in mock peer:
  // Dec 2024: Sales 4400, OPM 15.2%, PAT 410, EPS 12
  // Mar 2025: Sales 4600, OPM 15.5%, PAT 440, EPS 13
  // Jun 2025: Sales 4800, OPM 16.0%, PAT 470, EPS 14
  // Sep 2025: Sales 5100, OPM 16.4%, PAT 520, EPS 15
  const makeEntry = (
    id: string,
    metric: GuidancePeriodEntry['metric'],
    periodLabel: string,
    periodEndDate: string,
    valueType: GuidancePeriodEntry['valueType'],
    low: number,
    mid: number,
    high: number,
  ): GuidancePeriodEntry => ({
    id,
    metric,
    frequency: 'quarterly',
    periodLabel,
    periodEndDate,
    valueType,
    currentRange: { low, mid, high },
    isHistorical: true,
    derivedFromDriverIds: [],
    revisions: [],
  });

  const guidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'TRENT Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      // Sales beat midpoint (+10.0%) in Dec 2024: actual 4400 vs mid 4000
      makeEntry('d-s1', 'sales', 'Dec 2024', '2024-12-31', 'absolute_cr', 3900, 4000, 4100),
      // Sales beat midpoint (+2.0%) in Sep 2025: actual 5100 vs mid 5000
      makeEntry('d-s2', 'sales', 'Sep 2025', '2025-09-30', 'absolute_cr', 4900, 5000, 5100),
      // OPM trailed midpoint (-5.0%) in Mar 2025: actual 15.5 vs mid 16.3 -> (15.5-16.3)/16.3 = -4.9%
      makeEntry('d-o1', 'opm', 'Mar 2025', '2025-03-31', 'margin_pct', 15.8, 16.3, 16.8),
      // Zero midpoint guard on Net Profit -> driftPct must be null, never Infinity
      makeEntry('d-p0', 'net_profit', 'Jun 2025', '2025-06-30', 'absolute_cr', -10, 0, 10),
      // EPS exact match (0.0%) in Sep 2025: actual 15 vs mid 15
      makeEntry('d-e1', 'eps', 'Sep 2025', '2025-09-30', 'eps_inr', 14.5, 15, 15.5),
    ],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concalls',
    extractedAt: '2025-11-30T00:00:00.000Z',
  };

  const drift = computeGuidanceDriftSeries(peer, guidance);
  assert.equal(drift.points.length, 4);
  assert.equal(drift.points[0].sales, 10.0);
  assert.equal(drift.points[3].sales, 2.0);
  assert.equal(drift.points[1].opm, -4.9);
  assert.equal(drift.points[2].net_profit, null);
  assert.equal(drift.points[3].eps, 0);

  assert.equal(drift.summaries.sales.avgDriftPct, 6.0);
  assert.equal(drift.summaries.sales.bias, 'Conservative');
  assert.equal(drift.summaries.opm.bias, 'Aggressive');
  assert.equal(drift.summaries.eps.bias, 'Aligned');
  assert.equal(drift.summaries.net_profit.bias, 'Unrated');
  assert.equal(drift.totalEvaluatedPoints, 4);

  const emptyDrift = computeGuidanceDriftSeries(peer, null);
  assert.equal(emptyDrift.totalEvaluatedPoints, 0);
  assert.equal(emptyDrift.overallAvgDriftPct, null);
});

test('expanded 10 metrics: actual lookups, chart pane mappings, and direction-aware verdicts & drift bias', () => {
  const peer = makeMockPeer('BANKCO');
  // Populate Operating Profit, Gross NPA, Net NPA, Borrowings, CWIP, and Inventory Days
  peer.screener.quarters.rows.push(
    {
      label: 'Operating Profit',
      values: [580, 615, 668, 713, 768, 836],
      rawValues: ['580', '615', '668', '713', '768', '836'],
      isStrong: false,
      isPercent: false,
    },
    {
      label: 'Gross NPA %',
      values: [2.4, 2.3, 2.1, 2.0, 1.9, 1.7],
      rawValues: ['2.4%', '2.3%', '2.1%', '2.0%', '1.9%', '1.7%'],
      isStrong: false,
      isPercent: true,
    },
    {
      label: 'Net NPA %',
      values: [0.8, 0.75, 0.7, 0.65, 0.6, 0.5],
      rawValues: ['0.8%', '0.75%', '0.7%', '0.65%', '0.6%', '0.5%'],
      isStrong: false,
      isPercent: true,
    },
  );
  peer.screener.balanceSheet = {
    columns: ['Mar 2024', 'Mar 2025'],
    rows: [
      { label: 'Borrowings', values: [3000, 2400], rawValues: ['3,000', '2,400'], isStrong: false, isPercent: false },
      { label: 'CWIP', values: [420, 650], rawValues: ['420', '650'], isStrong: false, isPercent: false },
    ],
  };
  peer.screener.ratios = {
    columns: ['Mar 2024', 'Mar 2025'],
    rows: [
      { label: 'Inventory Days', values: [72, 58], rawValues: ['72', '58'], isStrong: false, isPercent: false },
    ],
  };

  // Lower-is-better classification
  assert.equal(isLowerBetterMetric('borrowings'), true);
  assert.equal(isLowerBetterMetric('gross_npa'), true);
  assert.equal(isLowerBetterMetric('net_npa'), true);
  assert.equal(isLowerBetterMetric('inventory_days'), true);
  assert.equal(isLowerBetterMetric('ebitda'), false);
  assert.equal(isLowerBetterMetric('capex'), false);

  // Actual lookups across Screener tables
  assert.equal(lookupActualValueForPeriod(peer, 'ebitda', 'quarterly', '2025-09-30'), 836);
  assert.equal(lookupActualValueForPeriod(peer, 'gross_npa', 'quarterly', '2025-09-30'), 1.7);
  assert.equal(lookupActualValueForPeriod(peer, 'net_npa', 'quarterly', '2025-09-30'), 0.5);
  assert.equal(lookupActualValueForPeriod(peer, 'borrowings', 'yearly', '2025-03-31'), 2400);
  assert.equal(lookupActualValueForPeriod(peer, 'capex', 'yearly', '2025-03-31'), 650);
  assert.equal(lookupActualValueForPeriod(peer, 'inventory_days', 'yearly', '2025-03-31'), 58);

  // Chart pane mappings
  assert.deepEqual(getGuidanceMappingForChartMetric('q_op'), { guidanceMetric: 'ebitda', frequency: 'quarterly', unit: 'Cr' });
  assert.deepEqual(getGuidanceMappingForChartMetric('bs_cwip'), { guidanceMetric: 'capex', frequency: 'yearly', unit: 'Cr' });
  assert.deepEqual(getGuidanceMappingForChartMetric('bs_borrowings'), { guidanceMetric: 'borrowings', frequency: 'yearly', unit: 'Cr' });
  assert.deepEqual(getGuidanceMappingForChartMetric('q_gross_npa'), { guidanceMetric: 'gross_npa', frequency: 'quarterly', unit: '%' });
  assert.deepEqual(getGuidanceMappingForChartMetric('q_net_npa'), { guidanceMetric: 'net_npa', frequency: 'quarterly', unit: '%' });
  assert.deepEqual(getGuidanceMappingForChartMetric('ratio_inventory_days'), { guidanceMetric: 'inventory_days', frequency: 'yearly', unit: 'days' });

  // Lower-is-better Promise vs. Delivery: actual Gross NPA 1.7% vs guided 1.9-2.1% => BEAT (favorable!)
  const gnpaBeat: GuidancePeriodEntry = {
    id: 'gnpa-sep25',
    metric: 'gross_npa',
    frequency: 'quarterly',
    periodLabel: 'Sep 2025',
    periodEndDate: '2025-09-30',
    valueType: 'margin_pct',
    currentRange: { low: 1.9, mid: 2.0, high: 2.1 },
    isHistorical: true,
    guidanceBasis: 'direct',
    derivedFromDriverIds: [],
    revisions: [],
  };
  const evalGnpa = evaluateEntryPromiseVsDelivery(peer, gnpaBeat, [gnpaBeat]);
  assert.equal(evalGnpa.verdict, 'beat');

  // Lower-is-better MISS: actual Inventory Days 58 vs guided 45-50 days => MISSED (higher than ceiling)
  const invMiss: GuidancePeriodEntry = {
    id: 'inv-fy25',
    metric: 'inventory_days',
    frequency: 'yearly',
    periodLabel: 'FY25',
    periodEndDate: '2025-03-31',
    valueType: 'days',
    currentRange: { low: 45, mid: 47.5, high: 50 },
    isHistorical: true,
    guidanceBasis: 'estimated',
    derivationBasis: 'Derived from working capital turnover commentary',
    derivedFromDriverIds: [],
    revisions: [],
  };
  const evalInv = evaluateEntryPromiseVsDelivery(peer, invMiss, [invMiss]);
  assert.equal(evalInv.verdict, 'missed');

  // Dynamic heatmap & drift rows: 4 core always shown + active expanded metrics appended
  const guidance: ManagementGuidance = {
    ticker: 'BANKCO',
    companyName: 'BANKCO Ltd',
    horizonLabel: 'FY26E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [gnpaBeat],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Concalls',
    extractedAt: '2025-11-30T00:00:00.000Z',
  };
  const heatmap = computeGuidanceReliabilityHeatmap(peer, guidance);
  assert.deepEqual(
    heatmap.rows.map((r) => r.metric),
    ['sales', 'opm', 'net_profit', 'eps', 'gross_npa'],
  );
  const drift = computeGuidanceDriftSeries(peer, guidance);
  assert.deepEqual(drift.activeMetrics, ['sales', 'opm', 'net_profit', 'eps', 'gross_npa']);
  // Actual 1.7 vs mid 2.0 -> -15% raw drift -> for lower-is-better Gross NPA this is Conservative (beat)
  assert.equal(drift.summaries.gross_npa.bias, 'Conservative');
});

test('H1/H2 period resolution, external LLM normalization, structured speakers, and Direct/Estimated basis', () => {
  assert.equal(resolveGuidancePeriodDate('H1 FY26', 'quarterly'), '2025-09-30');
  assert.equal(resolveGuidancePeriodDate('H2 FY26', 'quarterly'), '2026-03-31');

  const h1Norm = normalizeHalfYearPeriodLabel('H1 FY26');
  assert.ok(h1Norm);
  assert.equal(h1Norm.normalizedLabel, 'Sep 2025');
  assert.equal(h1Norm.periodEndDate, '2025-09-30');

  const h2Norm = normalizeHalfYearPeriodLabel('H2 FY27E');
  assert.ok(h2Norm);
  assert.equal(h2Norm.normalizedLabel, 'Mar 2027');
  assert.equal(h2Norm.periodEndDate, '2027-03-31');

  // Speaker parsing & formatting
  assert.deepEqual(parseSpeakerAttribution('P. Venkatesalu (CEO & MD)'), {
    speakerName: 'P. Venkatesalu',
    speakerDesignation: 'CEO & MD',
    display: 'P. Venkatesalu · CEO & MD',
  });
  assert.equal(
    formatSpeakerAttribution(undefined, 'P. Venkatesalu', 'CEO & MD'),
    'P. Venkatesalu · CEO & MD',
  );

  // External LLM payload with H1 FY26, expanded metrics, Direct/Estimated basis, and annual_report source
  const peer = makeMockPeer('TRENT');
  const rawPayload = JSON.stringify({
    ticker: 'TRENT',
    entries: [
      {
        metric: 'ebitda',
        frequency: 'half_yearly',
        periodLabel: 'H1 FY26',
        valueType: 'absolute_cr',
        low: 1500,
        high: 1650,
        guidanceBasis: 'direct',
        speakerName: 'P. Venkatesalu',
        speakerDesignation: 'CEO & MD',
        sourceType: 'annual_report',
        sourceTitle: 'FY25 Annual Report MD&A',
        quote: 'H1 FY26 EBITDA expected around 1,500-1,650 Cr',
      },
      {
        metric: 'capex',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        valueType: 'absolute_cr',
        low: 900,
        high: 1100,
        guidanceBasis: 'estimated',
        derivationBasis: '200 Zudio stores x Rs 4.5-5.5 Cr capex per store',
        speakerName: 'Neeraj Basur',
        speakerDesignation: 'CFO',
        sourceType: 'quarterly_report',
        sourceTitle: 'Q2 FY26 Results Release',
      },
    ],
  });

  const parsed = parseExternalLlmGuidanceText(rawPayload, { peers: [peer] });
  const trent = parsed.guidanceByTicker['TRENT'];
  assert.ok(trent);
  assert.equal(trent.entries.length, 2);

  const h1Entry = trent.entries.find((e) => e.metric === 'ebitda');
  assert.ok(h1Entry);
  assert.equal(h1Entry.frequency, 'quarterly');
  assert.equal(h1Entry.periodLabel, 'Sep 2025');
  assert.equal(h1Entry.periodEndDate, '2025-09-30');
  assert.equal(h1Entry.guidanceBasis, 'estimated'); // Auto-marked estimated because mapped from H1 FY26
  assert.ok(h1Entry.derivationBasis?.includes('H1 FY26'));
  assert.equal(h1Entry.revisions[0].speakerName, 'P. Venkatesalu');
  assert.equal(h1Entry.revisions[0].speakerDesignation, 'CEO & MD');
  assert.equal(h1Entry.revisions[0].sourceType, 'annual_report');

  const capexEntry = trent.entries.find((e) => e.metric === 'capex');
  assert.ok(capexEntry);
  assert.equal(capexEntry.guidanceBasis, 'estimated');
  assert.equal(capexEntry.derivationBasis, '200 Zudio stores x Rs 4.5-5.5 Cr capex per store');
  assert.equal(capexEntry.revisions[0].sourceType, 'quarterly_report');
});

test('mergeManagementGuidance preserves manual entries and deduplicates/merges revision trails non-destructively', () => {
  const existing: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'Trent Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: 22, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      {
        id: 'manual-capex',
        metric: 'capex',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'absolute_cr',
        currentRange: { low: 800, mid: 900, high: 1000 },
        isHistorical: false,
        guidanceBasis: 'estimated',
        derivationBasis: 'Manual store capex model',
        derivedFromDriverIds: [],
        revisions: [
          {
            id: 'r-manual-1',
            asOfQuarter: 'Q1 FY26',
            reportedDate: '2025-08-05',
            low: 800,
            mid: 900,
            high: 1000,
            direction: 'initial',
            guidanceBasis: 'estimated',
            derivationBasis: 'Manual store capex model',
            speaker: 'CFO',
            sourceType: 'concall',
            sourceTitle: 'Q1 Call',
            quote: 'Capex ~800-1000 Cr',
          },
        ],
      },
      {
        id: 'sales-fy27',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'growth_pct',
        currentRange: { low: 18, mid: 20, high: 22 },
        isHistorical: false,
        guidanceBasis: 'direct',
        derivedFromDriverIds: [],
        revisions: [
          {
            id: 'r-sales-q1',
            asOfQuarter: 'Q1 FY26',
            reportedDate: '2025-08-05',
            low: 18,
            mid: 20,
            high: 22,
            direction: 'initial',
            speaker: 'MD',
            sourceType: 'concall',
            sourceTitle: 'Q1 Call',
            quote: '18-22% growth',
          },
        ],
      },
    ],
    drivers: [],
    statements: ['Initial statement'],
    sources: [{ title: 'Q1 Call', url: 'https://example.com/q1' }],
    sourceSummary: 'Q1 Call',
    extractedAt: '2025-08-06T00:00:00.000Z',
    isUserCustomized: true,
  };

  const incoming: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'Trent Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: 24, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [
      {
        id: 'new-sales-fy27',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'growth_pct',
        currentRange: { low: 22, mid: 24, high: 26 },
        isHistorical: false,
        guidanceBasis: 'direct',
        derivedFromDriverIds: [],
        revisions: [
          {
            id: 'r-sales-q2',
            asOfQuarter: 'Q2 FY26',
            reportedDate: '2025-11-05',
            low: 22,
            mid: 24,
            high: 26,
            direction: 'initial',
            speaker: 'MD',
            sourceType: 'concall',
            sourceTitle: 'Q2 Call',
            quote: 'Raised to 22-26%',
          },
        ],
      },
      {
        id: 'new-borrowings',
        metric: 'borrowings',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'absolute_cr',
        currentRange: { low: 400, mid: 450, high: 500 },
        isHistorical: false,
        guidanceBasis: 'direct',
        derivedFromDriverIds: [],
        revisions: [],
      },
    ],
    drivers: [],
    statements: ['Updated statement'],
    sources: [{ title: 'Q2 Call', url: 'https://example.com/q2' }],
    sourceSummary: 'Q2 Call',
    extractedAt: '2025-11-06T00:00:00.000Z',
  };

  const merged = mergeManagementGuidance(existing, incoming);
  assert.equal(merged.entries.length, 3);
  // Preserves manual capex entry
  assert.ok(merged.entries.some((e) => e.metric === 'capex' && e.derivationBasis === 'Manual store capex model'));
  // Adds new borrowings entry
  assert.ok(merged.entries.some((e) => e.metric === 'borrowings'));
  // Merges Q1 + Q2 revisions for sales FY27E and recomputes Q2 direction as 'raised'
  const mergedSales = merged.entries.find((e) => e.metric === 'sales' && e.periodEndDate === '2027-03-31');
  assert.ok(mergedSales);
  assert.equal(mergedSales.revisions.length, 2);
  assert.equal(mergedSales.revisions[0].direction, 'initial');
  assert.equal(mergedSales.revisions[1].direction, 'raised');
  assert.equal(mergedSales.currentRange.mid, 24);
  assert.equal(merged.sources.length, 2);
});





