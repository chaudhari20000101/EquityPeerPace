import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  FinancialRow,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  buildReadOnlySnapshotPayload,
  generateReadOnlySnapshotHtml,
  getSnapshotExportFilename,
  sanitizeHttpUrl,
  serializeJsonForScriptTag,
} from './htmlSnapshotExport.ts';

function makeRow(label: string, values: (number | null)[], isPercent = false, isStrong = false): FinancialRow {
  return {
    label,
    values,
    rawValues: values.map((v) => (v === null ? '' : isPercent ? `${v}%` : String(v))),
    isStrong,
    isPercent,
  };
}

function buildFixturePeer(
  ticker: string,
  companyName: string,
  basePrice: number,
  salesMultiplier: number,
  options?: { screenerUrl?: string },
): CompanyPeerData {
  const weeklyPrices = [
    { date: '2024-03-29', timestamp: Date.parse('2024-03-29T00:00:00Z'), close: basePrice * 0.8 },
    { date: '2024-06-28', timestamp: Date.parse('2024-06-28T00:00:00Z'), close: basePrice * 0.9 },
    { date: '2024-09-27', timestamp: Date.parse('2024-09-27T00:00:00Z'), close: basePrice * 0.95 },
    { date: '2024-12-27', timestamp: Date.parse('2024-12-27T00:00:00Z'), close: basePrice },
    { date: '2025-03-28', timestamp: Date.parse('2025-03-28T00:00:00Z'), close: basePrice * 1.12 },
  ];

  const qCols = ['Mar 2024', 'Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025'];
  const yCols = ['Mar 2023', 'Mar 2024', 'Mar 2025'];

  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName,
    latestPrice: basePrice * 1.12,
    dayChangePct: 1.4,
    currency: 'INR',
    weeklyPrices,
    screener: {
      ticker,
      companyName,
      sourceType: 'consolidated',
      screenerUrl: options?.screenerUrl ?? `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 12000 * salesMultiplier,
        currentPrice: basePrice * 1.12,
        high52W: Math.round(basePrice * 1.2),
        low52W: Math.round(basePrice * 0.75),
        stockPE: 42.5,
        bookValue: 185,
        dividendYieldPct: 0.4,
        rocePct: 24.5,
        roePct: 19.2,
        faceValue: 1,
      },
      quarters: {
        columns: qCols,
        rows: [
          makeRow('Sales +', [220, 240, 260, 290, 310].map((v) => v * salesMultiplier)),
          makeRow('Operating Profit', [30, 34, 38, 44, 48].map((v) => v * salesMultiplier)),
          makeRow('OPM %', [13.6, 14.2, 14.6, 15.2, 15.5], true),
          makeRow('Net Profit +', [18, 21, 23, 27, 30].map((v) => v * salesMultiplier), false, true),
          makeRow('EPS in Rs', [4.2, 4.9, 5.4, 6.1, 6.8]),
        ],
      },
      profitLoss: {
        columns: yCols,
        rows: [
          makeRow('Sales +', [720, 910, 1100].map((v) => v * salesMultiplier)),
          makeRow('Operating Profit', [95, 130, 164].map((v) => v * salesMultiplier)),
          makeRow('OPM %', [13.2, 14.3, 14.9], true),
          makeRow('Net Profit +', [54, 78, 101].map((v) => v * salesMultiplier), false, true),
          makeRow('EPS in Rs', [12.8, 18.2, 23.2]),
        ],
      },
      balanceSheet: {
        columns: yCols,
        rows: [
          makeRow('Reserves', [400, 520, 660].map((v) => v * salesMultiplier)),
          makeRow('Borrowings +', [90, 80, 70].map((v) => v * salesMultiplier)),
        ],
      },
      cashFlow: {
        columns: yCols,
        rows: [
          makeRow('Cash from Operating Activity +', [88, 115, 142].map((v) => v * salesMultiplier)),
          makeRow('Net Cash Flow', [12, 19, 25].map((v) => v * salesMultiplier)),
        ],
      },
      ratios: {
        columns: yCols,
        rows: [
          makeRow('ROCE %', [21, 23, 25], true),
          makeRow('ROE %', [16, 18, 20], true),
        ],
      },
      shareholdingQuarterly: {
        columns: ['Sep 2024', 'Dec 2024', 'Mar 2025'],
        rows: [
          makeRow('Promoters +', [54.2, 54.2, 54.5], true),
          makeRow('FIIs +', [18.1, 18.4, 18.9], true),
          makeRow('DIIs +', [14.0, 14.2, 14.5], true),
        ],
      },
    },
    fetchedAt: '2025-05-01T10:00:00.000Z',
    priceSource: 'yahoo',
  };
}

const EXPANDED_8_PANES: ChartPaneConfig[] = [
  { id: 'pane-1', metric: 'stock_price' },
  { id: 'pane-2', metric: 'q_sales' },
  { id: 'pane-3', metric: 'q_opm' },
  { id: 'pane-4', metric: 'q_net_profit' },
  { id: 'pane-5', metric: 'q_eps' },
  { id: 'pane-6', metric: 'hist_pe' },
  { id: 'pane-7', metric: 'ratio_roce' },
  { id: 'pane-8', metric: 'cf_operating' },
];

function buildFixtureGuidance(ticker: string, companyName: string): ManagementGuidance {
  return {
    ticker,
    companyName,
    horizonLabel: 'FY26E',
    targets: {
      salesGrowthPct: 22,
      opmPct: 15.5,
      netProfitGrowthPct: 25,
      epsTarget: 28,
    },
    entries: [
      {
        id: 'e-q4',
        metric: 'sales',
        frequency: 'quarterly',
        periodLabel: 'Mar 2025',
        periodEndDate: '2025-03-31',
        valueType: 'absolute_cr',
        isHistorical: true,
        currentRange: { low: 295, mid: 305, high: 315 },
        derivedFromDriverIds: ['d-1'],
        revisions: [
          {
            id: 'r-1',
            reportedDate: '2025-01-20',
            asOfQuarter: 'Q3 FY25',
            low: 290,
            mid: 300,
            high: 310,
            direction: 'initial',
            sourceType: 'concall',
            sourceTitle: 'Q3 FY25 Concall',
            sourceUrl: 'https://example.com/q3-call',
            quote: 'Strong festive demand trajectory',
          },
          {
            id: 'r-2',
            reportedDate: '2025-02-18',
            asOfQuarter: 'Q4 FY25',
            low: 295,
            mid: 305,
            high: 315,
            direction: 'raised',
            sourceType: 'filing',
            sourceTitle: 'Investor Update',
            sourceUrl: 'javascript:alert(1)',
            quote: 'Raised range after store openings',
          },
        ],
      },
      {
        id: 'e-fy26',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY26E',
        periodEndDate: '2026-03-31',
        valueType: 'growth_pct',
        isHistorical: false,
        currentRange: { low: 20, mid: 22, high: 24 },
        derivedFromDriverIds: ['d-1'],
        revisions: [
          {
            id: 'r-fy1',
            reportedDate: '2025-05-02',
            asOfQuarter: 'Q4 FY25',
            low: 20,
            mid: 22,
            high: 24,
            direction: 'initial',
            sourceType: 'concall',
            sourceTitle: 'Q4 FY25 Concall',
            quote: 'Management guided 20-24% revenue expansion',
          },
        ],
      },
    ],
    drivers: [
      {
        id: 'd-1',
        sectorType: 'retail',
        driverName: 'Net New Stores FY26',
        guidedRangeText: '85–95 stores',
        derivationNote: 'Incremental store rollout drives top-line growth',
        targetMetrics: ['sales'],
        speaker: 'MD & CEO',
        sourceType: 'concall',
        sourceTitle: 'Q4 Concall',
        sourceDate: '2025-05-02',
        sourceUrl: 'javascript:alert("driver")',
      },
    ],
    statements: ['Store productivity continues to trend above plan'],
    sources: [
      { title: 'Safe Filing', url: 'https://example.com/filing.pdf' },
      { title: 'Unsafe Link', url: 'javascript:evil()' },
    ],
    sourceSummary: 'Q4 FY25 Concall',
    extractedAt: '2025-05-03T08:00:00.000Z',
    isUserCustomized: true,
  };
}

test('sanitizeHttpUrl allows only http/https URLs and strips dangerous schemes', () => {
  assert.equal(sanitizeHttpUrl('https://www.screener.in/company/TRENT/'), 'https://www.screener.in/company/TRENT/');
  assert.equal(sanitizeHttpUrl('http://example.com/report'), 'http://example.com/report');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpUrl('   '), null);
  assert.equal(sanitizeHttpUrl(undefined), null);
});

test('serializeJsonForScriptTag escapes script-breaking sequences cleanly', () => {
  const serialized = serializeJsonForScriptTag({
    note: '</script><script>alert(1)</script> & <!-- danger -->',
  });
  assert.equal(serialized.includes('</script>'), false);
  assert.equal(serialized.includes('<script>'), false);
  assert.equal(serialized.includes('<!--'), false);
  const parsed = JSON.parse(serialized) as { note: string };
  assert.equal(parsed.note, '</script><script>alert(1)</script> & <!-- danger -->');
});

test('getSnapshotExportFilename builds sanitized deterministic HTML filename', () => {
  assert.equal(
    getSnapshotExportFilename(['TRENT', 'V2RETAIL', 'VMART', 'STYLEBAAZA'], '2026-05-14T09:30:00Z'),
    'equitypeerpace-snapshot-TRENT-V2RETAIL-VMART-STYLEBAAZA-2026-05-14.html',
  );
  assert.equal(
    getSnapshotExportFilename(['TRENT', 'V2RETAIL', 'VMART', 'STYLEBAAZA', 'EXTRA'], '2026-05-14T09:30:00Z'),
    'equitypeerpace-snapshot-TRENT-V2RETAIL-VMART-STYLEBAAZA-2026-05-14.html',
  );
  assert.equal(
    getSnapshotExportFilename(['TRENT', 'V2RETAIL'], '2026-05-14T09:30:00Z'),
    'equitypeerpace-snapshot-TRENT-V2RETAIL-2026-05-14.html',
  );
});

test('buildReadOnlySnapshotPayload preserves all 8 panes, guidance drift, radar, and projected financials', () => {
  const p1 = buildFixturePeer('ALPHA', 'Alpha Retail Ltd', 1000, 1);
  const p2 = buildFixturePeer('BETA', 'Beta Retail Ltd', 450, 2);
  const guidance = buildFixtureGuidance('ALPHA', 'Alpha Retail Ltd');

  const payload = buildReadOnlySnapshotPayload({
    peers: [p1, p2],
    panes: EXPANDED_8_PANES,
    timeframe: '5y',
    fairComparison: true,
    multiYAxis: false,
    reportingLagDays: 45,
    focalTicker: 'ALPHA',
    soloTicker: null,
    hiddenTickers: [],
    showGuidanceOverlay: true,
    guidanceByTicker: { ALPHA: guidance },
    exportedAt: '2026-05-14T10:00:00.000Z',
  });

  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.peers.length, 2);
  assert.equal(payload.panes.length, 8);
  assert.deepEqual(
    payload.panes.map((p) => p.metric),
    EXPANDED_8_PANES.map((p) => p.metric),
  );
  assert.ok(payload.timeline.dates.length >= 5);
  assert.equal(payload.radar.axes.length, 4);
  assert.equal(payload.radarMatrix.rows.length, 2);
  assert.equal(payload.radarMatrix.pillarAxes.length, 4);
  assert.ok(payload.radarMatrix.rows.every((r) => r.compositeScore !== null));
  assert.ok(payload.guidanceByTicker.ALPHA);
  assert.equal(payload.guidanceByTicker.ALPHA.drivers[0].sourceUrl, undefined);
  assert.equal(payload.guidanceByTicker.ALPHA.entries[0].revisions[1].sourceUrl, undefined);
  assert.equal(
    payload.guidanceByTicker.ALPHA.entries[0].revisions[0].sourceUrl,
    'https://example.com/q3-call',
  );
  assert.ok(payload.financialsByTicker.ALPHA.projectedColumns.length >= 1);
});

test('generateReadOnlySnapshotHtml creates zero-CDN, zero-API, zero-mutation, XSS-safe offline HTML', () => {
  const adversarialName = 'Alpha </script><script>window.__xss=1</script> Retail';
  const p1 = buildFixturePeer('ALPHA', adversarialName, 1000, 1, {
    screenerUrl: 'javascript:alert(1)',
  });
  const p2 = buildFixturePeer('BETA', 'Beta Retail Ltd', 450, 2);
  const guidance = buildFixtureGuidance('ALPHA', adversarialName);

  const html = generateReadOnlySnapshotHtml({
    peers: [p1, p2],
    panes: EXPANDED_8_PANES,
    timeframe: '3y',
    fairComparison: false,
    multiYAxis: true,
    reportingLagDays: 45,
    focalTicker: 'ALPHA',
    soloTicker: null,
    hiddenTickers: [],
    showGuidanceOverlay: true,
    guidanceByTicker: { ALPHA: guidance },
    exportedAt: '2026-05-14T10:00:00.000Z',
  });

  // Valid HTML5 document structure & embedded JSON payload
  assert.ok(html.toLowerCase().startsWith('<!doctype html>'));
  assert.ok(html.includes('EquityPeerPace Snapshot'));
  assert.ok(html.includes('snap-radar-matrix-panel'));
  assert.ok(html.includes('<script id="equitypeerpace-snapshot-data" type="application/json">'));

  // Zero external CDN stylesheets/fonts/scripts
  assert.equal(html.includes('fonts.googleapis.com'), false);
  assert.equal(html.includes('cdn.jsdelivr.net'), false);
  assert.equal(html.includes('unpkg.com'), false);
  assert.equal(html.includes('cdnjs.cloudflare.com'), false);

  // Zero API fetching or network mutation calls
  assert.equal(html.includes('/api/'), false);
  assert.equal(/\bfetch\s*\(/.test(html), false);
  assert.equal(html.includes('XMLHttpRequest'), false);

  // Zero mutation / data-entry / export UI strings
  for (const forbidden of [
    'Add Stock',
    'Add Chart Pane',
    'Add Range',
    'Add Driver',
    'Save JSON',
    'Load JSON',
    'Share HTML',
    'Extract Guidance',
    'Search Guidance',
    'Import HTML',
    'Price CSV',
    'Reset 8 Defaults',
  ]) {
    assert.equal(
      html.includes(forbidden),
      false,
      `Exported read-only HTML must not include mutation control "${forbidden}"`,
    );
  }

  // Adversarial script injection & javascript: URL neutralization
  assert.equal(html.includes('</script><script>window.__xss=1'), false);
  assert.equal(html.includes('javascript:alert'), false);
  assert.equal(html.includes('javascript:evil'), false);
});

test('buildReadOnlySnapshotPayload and HTML sync custom radarWeights into radarMatrix', () => {
  const alpha = buildFixturePeer('ALPHA', 'Alpha Retail Ltd', 1000, 1);
  const beta = buildFixturePeer('BETA', 'Beta Retail Ltd', 450, 2);
  beta.screener.topRatios.stockPE = 18;
  beta.screener.topRatios.rocePct = 36;
  beta.screener.topRatios.roePct = 30;
  const guidance = buildFixtureGuidance('ALPHA', 'Alpha Retail Ltd');
  const customWeights = {
    valuation: 15,
    capital_return: 40,
    margin_trend: 30,
    guidance: 15,
  };

  const payload = buildReadOnlySnapshotPayload({
    peers: [alpha, beta],
    panes: EXPANDED_8_PANES,
    timeframe: '3y',
    fairComparison: false,
    multiYAxis: false,
    reportingLagDays: 45,
    focalTicker: 'ALPHA',
    soloTicker: null,
    hiddenTickers: [],
    showGuidanceOverlay: true,
    guidanceByTicker: { ALPHA: guidance },
    radarWeights: customWeights,
    exportedAt: '2026-05-14T10:00:00.000Z',
  });

  assert.deepEqual(payload.radarMatrix.weights, customWeights);
  assert.deepEqual(payload.radarMatrix.normalizedWeightShares, customWeights);

  const html = generateReadOnlySnapshotHtml({
    peers: [alpha, beta],
    panes: EXPANDED_8_PANES,
    timeframe: '3y',
    fairComparison: false,
    multiYAxis: false,
    reportingLagDays: 45,
    focalTicker: 'ALPHA',
    soloTicker: null,
    hiddenTickers: [],
    showGuidanceOverlay: true,
    guidanceByTicker: { ALPHA: guidance },
    radarWeights: customWeights,
    exportedAt: '2026-05-14T10:00:00.000Z',
  });
  assert.ok(html.includes('"normalizedWeightShares":{"valuation":15,"capital_return":40,"margin_trend":30,"guidance":15}'));
});

test('snapshot embeds full 8-tab matrixExtended payload and interactive tab markup with safe thesisNotes', () => {
  const alpha = buildFixturePeer('ALPHA', 'Alpha Retail Ltd', 1000, 1);
  const beta = buildFixturePeer('BETA', 'Beta Retail Ltd', 450, 2);
  const guidance = buildFixtureGuidance('ALPHA', 'Alpha Retail Ltd');

  const payload = buildReadOnlySnapshotPayload({
    peers: [alpha, beta],
    panes: EXPANDED_8_PANES,
    timeframe: '3y',
    fairComparison: false,
    multiYAxis: false,
    reportingLagDays: 45,
    focalTicker: 'ALPHA',
    soloTicker: null,
    hiddenTickers: [],
    showGuidanceOverlay: true,
    guidanceByTicker: { ALPHA: guidance },
    thesisNotes: {
      ALPHA: {
        ticker: 'ALPHA',
        conviction: 'High',
        stance: 'Bullish',
        targetBuyPrice: 980,
        targetExitPrice: 1450,
        thesis: 'Operating leverage </script><script>window.__thesisXss=1</script>',
        catalysts: 'Store rollout ramp',
        risks: 'Margin pressure',
        updatedAt: '2026-05-14T09:00:00Z',
      },
    },
    exportedAt: '2026-05-14T10:00:00.000Z',
  });

  assert.ok(payload.matrixExtended);
  assert.equal(payload.matrixExtended.scatterPresets.length, 5);
  assert.ok(payload.matrixExtended.scenarios.pe.length >= 2);
  assert.equal(payload.matrixExtended.cashWc.length, 2);
  assert.equal(payload.matrixExtended.thesis.length, 2);
  assert.equal(payload.matrixExtended.thesis[0].conviction, 'High');
  assert.equal(payload.matrixExtended.thesis[0].targetBuyPrice, 980);
  assert.ok(payload.matrixExtended.correlation.windows['1Y']);

  const html = generateReadOnlySnapshotHtml({
    peers: [alpha, beta],
    panes: EXPANDED_8_PANES,
    timeframe: '3y',
    fairComparison: false,
    multiYAxis: false,
    reportingLagDays: 45,
    focalTicker: 'ALPHA',
    soloTicker: null,
    hiddenTickers: [],
    showGuidanceOverlay: true,
    guidanceByTicker: { ALPHA: guidance },
    thesisNotes: {
      ALPHA: {
        ticker: 'ALPHA',
        conviction: 'High',
        stance: 'Bullish',
        targetBuyPrice: 980,
        targetExitPrice: 1450,
        thesis: 'Operating leverage </script><script>window.__thesisXss=1</script>',
        catalysts: 'Store rollout ramp',
        risks: 'Margin pressure',
        updatedAt: '2026-05-14T09:00:00Z',
      },
    },
    exportedAt: '2026-05-14T10:00:00.000Z',
  });

  for (const id of [
    'snap-theme-toggle',
    'data-theme="dark"',
    '@media print',
    'snap-matrix-tabs',
    'snap-tab-metrics',
    'snap-tab-radar_matrix',
    'snap-tab-scatter',
    'snap-tab-scenarios',
    'snap-tab-relative',
    'snap-tab-cash_wc',
    'snap-tab-thesis',
    'snap-tab-correlation',
    'snap-scatter-panel',
    'snap-scenarios-panel',
    'snap-relative-panel',
    'snap-cash-wc-panel',
    'snap-thesis-panel',
    'snap-correlation-panel',
  ]) {
    assert.ok(html.includes(id), `Expected exported snapshot HTML to include ${id}`);
  }
  assert.equal(html.includes('</script><script>window.__thesisXss=1'), false);
});
