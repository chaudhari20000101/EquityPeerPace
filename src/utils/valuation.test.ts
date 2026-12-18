import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CHART_METRIC_KEYS,
  applyReportingLag,
  buildAlignedPaneData,
  buildDefaultChartPanes,
  buildMasterWeeklyTimeline,
  clampZoomWindow,
  computeGuidanceProjection,
  computePeerAxisDomains,
  computePeerRadarMetrics,
  computeValuationSeriesForPeer,
  computeWeeklyPeSeries,
  findRowByKeywords,
  getAvailableMetricOptions,
  getInitialZoomWindowForTimeframe,
  getMetricDerivationNote,
  isLegacyOrCanonicalDefaultPaneMetrics,
  panZoomWindow,
  parsePeriodEndMs,
  shouldAdoptSavedChartPanes,
  zoomWindowAroundCenter,
} from './valuation.ts';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';

function createMockPeer(ticker: string, priceBase: number, epsQuarterly: number): CompanyPeerData {
  const startMs = Date.UTC(2024, 0, 5); // Jan 5 2024 Friday
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const weeklyPrices = Array.from({ length: 100 }, (_, i) => {
    const ts = startMs + i * weekMs;
    const d = new Date(ts);
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
    // Vary price deterministically to test percentiles
    const close = Math.round((priceBase + i * 2) * 100) / 100;
    return { date, timestamp: ts, close };
  });

  const qCols = ['Mar 2023', 'Jun 2023', 'Sep 2023', 'Dec 2023', 'Mar 2024', 'Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025'];
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Ltd`,
    latestPrice: weeklyPrices[weeklyPrices.length - 1].close,
    dayChangePct: 1.2,
    currency: 'INR',
    weeklyPrices,
    fetchedAt: '2026-01-01T00:00:00.000Z',
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 50000,
        currentPrice: weeklyPrices[weeklyPrices.length - 1].close,
        high52W: priceBase + 250,
        low52W: priceBase,
        stockPE: null,
        bookValue: 100,
        dividendYieldPct: 0.2,
        rocePct: 24,
        roePct: 21,
        faceValue: 1,
      },
      quarters: {
        columns: qCols,
        rows: [
          {
            label: 'Sales',
            values: qCols.map((_, idx) => 1000 + idx * 100),
            rawValues: qCols.map((_, idx) => String(1000 + idx * 100)),
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'Operating Profit',
            values: qCols.map((_, idx) => 150 + idx * 15),
            rawValues: qCols.map((_, idx) => String(150 + idx * 15)),
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: qCols.map(() => 15),
            rawValues: qCols.map(() => '15%'),
            isStrong: false,
            isPercent: true,
          },
          {
            label: 'Net Profit',
            values: qCols.map(() => 100),
            rawValues: qCols.map(() => '100'),
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'EPS in Rs',
            values: qCols.map(() => epsQuarterly),
            rawValues: qCols.map(() => String(epsQuarterly)),
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      profitLoss: {
        columns: ['Mar 2023', 'Mar 2024', 'Mar 2025', 'TTM'],
        rows: [
          { label: 'Sales', values: [3000, 4000, 5000, 5200], rawValues: ['3,000', '4,000', '5,000', '5,200'], isStrong: false, isPercent: false },
          { label: 'Expenses', values: [2550, 3400, 4250, 4420], rawValues: ['2,550', '3,400', '4,250', '4,420'], isStrong: false, isPercent: false },
          { label: 'Operating Profit', values: [450, 600, 750, 780], rawValues: ['450', '600', '750', '780'], isStrong: true, isPercent: false },
          { label: 'OPM %', values: [15, 15, 15, 15], rawValues: ['15%', '15%', '15%', '15%'], isStrong: false, isPercent: true },
          { label: 'Net Profit', values: [280, 360, 450, 480], rawValues: ['280', '360', '450', '480'], isStrong: true, isPercent: false },
          { label: 'EPS in Rs', values: [12, 16, 20, 20], rawValues: ['12', '16', '20', '20'], isStrong: false, isPercent: false },
        ],
      },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholdingQuarterly: { columns: [], rows: [] },
    },
  };
}

test('applyReportingLag offsets quarter-end dates by 45 days', () => {
  const sepEnd = parsePeriodEndMs('Sep 2026');
  assert.ok(sepEnd !== null);
  const lagged = applyReportingLag(sepEnd, 45);
  const diffDays = (lagged - sepEnd) / (24 * 60 * 60 * 1000);
  assert.equal(diffDays, 45);
  assert.equal(new Date(lagged).toISOString().slice(0, 10), '2026-11-14');
});

test('computeWeeklyPeSeries produces historical weekly TTM P/E values accurately', () => {
  const peer = createMockPeer('TRENT', 400, 5); // TTM EPS = 20, Mar 2023 annual EPS = 12, price rises 400 -> 598
  const seriesNoLag = computeWeeklyPeSeries(peer, 0);
  assert.equal(seriesNoLag.length, 100);
  assert.equal(seriesNoLag[0].pe, 20); // 400 / 20
  assert.equal(seriesNoLag[seriesNoLag.length - 1].pe, 29.9); // 598 / 20

  // With +45d lag, Jan 5 2024 falls back to Mar 2023 annual EPS (12 -> 33.33x);
  // Dec 2023 4Q TTM EPS (20) becomes effective on 2024-02-14 -> index 6 (2024-02-16, close=412) is 20.6x
  const seriesLagged = computeWeeklyPeSeries(peer, 45);
  assert.equal(seriesLagged.length, 100);
  assert.equal(seriesLagged[0].pe, 33.33);
  assert.equal(seriesLagged[6].pe, 20.6);
  assert.equal(seriesLagged[seriesLagged.length - 1].pe, 29.9);
});

test('computeGuidanceProjection returns null when unguided and projects 1st-level P&L strictly from explicit guidance', () => {
  const peer = createMockPeer('TRENT', 400, 5); // latestPrice = 598, TTM Sales = 5200, TTM OPM = 15%, TTM EPS = 20

  // 1) No guidance => strictly null (no synthetic trailing run-rate fallback)
  assert.equal(computeGuidanceProjection(peer, null), null);

  // 2) Guidance with all null numeric targets => strictly null
  const emptyGuidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'Trent Ltd',
    horizonLabel: 'FY27E',
    targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
    entries: [],
    drivers: [],
    statements: ['Qualitative expansion commentary only.'],
    sources: [],
    sourceSummary: 'Q2 Concall',
    extractedAt: '2026-01-01T00:00:00.000Z',
  };
  assert.equal(computeGuidanceProjection(peer, emptyGuidance), null);

  // 3) Explicit numeric guidance => accurate 1st-level P&L projection
  const guidance: ManagementGuidance = {
    ticker: 'TRENT',
    companyName: 'Trent Ltd',
    horizonLabel: 'FY27E',
    targets: {
      salesGrowthPct: 25,
      opmPct: 16,
      netProfitGrowthPct: null,
      epsTarget: null,
    },
    entries: [],
    drivers: [],
    statements: ['Management guided 25% revenue growth and 16% OPM.'],
    sources: [],
    sourceSummary: 'Q2 Concall',
    extractedAt: '2026-01-01T00:00:00.000Z',
  };

  const proj = computeGuidanceProjection(peer, guidance);
  assert.ok(proj !== null);
  assert.equal(proj.projectedSales, 6500); // 5200 * 1.25
  assert.equal(proj.projectedOpmPct, 16);
  assert.equal(proj.projectedOperatingProfit, 1040); // 6500 * 16%
  // Operating profit grew 1040 / 780 = 1.3333x -> projected EPS = 26.67
  assert.ok(proj.projectedEps !== null && Math.abs(proj.projectedEps - 26.67) < 0.05);
});

test('Fair Comparison Mode indexes all peers to 0% at start of visible window with strictly historical rows and no cone', () => {
  const p1 = createMockPeer('TRENT', 1000, 10);
  const p2 = createMockPeer('V2RETAIL', 100, 2);
  const timeline = buildMasterWeeklyTimeline([p1, p2], '5y');

  const rows = buildAlignedPaneData({
    peers: [p1, p2],
    timeline,
    metric: 'stock_price',
    fairComparison: true,
    reportingLagDays: 45,
  });

  // First point for both stocks must be indexed to 0% while retaining actual un-indexed rawValues
  assert.equal(rows[0]['TRENT'], 0);
  assert.equal(rows[0]['V2RETAIL'], 0);
  assert.equal(rows[0].rawValues?.['TRENT'], 1000);
  assert.equal(rows[0].rawValues?.['V2RETAIL'], 100);
  // Strictly historical timeline: no synthetic cone series emitted
  assert.equal(rows.length, p1.weeklyPrices.length);
  const lastRow = rows[rows.length - 1];
  assert.equal(lastRow['coneLow'], undefined);
  assert.equal(lastRow['coneMid'], undefined);
  assert.equal(lastRow['coneHigh'], undefined);
});

test('zoomWindowAroundCenter and panZoomWindow zoom and scroll X-axis window safely within bounds', () => {
  const full = { start: 0, end: 151 };
  const zoomedIn = zoomWindowAroundCenter(full, 152, 0.5);
  assert.ok(zoomedIn.end - zoomedIn.start < full.end - full.start);
  assert.ok(zoomedIn.start > 0 && zoomedIn.end < 151);

  const pannedLeft = panZoomWindow(zoomedIn, 152, -20);
  assert.equal(pannedLeft.end - pannedLeft.start, zoomedIn.end - zoomedIn.start);
  assert.equal(pannedLeft.start, zoomedIn.start - 20);

  // Clamping enforces minimum span and bounds
  const clamped = clampZoomWindow(-10, 2, 152, 12);
  assert.equal(clamped.start, 0);
  assert.equal(clamped.end, 12);
});

test('getInitialZoomWindowForTimeframe defaults to last 13 quarters and next 4 quarters when forward guidance extends further', () => {
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  // 260 historical weeks (~5y ending 2026-11-27) + 130 future weeks (~2.5y up to May 2029)
  const latestHistMs = Date.UTC(2026, 10, 27);
  const timeline = [];
  for (let i = -259; i <= 130; i++) {
    const ts = latestHistMs + i * weekMs;
    const d = new Date(ts);
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
    timeline.push({ date, timestamp: ts, ...(i > 0 ? { isFuture: true } : {}) });
  }

  const lastHistIdx = 259;

  // Default 3y window: last 13 quarters (~169 wks) + next 4 quarters (~52 wks), NOT all the way to May 2029
  const defaultWin = getInitialZoomWindowForTimeframe(timeline, '3y');
  const pastWeeks = lastHistIdx - defaultWin.start;
  const futureWeeks = defaultWin.end - lastHistIdx;
  assert.ok(pastWeeks >= 168 && pastWeeks <= 170, `Expected ~169 past weeks (13Q), got ${pastWeeks}`);
  assert.ok(futureWeeks >= 51 && futureWeeks <= 53, `Expected ~52 future weeks (4Q), got ${futureWeeks}`);
  assert.ok(defaultWin.end < timeline.length - 1, 'Default window should stop at +4Q instead of May 2029');

  // 1y window: last 4 quarters (~52 wks) + next 4 quarters (~52 wks)
  const oneYrWin = getInitialZoomWindowForTimeframe(timeline, '1y');
  assert.ok(lastHistIdx - oneYrWin.start >= 51 && lastHistIdx - oneYrWin.start <= 53);
  assert.ok(oneYrWin.end - lastHistIdx >= 51 && oneYrWin.end - lastHistIdx <= 53);

  // 5y window: full range through end of forward guidance
  const fiveYrWin = getInitialZoomWindowForTimeframe(timeline, '5y');
  assert.deepEqual(fiveYrWin, { start: 0, end: timeline.length - 1 });

  // Without future guidance, default 3y ends cleanly at the latest historical slot
  const histOnlyTimeline = timeline.slice(0, lastHistIdx + 1);
  const histOnlyWin = getInitialZoomWindowForTimeframe(histOnlyTimeline, '3y');
  assert.equal(histOnlyWin.end, lastHistIdx);
  assert.ok(lastHistIdx - histOnlyWin.start >= 168 && lastHistIdx - histOnlyWin.start <= 170);
});

test('buildAlignedPaneData slices to shared zoomWindow and re-indexes Fair Comparison to 0% at zoomed start', () => {
  const p1 = createMockPeer('TRENT', 1000, 10);
  const p2 = createMockPeer('V2RETAIL', 100, 2);
  const timeline = buildMasterWeeklyTimeline([p1, p2], '5y');
  const zoomWindow = { start: 25, end: 80 };

  const rows = buildAlignedPaneData({
    peers: [p1, p2],
    timeline,
    zoomWindow,
    metric: 'stock_price',
    fairComparison: true,
    reportingLagDays: 45,
  });

  assert.equal(rows.length, zoomWindow.end - zoomWindow.start + 1);
  assert.equal(rows[0].date, timeline[zoomWindow.start].date);
  assert.equal(rows[rows.length - 1].date, timeline[zoomWindow.end].date);
  // Both stocks re-index to 0% at the zoomed start date
  assert.equal(rows[0]['TRENT'], 0);
  assert.equal(rows[0]['V2RETAIL'], 0);
});

test('fundamental metric panes interpolate linearly between quarterly announcements (no flat step plateaus)', () => {
  const p1 = createMockPeer('TRENT', 1000, 10);
  const timeline = buildMasterWeeklyTimeline([p1], '5y');

  const rows = buildAlignedPaneData({
    peers: [p1],
    timeline,
    metric: 'q_sales',
    fairComparison: false,
    reportingLagDays: 45,
  });

  const nonNullValues = rows
    .map((r) => r['TRENT'])
    .filter((v): v is number => typeof v === 'number');

  assert.ok(nonNullValues.length > 20);
  // Consecutive weeks between growing quarters must strictly increase rather than staying flat
  let increasingSteps = 0;
  for (let i = 1; i < nonNullValues.length; i++) {
    if (nonNullValues[i] > nonNullValues[i - 1]) {
      increasingSteps++;
    }
  }
  assert.ok(
    increasingSteps > nonNullValues.length * 0.7,
    `Expected smooth continuous line progression, got ${increasingSteps}/${nonNullValues.length} increasing weeks`,
  );
});

test('quarterly and yearly panes mark exact actual release slots in actualDots without marking interpolated weeks', () => {
  const p1 = createMockPeer('TRENT', 1000, 10);
  const timeline = buildMasterWeeklyTimeline([p1], '5y');

  // 1) Quarterly Sales: dots only at actual reported quarters with exact quarterly values
  const qRows = buildAlignedPaneData({
    peers: [p1],
    timeline,
    metric: 'q_sales',
    fairComparison: false,
    reportingLagDays: 45,
  });

  const qDotRows = qRows.filter((r) => Boolean(r.actualDots?.['TRENT']));
  const qNonNullRows = qRows.filter((r) => typeof r['TRENT'] === 'number');
  // Mock has 9 quarters spanning Mar 2023..Mar 2025; those falling inside Jan 2024..Nov 2025 timeline are marked
  assert.ok(qDotRows.length >= 5 && qDotRows.length <= 9, `Unexpected quarterly dot count: ${qDotRows.length}`);
  assert.ok(qDotRows.length < qNonNullRows.length / 4, 'Intermediate interpolated weeks must not receive dots');
  // Every dot value must match an exact un-interpolated quarterly figure (1000, 1100, ..., 1800)
  for (const row of qDotRows) {
    assert.equal((row['TRENT'] as number) % 100, 0);
  }

  // 2) Yearly Sales: dots placed at actual annual P&L releases (Mar 2024 -> 4000, Mar 2025 -> 5000)
  const yRows = buildAlignedPaneData({
    peers: [p1],
    timeline,
    metric: 'y_sales',
    fairComparison: false,
    reportingLagDays: 45,
  });

  const yDotRows = yRows.filter((r) => Boolean(r.actualDots?.['TRENT']));
  assert.equal(yDotRows.length, 2);
  assert.equal(yDotRows[0].actualDots?.['TRENT'], 'Mar 2024');
  assert.equal(yDotRows[0]['TRENT'], 4000);
  assert.equal(yDotRows[1].actualDots?.['TRENT'], 'Mar 2025');
  assert.equal(yDotRows[1]['TRENT'], 5000);

  // 3) Stock Price pane must never emit actualDots
  const priceRows = buildAlignedPaneData({
    peers: [p1],
    timeline,
    metric: 'stock_price',
    fairComparison: false,
    reportingLagDays: 45,
  });
  const priceDotRows = priceRows.filter((r) => Boolean(r.actualDots?.['TRENT']));
  assert.equal(priceDotRows.length, 0);
});

test('getAvailableMetricOptions dynamically filters absent items and resolves bank/non-bank aliases cleanly', () => {
  const retail = createMockPeer('TRENT', 1000, 10);
  retail.screener.balanceSheet = {
    columns: ['Mar 2024', 'Mar 2025'],
    rows: [
      { label: 'Borrowings', values: [300, 450], rawValues: ['300', '450'], isStrong: false, isPercent: false },
      { label: 'Total Assets', values: [5000, 6200], rawValues: ['5,000', '6,200'], isStrong: true, isPercent: false },
    ],
  };
  retail.screener.cashFlow = {
    columns: ['Mar 2024', 'Mar 2025'],
    rows: [
      { label: 'Cash from Operating Activity', values: [700, 920], rawValues: ['700', '920'], isStrong: false, isPercent: false },
      { label: 'Free Cash Flow', values: [400, 560], rawValues: ['400', '560'], isStrong: false, isPercent: false },
      { label: 'CFO/EBITDA', values: [72, 78], rawValues: ['72%', '78%'], isStrong: false, isPercent: true },
    ],
  };
  retail.screener.ratios = {
    columns: ['Mar 2024', 'Mar 2025'],
    rows: [
      { label: 'Debtor Days', values: [4, 5], rawValues: ['4', '5'], isStrong: false, isPercent: false },
      { label: 'ROCE %', values: [24, 28], rawValues: ['24%', '28%'], isStrong: true, isPercent: true },
    ],
  };
  retail.screener.shareholdingQuarterly = {
    columns: ['Dec 2024', 'Mar 2025'],
    rows: [
      { label: 'Promoters', values: [37, 37], rawValues: ['37%', '37%'], isStrong: false, isPercent: true },
      { label: 'No. of Shareholders', values: [180000, 195000], rawValues: ['1,80,000', '1,95,000'], isStrong: false, isPercent: false },
    ],
  };

  // Bank peer using Revenue / Financing Profit / Financing Margin % / Borrowing / Deposits / Gross NPA % / ROE %
  const bank = createMockPeer('HDFCBANK', 1500, 20);
  bank.screener.quarters = {
    columns: ['Mar 2024', 'Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025'],
    rows: [
      { label: 'Revenue', values: [70000, 72000, 75000, 78000, 81000], rawValues: ['70,000', '72,000', '75,000', '78,000', '81,000'], isStrong: false, isPercent: false },
      { label: 'Financing Profit', values: [12000, 12500, 13000, 13600, 14200], rawValues: ['12,000', '12,500', '13,000', '13,600', '14,200'], isStrong: true, isPercent: false },
      { label: 'Financing Margin %', values: [17, 17.3, 17.4, 17.5, 17.6], rawValues: ['17%', '17.3%', '17.4%', '17.5%', '17.6%'], isStrong: false, isPercent: true },
      { label: 'Profit before tax', values: [21000, 21500, 22000, 22500, 23000], rawValues: ['21,000', '21,500', '22,000', '22,500', '23,000'], isStrong: true, isPercent: false },
      { label: 'Gross NPA %', values: [1.24, 1.33, 1.36, 1.42, 1.38], rawValues: ['1.24%', '1.33%', '1.36%', '1.42%', '1.38%'], isStrong: false, isPercent: true },
      { label: 'Net NPA %', values: [0.33, 0.39, 0.41, 0.46, 0.43], rawValues: ['0.33%', '0.39%', '0.41%', '0.46%', '0.43%'], isStrong: false, isPercent: true },
    ],
  };
  bank.screener.balanceSheet = {
    columns: ['Mar 2024', 'Mar 2025'],
    rows: [
      { label: 'Deposits', values: [2300000, 2600000], rawValues: ['23,00,000', '26,00,000'], isStrong: false, isPercent: false },
      { label: 'Borrowing', values: [600000, 580000], rawValues: ['6,00,000', '5,80,000'], isStrong: false, isPercent: false },
    ],
  };
  bank.screener.ratios = {
    columns: ['Mar 2024', 'Mar 2025'],
    rows: [
      { label: 'ROE %', values: [16, 17], rawValues: ['16%', '17%'], isStrong: false, isPercent: true },
    ],
  };

  // Safe row lookup: "tax %" must NOT accidentally match "Profit before tax"
  assert.equal(findRowByKeywords(bank.screener.quarters, ['tax %']), null);

  // 1) Retail-only basket: includes FCF, CFO/EBITDA, ROCE %, No. of Shareholders; omits Gross NPA %, Deposits, ROE %
  const retailOpts = getAvailableMetricOptions([retail]);
  const retailKeys = new Set(retailOpts.map((o) => o.key));
  assert.ok(retailKeys.has('cf_fcf'));
  assert.ok(retailKeys.has('cf_cfo_ebitda'));
  assert.ok(retailKeys.has('ratio_roce'));
  assert.ok(retailKeys.has('shp_shareholders'));
  assert.equal(retailKeys.has('q_gross_npa'), false);
  assert.equal(retailKeys.has('bs_deposits'), false);
  assert.equal(retailKeys.has('ratio_roe'), false);
  assert.equal(retailOpts.find((o) => o.key === 'q_sales')?.label, 'Quarterly Sales (₹ Cr)');

  // 2) Bank-only basket: adapts labels to Revenue / Financing Profit / Financing Margin % and includes NPA/Deposits/ROE
  const bankOpts = getAvailableMetricOptions([bank]);
  const bankKeys = new Set(bankOpts.map((o) => o.key));
  assert.ok(bankKeys.has('q_gross_npa'));
  assert.ok(bankKeys.has('q_net_npa'));
  assert.ok(bankKeys.has('bs_deposits'));
  assert.ok(bankKeys.has('bs_borrowings'));
  assert.ok(bankKeys.has('ratio_roe'));
  assert.equal(bankKeys.has('ratio_roce'), false);
  assert.equal(bankKeys.has('cf_cfo_ebitda'), false);
  assert.equal(bankOpts.find((o) => o.key === 'q_sales')?.label, 'Quarterly Revenue (₹ Cr)');
  assert.equal(bankOpts.find((o) => o.key === 'q_op')?.label, 'Quarterly Financing Profit (₹ Cr)');

  // 3) Mixed basket (Retail + Bank): shows combined alias label and plots both Borrowings & Borrowing seamlessly
  const mixedOpts = getAvailableMetricOptions([retail, bank]);
  assert.equal(mixedOpts.find((o) => o.key === 'q_sales')?.label, 'Quarterly Sales / Revenue (₹ Cr)');
  assert.equal(
    mixedOpts.find((o) => o.key === 'q_op')?.label,
    'Quarterly Operating / Financing Profit (₹ Cr)',
  );

  const timeline = buildMasterWeeklyTimeline([retail, bank], '5y');
  const borrowRows = buildAlignedPaneData({
    peers: [retail, bank],
    timeline,
    metric: 'bs_borrowings',
    fairComparison: false,
    reportingLagDays: 45,
  });
  const retailDot = borrowRows.find((r) => r.actualDots?.['TRENT'] === 'Mar 2025');
  const bankDot = borrowRows.find((r) => r.actualDots?.['HDFCBANK'] === 'Mar 2025');
  assert.equal(retailDot?.['TRENT'], 450);
  assert.equal(bankDot?.['HDFCBANK'], 580000);
});

test('computePeerAxisDomains fits each peer independently to its own scale', () => {
  const rows = [
    { date: '2025-01-03', timestamp: 1, TRENT: 4000, V2RETAIL: 100 },
    { date: '2025-06-06', timestamp: 2, TRENT: 6000, V2RETAIL: 200 },
  ];

  const domains = computePeerAxisDomains(rows, ['TRENT', 'V2RETAIL']);
  // TRENT tightly fits 4000..6000 with 6% padding (~3880..6120)
  assert.ok(domains['TRENT'][0] < 4000 && domains['TRENT'][0] > 3800);
  assert.ok(domains['TRENT'][1] > 6000 && domains['TRENT'][1] < 6200);
  // V2RETAIL stays tightly fitted to 100..200 (~94..206) instead of being crushed by TRENT's 6000 scale
  assert.ok(domains['V2RETAIL'][0] >= 90 && domains['V2RETAIL'][0] <= 100);
  assert.ok(domains['V2RETAIL'][1] >= 200 && domains['V2RETAIL'][1] <= 210);
});

test('computes Quarterly and Yearly P/E, EV/EBITDA, P/B, and Market Cap/Sales valuation charts accurately', () => {
  // Construct a clean peer with exact 10 Cr split-adjusted shares and constant ₹500 weekly price
  // => Market Cap = ₹5,000 Cr across all dates
  const peer = createMockPeer('VALTEST', 500, 5);
  peer.weeklyPrices = peer.weeklyPrices.map((pt) => ({ ...pt, close: 500 }));
  peer.latestPrice = 500;
  peer.screener.topRatios.currentPrice = 500;
  peer.screener.topRatios.marketCapCr = 5000; // 10 Cr shares

  // Align P&L Net Profit / EPS to exact 10 Cr shares:
  // Mar 2024: Sales=2000, OP=400, NP=200, EPS=20 -> Yearly P/E=25x, Yearly MCap/Sales=2.5x
  // Mar 2025: Sales=2500, OP=500, NP=250, EPS=25 -> Yearly P/E=20x, Yearly MCap/Sales=2.0x
  peer.screener.profitLoss = {
    columns: ['Mar 2024', 'Mar 2025', 'TTM'],
    rows: [
      { label: 'Sales', values: [2000, 2500, 2500], rawValues: ['2,000', '2,500', '2,500'], isStrong: false, isPercent: false },
      { label: 'Operating Profit', values: [400, 500, 500], rawValues: ['400', '500', '500'], isStrong: true, isPercent: false },
      { label: 'Net Profit', values: [200, 250, 250], rawValues: ['200', '250', '250'], isStrong: true, isPercent: false },
      { label: 'EPS in Rs', values: [20, 25, 25], rawValues: ['20', '25', '25'], isStrong: false, isPercent: false },
    ],
  };

  // Balance Sheet (semi-annual Mar & Sep):
  // Mar 2024: Equity=10 + Reserves=990 = 1000 Cr Book Equity -> P/B = 5.0x; Borrowings=1000 -> EV=6000 -> EV/EBITDA = 6000/400 = 15.0x
  // Sep 2024: Equity=10 + Reserves=1240 = 1250 Cr Book Equity -> P/B = 4.0x; Borrowings=500 -> EV=5500
  // Mar 2025: Equity=10 + Reserves=1990 = 2000 Cr Book Equity -> P/B = 2.5x; Borrowings=500 -> EV=5500 -> EV/EBITDA = 5500/500 = 11.0x
  peer.screener.balanceSheet = {
    columns: ['Mar 2024', 'Sep 2024', 'Mar 2025'],
    rows: [
      { label: 'Equity Capital', values: [10, 10, 10], rawValues: ['10', '10', '10'], isStrong: false, isPercent: false },
      { label: 'Reserves', values: [990, 1240, 1990], rawValues: ['990', '1,240', '1,990'], isStrong: false, isPercent: false },
      { label: 'Borrowings', values: [1000, 500, 500], rawValues: ['1,000', '500', '500'], isStrong: false, isPercent: false },
    ],
  };

  // 1) Quarterly P/E (Rolling 4Q TTM EPS = 4 * 5 = 20 => P/E = 500 / 20 = 25x)
  const qPe = computeValuationSeriesForPeer(peer, 'val_q_pe', 45);
  assert.ok(qPe.length >= 4);
  for (const pt of qPe) {
    assert.equal(pt.value, 25);
  }

  // 2) Quarterly EV / EBITDA
  const qEv = computeValuationSeriesForPeer(peer, 'val_q_ev_ebitda', 45);
  assert.ok(qEv.length >= 4);
  assert.ok(qEv.every((pt) => pt.value > 0));

  // 3) Quarterly P/B (includes Sep 2024 -> 4.0x and Dec 2024 carrying Sep BS -> 4.0x)
  const qPb = computeValuationSeriesForPeer(peer, 'val_q_pb', 45);
  const sepPb = qPb.find((pt) => pt.periodLabel === 'Sep 2024');
  assert.equal(sepPb?.value, 4);

  // 4) Quarterly Market Cap / Sales
  const qPs = computeValuationSeriesForPeer(peer, 'val_q_mcap_sales', 45);
  assert.ok(qPs.length >= 4);

  // 5) Only Weekly + Quarterly + Guided Forward Valuation metrics appear under Valuation (Yearly Valuation removed)
  const avail = getAvailableMetricOptions([peer]);
  const valKeys = avail.filter((m) => m.category === 'Valuation').map((m) => m.key);
  assert.deepEqual(valKeys, [
    'hist_pe',
    'val_q_pe',
    'val_q_ev_ebitda',
    'val_q_pb',
    'val_q_mcap_sales',
    'val_fwd_pe',
    'val_fwd_ev_ebitda',
  ]);
  assert.equal(
    avail.some((m) => m.label.toLowerCase().includes('yearly') && m.category === 'Valuation'),
    false,
    'Yearly valuation options should not appear in the pane dropdown',
  );

  // 6) Aligned pane data emits actualDots for quarterly valuation series (e.g. Quarterly P/B)
  const timeline = buildMasterWeeklyTimeline([peer], '5y');
  const aligned = buildAlignedPaneData({
    peers: [peer],
    timeline,
    metric: 'val_q_pb',
    fairComparison: false,
    reportingLagDays: 45,
  });
  const dots = aligned.filter((r) => Boolean(r.actualDots?.['VALTEST']));
  assert.ok(dots.length >= 4);
  assert.ok(dots.some((d) => d['VALTEST'] === 4));
});

test('getMetricDerivationNote returns explanations only for derived TTM and Valuation metrics (excluding Stock Price and direct Screener rows)', () => {
  const derivedKeys = [
    'ttm_sales',
    'ttm_op',
    'ttm_net_profit',
    'ttm_eps',
    'hist_pe',
    'val_q_pe',
    'val_q_ev_ebitda',
    'val_q_pb',
    'val_q_mcap_sales',
    'val_fwd_pe',
    'val_fwd_ev_ebitda',
  ] as const;

  for (const key of derivedKeys) {
    const note45 = getMetricDerivationNote(key, 45);
    assert.ok(note45 && note45.length > 20, `Expected derivation note for ${key}`);
    assert.ok(note45.includes('+45d reporting lag'), `Expected lag info in ${key} note`);

    const note0 = getMetricDerivationNote(key, 0);
    assert.ok(note0?.includes('0d lag'), `Expected 0d lag wording in ${key} note`);
  }

  const nonDerivedKeys = [
    'stock_price',
    'q_sales',
    'q_eps',
    'y_sales',
    'y_net_profit',
    'bs_borrowings',
    'cf_operating',
    'ratio_roce',
    'shp_promoters',
  ] as const;

  for (const key of nonDerivedKeys) {
    assert.equal(
      getMetricDerivationNote(key, 45),
      null,
      `Did not expect derivation note for direct/price metric ${key}`,
    );
  }
});

test('single-stock mode builds actual-value historical price chart cleanly without synthetic projections', () => {
  const solo = createMockPeer('TRENT', 1000, 10);
  const timeline = buildMasterWeeklyTimeline([solo], '5y');

  const rows = buildAlignedPaneData({
    peers: [solo],
    timeline,
    metric: 'stock_price',
    fairComparison: false,
    reportingLagDays: 45,
  });

  // Actual INR values (not 0%-indexed)
  assert.equal(rows[0]['TRENT'], 1000);
  assert.equal(rows[0].rawValues, undefined);

  const lastRow = rows[rows.length - 1];
  assert.equal(lastRow['TRENT'], solo.latestPrice);
  assert.equal(lastRow['coneLow'], undefined);
  assert.equal(lastRow['coneMid'], undefined);
  assert.equal(lastRow['coneHigh'], undefined);
});

test('buildMasterWeeklyTimeline synthesizes Screener-only weekly timeline when Yahoo weeklyPrices are unavailable', () => {
  const base = createMockPeer('OFFLINE', 1000, 10);
  const screenerOnlyPeer = {
    ...base,
    weeklyPrices: [],
    dataSource: 'screener_html' as const,
    priceHistoryStatus: 'unavailable' as const,
  };

  const timeline = buildMasterWeeklyTimeline([screenerOnlyPeer], '5y');
  assert.ok(timeline.length > 20, 'Expected synthesized weekly timeline from Screener period dates');

  const salesRows = buildAlignedPaneData({
    peers: [screenerOnlyPeer],
    timeline,
    metric: 'q_sales',
    fairComparison: false,
    reportingLagDays: 45,
  });
  const populated = salesRows.filter((r) => typeof r['OFFLINE'] === 'number');
  assert.ok(populated.length > 10, 'Expected quarterly sales line to populate in Screener-only mode');

  const available = getAvailableMetricOptions([screenerOnlyPeer]);
  assert.equal(
    available.some((m) => m.key === 'stock_price'),
    false,
    'Stock price pane should omit when no peer has price history',
  );
  assert.equal(
    available.some((m) => m.key === 'q_sales'),
    true,
    'Quarterly sales should remain available in Screener-only mode',
  );
});

test('computePeerRadarMetrics normalizes 4 metrics to peer-relative 0-100 scale and handles edge cases', () => {
  const highGrowth = createMockPeer('FAST', 1000, 5);
  // Customize P&L & quarters for distinct Revenue Growth, OPM, Net Profit Margin, EPS Growth
  highGrowth.screener.quarters.rows = [
    { label: 'Sales', values: [100, 100, 100, 100, 150, 150, 150, 150, 150], rawValues: [], isStrong: false, isPercent: false },
    { label: 'OPM %', values: [20, 20, 20, 20, 25, 25, 25, 25, 25], rawValues: [], isStrong: false, isPercent: true },
    { label: 'Net Profit', values: [15, 15, 15, 15, 30, 30, 30, 30, 30], rawValues: [], isStrong: true, isPercent: false },
    { label: 'EPS in Rs', values: [2, 2, 2, 2, 4, 4, 4, 4, 4], rawValues: [], isStrong: false, isPercent: false },
  ];
  highGrowth.screener.profitLoss.rows = [
    { label: 'Sales', values: [300, 400, 600, 600], rawValues: [], isStrong: false, isPercent: false },
    { label: 'OPM %', values: [20, 20, 25, 25], rawValues: [], isStrong: false, isPercent: true },
    { label: 'Net Profit', values: [40, 60, 120, 120], rawValues: [], isStrong: true, isPercent: false },
    { label: 'EPS in Rs', values: [5, 8, 16, 16], rawValues: [], isStrong: false, isPercent: false },
  ];

  const midPeer = createMockPeer('MID', 500, 4);
  midPeer.screener.quarters.rows = [
    { label: 'Sales', values: [100, 100, 100, 100, 125, 125, 125, 125, 125], rawValues: [], isStrong: false, isPercent: false },
    { label: 'OPM %', values: [15, 15, 15, 15, 15, 15, 15, 15, 15], rawValues: [], isStrong: false, isPercent: true },
    { label: 'Net Profit', values: [10, 10, 10, 10, 15, 15, 15, 15, 15], rawValues: [], isStrong: true, isPercent: false },
    { label: 'EPS in Rs', values: [2, 2, 2, 2, 3, 3, 3, 3, 3], rawValues: [], isStrong: false, isPercent: false },
  ];
  midPeer.screener.profitLoss.rows = [
    { label: 'Sales', values: [350, 400, 500, 500], rawValues: [], isStrong: false, isPercent: false },
    { label: 'OPM %', values: [15, 15, 15, 15], rawValues: [], isStrong: false, isPercent: true },
    { label: 'Net Profit', values: [35, 40, 60, 60], rawValues: [], isStrong: true, isPercent: false },
    { label: 'EPS in Rs', values: [6, 8, 12, 12], rawValues: [], isStrong: false, isPercent: false },
  ];

  const slowPeer = createMockPeer('SLOW', 300, 2);
  slowPeer.screener.quarters.rows = [
    { label: 'Sales', values: [100, 100, 100, 100, 100, 100, 100, 100, 100], rawValues: [], isStrong: false, isPercent: false },
    { label: 'OPM %', values: [5, 5, 5, 5, 5, 5, 5, 5, 5], rawValues: [], isStrong: false, isPercent: true },
    { label: 'Net Profit', values: [4, 4, 4, 4, 4, 4, 4, 4, 4], rawValues: [], isStrong: true, isPercent: false },
    { label: 'EPS in Rs', values: [2, 2, 2, 2, 2, 2, 2, 2, 2], rawValues: [], isStrong: false, isPercent: false },
  ];
  slowPeer.screener.profitLoss.rows = [
    { label: 'Sales', values: [400, 400, 400, 400], rawValues: [], isStrong: false, isPercent: false },
    { label: 'OPM %', values: [5, 5, 5, 5], rawValues: [], isStrong: false, isPercent: true },
    { label: 'Net Profit', values: [16, 16, 16, 16], rawValues: [], isStrong: true, isPercent: false },
    { label: 'EPS in Rs', values: [8, 8, 8, 8], rawValues: [], isStrong: false, isPercent: false },
  ];

  const radar = computePeerRadarMetrics([highGrowth, midPeer, slowPeer]);
  assert.equal(radar.axes.length, 4);
  assert.equal(radar.isSinglePeer, false);
  assert.equal(radar.hasAnyMetricData, true);

  const opmAxis = radar.axes.find((a) => a.axisKey === 'opm')!;
  assert.equal(opmAxis.rawByTicker['FAST'], 25);
  assert.equal(opmAxis.rawByTicker['MID'], 15);
  assert.equal(opmAxis.rawByTicker['SLOW'], 5);
  assert.equal(opmAxis.scoresByTicker['FAST'], 100);
  assert.equal(opmAxis.scoresByTicker['MID'], 50);
  assert.equal(opmAxis.scoresByTicker['SLOW'], 0);

  const npmAxis = radar.axes.find((a) => a.axisKey === 'net_profit_margin')!;
  // FAST: 120/600 = 20%, MID: 60/500 = 12%, SLOW: 16/400 = 4% -> MID is exact 50
  assert.equal(npmAxis.rawByTicker['FAST'], 20);
  assert.equal(npmAxis.rawByTicker['MID'], 12);
  assert.equal(npmAxis.rawByTicker['SLOW'], 4);
  assert.equal(npmAxis.scoresByTicker['FAST'], 100);
  assert.equal(npmAxis.scoresByTicker['MID'], 50);
  assert.equal(npmAxis.scoresByTicker['SLOW'], 0);

  // Single-stock edge case assigns neutral 50 without NaN
  const singleRadar = computePeerRadarMetrics([highGrowth]);
  assert.equal(singleRadar.isSinglePeer, true);
  for (const axis of singleRadar.axes) {
    assert.equal(axis.scoresByTicker['FAST'], 50);
  }
});

test('shouldAdoptSavedChartPanes rejects legacy/canonical defaults and honors explicit customization', () => {
  const legacySixPanes = [
    { id: 'pane-0-stock_price', metric: 'stock_price' as const },
    { id: 'pane-1-q_sales', metric: 'q_sales' as const },
    { id: 'pane-2-q_opm', metric: 'q_opm' as const },
    { id: 'pane-3-q_eps', metric: 'q_eps' as const },
    { id: 'pane-4-val_q_pe', metric: 'val_q_pe' as const },
    { id: 'pane-5-val_q_mcap_sales', metric: 'val_q_mcap_sales' as const },
  ];

  // Legacy 6-pane saved settings without explicit customization flag must fall back to 24-metric defaults
  assert.equal(
    isLegacyOrCanonicalDefaultPaneMetrics(legacySixPanes.map((p) => p.metric)),
    true,
  );
  assert.equal(shouldAdoptSavedChartPanes({ panes: legacySixPanes }), false);

  // Canonical 24-pane default layout must remain uncustomized so baskets adapt cleanly (Retail vs Banks)
  const canonicalDefaults = buildDefaultChartPanes();
  assert.equal(canonicalDefaults.length, 24);
  assert.equal(
    isLegacyOrCanonicalDefaultPaneMetrics(DEFAULT_CHART_METRIC_KEYS),
    true,
  );
  assert.equal(shouldAdoptSavedChartPanes({ panes: canonicalDefaults }), false);

  // Explicit hasCustomizedPanes=false overrides even non-default pane arrays (e.g. saved while viewing Retail)
  assert.equal(
    shouldAdoptSavedChartPanes({
      panes: [
        { id: 'p1', metric: 'stock_price' },
        { id: 'p2', metric: 'q_sales' },
        { id: 'p3', metric: 'ratio_roce' },
      ],
      hasCustomizedPanes: false,
    }),
    false,
  );

  // Explicit user customization is always preserved
  assert.equal(
    shouldAdoptSavedChartPanes({
      panes: [
        { id: 'p1', metric: 'stock_price' },
        { id: 'p2', metric: 'q_sales' },
        { id: 'p3', metric: 'ratio_roce' },
      ],
      hasCustomizedPanes: true,
    }),
    true,
  );
  assert.equal(
    shouldAdoptSavedChartPanes({
      panes: [
        { id: 'p1', metric: 'stock_price' },
        { id: 'p2', metric: 'q_sales' },
        { id: 'p3', metric: 'ratio_roce' },
      ],
    }),
    true,
  );
  assert.equal(
    shouldAdoptSavedChartPanes({
      panes: legacySixPanes,
      hasCustomizedPanes: true,
    }),
    true,
  );
});








