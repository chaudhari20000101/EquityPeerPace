import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import {
  DEFAULT_CHART_METRIC_KEYS,
  buildAlignedPaneData,
  buildDefaultChartPanes,
  buildMasterWeeklyTimeline,
  getAvailableMetricOptions,
  getInitialZoomWindowForTimeframe,
  reconcileChartPanesForAvailable,
} from './valuation.ts';
import {
  applyMultiPeerGuidanceOverlayToPaneRows,
  getMaxForwardGuidanceDateMsForPeers,
} from './guidance.ts';
import {
  buildChartsPdfDocument,
  getPdfExportFilename,
  sanitizePdfText,
} from './pdfChartExport.ts';

function makeMockPeer(ticker: string, isBank = false): CompanyPeerData {
  const startMs = Date.UTC(2023, 0, 6);
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const weeklyPrices = Array.from({ length: 160 }, (_, i) => {
    const ts = startMs + i * weekMs;
    const d = new Date(ts);
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
    return { date, timestamp: ts, close: Math.round((500 + i * 2.5) * 10) / 10 };
  });

  const qCols = ['Mar 2024', 'Jun 2024', 'Sep 2024', 'Dec 2024', 'Mar 2025', 'Jun 2025'];
  const quarterRows = isBank
    ? [
        { label: 'Revenue', values: [4000, 4200, 4400, 4600, 4800, 5000], rawValues: ['4000', '4200', '4400', '4600', '4800', '5000'], isStrong: false, isPercent: false },
        { label: 'Financing Profit', values: [1100, 1150, 1200, 1250, 1300, 1360], rawValues: ['1100', '1150', '1200', '1250', '1300', '1360'], isStrong: false, isPercent: false },
        { label: 'Financing Margin %', values: [27, 27, 27, 27, 27, 27], rawValues: ['27%', '27%', '27%', '27%', '27%', '27%'], isStrong: false, isPercent: true },
        { label: 'Profit before tax', values: [1200, 1260, 1310, 1370, 1420, 1490], rawValues: ['1200', '1260', '1310', '1370', '1420', '1490'], isStrong: false, isPercent: false },
        { label: 'Net Profit', values: [900, 945, 980, 1025, 1065, 1120], rawValues: ['900', '945', '980', '1025', '1065', '1120'], isStrong: true, isPercent: false },
        { label: 'EPS in Rs', values: [12, 12.6, 13.1, 13.7, 14.2, 14.9], rawValues: ['12', '12.6', '13.1', '13.7', '14.2', '14.9'], isStrong: false, isPercent: false },
        { label: 'Gross NPA %', values: [1.4, 1.35, 1.32, 1.28, 1.25, 1.22], rawValues: ['1.4%', '1.35%', '1.32%', '1.28%', '1.25%', '1.22%'], isStrong: false, isPercent: true },
        { label: 'Net NPA %', values: [0.4, 0.38, 0.36, 0.34, 0.33, 0.31], rawValues: ['0.4%', '0.38%', '0.36%', '0.34%', '0.33%', '0.31%'], isStrong: false, isPercent: true },
      ]
    : [
        { label: 'Sales', values: [1000, 1100, 1200, 1300, 1400, 1500], rawValues: ['1000', '1100', '1200', '1300', '1400', '1500'], isStrong: false, isPercent: false },
        { label: 'Operating Profit', values: [160, 178, 195, 210, 230, 250], rawValues: ['160', '178', '195', '210', '230', '250'], isStrong: false, isPercent: false },
        { label: 'OPM %', values: [16, 16.2, 16.3, 16.2, 16.4, 16.7], rawValues: ['16%', '16.2%', '16.3%', '16.2%', '16.4%', '16.7%'], isStrong: false, isPercent: true },
        { label: 'Profit before tax', values: [120, 135, 150, 165, 180, 198], rawValues: ['120', '135', '150', '165', '180', '198'], isStrong: false, isPercent: false },
        { label: 'Net Profit', values: [90, 101, 112, 124, 135, 148], rawValues: ['90', '101', '112', '124', '135', '148'], isStrong: true, isPercent: false },
        { label: 'EPS in Rs', values: [9, 10.1, 11.2, 12.4, 13.5, 14.8], rawValues: ['9', '10.1', '11.2', '12.4', '13.5', '14.8'], isStrong: false, isPercent: false },
      ];

  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: `${ticker} Ltd`,
    latestPrice: weeklyPrices[weeklyPrices.length - 1].close,
    dayChangePct: 1.2,
    currency: 'INR',
    weeklyPrices,
    fetchedAt: '2026-11-27T00:00:00Z',
    screener: {
      ticker,
      companyName: `${ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 8900,
        currentPrice: weeklyPrices[weeklyPrices.length - 1].close,
        high52W: 950,
        low52W: 500,
        stockPE: 18,
        bookValue: 220,
        dividendYieldPct: 0.5,
        rocePct: 21,
        roePct: 18,
        faceValue: 1,
      },
      quarters: { columns: qCols, rows: quarterRows },
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025', 'TTM'],
        rows: [
          { label: isBank ? 'Revenue' : 'Sales', values: [4000, 5000, 5400], rawValues: ['4000', '5000', '5400'], isStrong: false, isPercent: false },
          { label: 'Net Profit', values: [360, 480, 520], rawValues: ['360', '480', '520'], isStrong: true, isPercent: false },
          { label: 'EPS in Rs', values: [36, 48, 52], rawValues: ['36', '48', '52'], isStrong: false, isPercent: false },
        ],
      },
      balanceSheet: {
        columns: ['Mar 2024', 'Sep 2024', 'Mar 2025'],
        rows: [
          { label: 'Equity Capital', values: [10, 10, 10], rawValues: ['10', '10', '10'], isStrong: false, isPercent: false },
          { label: 'Reserves', values: [1990, 2190, 2490], rawValues: ['1990', '2190', '2490'], isStrong: false, isPercent: false },
          { label: 'Borrowings', values: [500, 480, 450], rawValues: ['500', '480', '450'], isStrong: false, isPercent: false },
          { label: 'Other Liabilities', values: [300, 320, 340], rawValues: ['300', '320', '340'], isStrong: false, isPercent: false },
          ...(isBank ? [] : [{ label: 'CWIP', values: [80, 95, 110], rawValues: ['80', '95', '110'], isStrong: false, isPercent: false }]),
          { label: 'Other Assets', values: [1200, 1300, 1450], rawValues: ['1200', '1300', '1450'], isStrong: false, isPercent: false },
        ],
      },
      cashFlow: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: [
          { label: 'Cash from Operating Activity', values: [420, 540], rawValues: ['420', '540'], isStrong: false, isPercent: false },
          { label: 'Net Cash Flow', values: [45, 70], rawValues: ['45', '70'], isStrong: true, isPercent: false },
        ],
      },
      ratios: {
        columns: ['Mar 2024', 'Mar 2025'],
        rows: isBank
          ? [{ label: 'ROE %', values: [17, 18], rawValues: ['17%', '18%'], isStrong: false, isPercent: true }]
          : [{ label: 'Inventory Days', values: [68, 62], rawValues: ['68', '62'], isStrong: false, isPercent: false }],
      },
      shareholdingQuarterly: {
        columns: ['Sep 2024', 'Dec 2024', 'Mar 2025', 'Jun 2025'],
        rows: [
          { label: 'Promoters', values: [55, 55, 54.8, 54.8], rawValues: ['55%', '55%', '54.8%', '54.8%'], isStrong: false, isPercent: true },
          { label: 'FIIs', values: [18, 18.5, 19, 19.2], rawValues: ['18%', '18.5%', '19%', '19.2%'], isStrong: false, isPercent: true },
          { label: 'DIIs', values: [14, 14.2, 14.5, 14.8], rawValues: ['14%', '14.2%', '14.5%', '14.8%'], isStrong: false, isPercent: true },
          { label: 'Public', values: [13, 12.3, 11.7, 11.2], rawValues: ['13%', '12.3%', '11.7%', '11.2%'], isStrong: false, isPercent: true },
          { label: 'No. of Shareholders', values: [120000, 125000, 130000, 132000], rawValues: ['120,000', '125,000', '130,000', '132,000'], isStrong: false, isPercent: false },
        ],
      },
    },
  };
}

test('DEFAULT_CHART_METRIC_KEYS and buildDefaultChartPanes load exact requested defaults and adapt cleanly across retail and bank baskets', () => {
  assert.equal(DEFAULT_CHART_METRIC_KEYS.length, 24);
  assert.equal(DEFAULT_CHART_METRIC_KEYS[0], 'stock_price');
  assert.equal(DEFAULT_CHART_METRIC_KEYS[DEFAULT_CHART_METRIC_KEYS.length - 1], 'val_q_mcap_sales');

  const retail = makeMockPeer('TRENT', false);
  const bank = makeMockPeer('HDFCBANK', true);

  // Retail basket: 22 applicable default panes (omits bank-only Gross/Net NPA without creating duplicate Stock Price panes)
  const retailAvail = getAvailableMetricOptions([retail]);
  const retailDefaults = buildDefaultChartPanes(retailAvail);
  assert.equal(retailDefaults.length, 22);
  assert.equal(retailDefaults.filter((p) => p.metric === 'stock_price').length, 1);
  assert.equal(retailDefaults.some((p) => p.metric === 'q_gross_npa'), false);
  assert.equal(retailDefaults.some((p) => p.metric === 'ratio_inventory_days'), true);

  // Bank basket: includes Gross/Net NPA and omits non-bank-only CWIP, Inventory Days, EV/EBITDA
  const bankAvail = getAvailableMetricOptions([bank]);
  const bankDefaults = buildDefaultChartPanes(bankAvail);
  assert.equal(bankDefaults.some((p) => p.metric === 'q_gross_npa'), true);
  assert.equal(bankDefaults.some((p) => p.metric === 'q_net_npa'), true);
  assert.equal(bankDefaults.some((p) => p.metric === 'ratio_inventory_days'), false);
  assert.equal(bankDefaults.some((p) => p.metric === 'val_q_ev_ebitda'), false);

  // Mixed basket: all 24 default panes present
  const mixedAvail = getAvailableMetricOptions([retail, bank]);
  const mixedDefaults = buildDefaultChartPanes(mixedAvail);
  assert.equal(mixedDefaults.length, 24);

  // Custom pane reconciliation drops unavailable metrics cleanly without duplicates
  const reconciled = reconcileChartPanesForAvailable(
    [
      { id: '1', metric: 'stock_price' },
      { id: '2', metric: 'q_gross_npa' },
      { id: '3', metric: 'q_sales' },
    ],
    retailAvail,
  );
  assert.deepEqual(
    reconciled.map((p) => p.metric),
    ['stock_price', 'q_sales'],
  );
});

test('sanitizePdfText and getPdfExportFilename normalize symbols and build clean filenames', () => {
  assert.equal(
    sanitizePdfText('Quarterly Sales (₹ Cr) · Price ÷ EPS ≤ 350x → Next'),
    'Quarterly Sales (Rs. Cr) | Price / EPS <= 350x -> Next',
  );

  const fn = getPdfExportFilename(
    ['TRENT', 'V2RETAIL', 'STYLEBAAZA'],
    new Date(2026, 10, 27),
  );
  assert.equal(fn, 'EquityPeerPace_Charts_TRENT_V2RETAIL_STYLEBAAZA_2026-11-27.pdf');

  const fnMany = getPdfExportFilename(
    ['A', 'B', 'C', 'D', 'E', 'F'],
    new Date(2026, 10, 27),
  );
  assert.equal(fnMany, 'EquityPeerPace_Charts_A_B_C_D_plus2_2026-11-27.pdf');
});

test('buildChartsPdfDocument generates a valid multi-page vector PDF with applied filters and guidance overlays', () => {
  const retail = makeMockPeer('TRENT', false);
  const bank = makeMockPeer('HDFCBANK', true);
  const peers = [retail, bank];
  const avail = getAvailableMetricOptions(peers);
  const panes = buildDefaultChartPanes(avail).slice(0, 5); // 5 panes => 3 A4 landscape pages (2 per page)

  const guidanceByTicker: Record<string, ManagementGuidance> = {
    TRENT: {
      ticker: 'TRENT',
      companyName: 'TRENT Ltd',
      horizonLabel: 'FY26E',
      targets: { salesGrowthPct: 25, opmPct: 17, netProfitGrowthPct: null, epsTarget: null },
      entries: [
        {
          id: 'g-1',
          metric: 'sales',
          frequency: 'quarterly',
          periodLabel: 'Sep 2025',
          periodEndDate: '2025-09-30',
          valueType: 'absolute_cr',
          currentRange: { low: 1550, mid: 1620, high: 1700 },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
        {
          id: 'g-2',
          metric: 'sales',
          frequency: 'quarterly',
          periodLabel: 'Mar 2026',
          periodEndDate: '2026-03-31',
          valueType: 'absolute_cr',
          currentRange: { low: 1750, mid: 1850, high: 1950 },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
      ],
      drivers: [],
      statements: [],
      sources: [],
      sourceSummary: 'Test guidance',
      extractedAt: '2026-11-27T00:00:00Z',
    },
  };

  const forwardEndMs = getMaxForwardGuidanceDateMsForPeers(peers, guidanceByTicker, 45);
  const timeline = buildMasterWeeklyTimeline(peers, '5y', forwardEndMs);
  const zoomWindow = getInitialZoomWindowForTimeframe(timeline, '3y');

  const paneDatasets = panes.map((pane) => {
    const base = buildAlignedPaneData({
      peers,
      timeline,
      zoomWindow,
      metric: pane.metric,
      fairComparison: false,
      reportingLagDays: 45,
    });
    const overlaid = applyMultiPeerGuidanceOverlayToPaneRows({
      rows: base,
      peers,
      guidanceByTicker,
      metric: pane.metric,
      fairComparison: false,
      reportingLagDays: 45,
    });
    return {
      pane,
      data: overlaid.rows,
      hasGuidanceSeries: overlaid.hasGuidanceSeries,
      guidedTickers: overlaid.guidedTickers,
    };
  });

  const lastHistoricalDate =
    [...timeline].reverse().find((s) => !s.isFuture)?.date ?? null;

  const doc = buildChartsPdfDocument({
    peers,
    visiblePeersWithIdx: peers.map((peer, peerIdx) => ({ peer, peerIdx })),
    paneDatasets,
    availableMetricOptions: avail,
    timeline,
    zoomWindow,
    timeframe: '3y',
    fairComparison: false,
    multiYAxis: true,
    reportingLagDays: 45,
    showGuidanceOverlay: true,
    focalTicker: 'TRENT',
    soloTicker: null,
    hiddenTickers: new Set(),
    lastHistoricalDate,
    hasForwardGuidance: Boolean(forwardEndMs),
    exportedAt: new Date(2026, 10, 27),
  });

  assert.equal(doc.getNumberOfPages(), 3, 'Expected 3 pages for 5 panes (2 panes per page)');
  const pdfOutput = doc.output('arraybuffer');
  assert.ok(pdfOutput.byteLength > 4000, `Expected non-trivial PDF output, got ${pdfOutput.byteLength} bytes`);
  const headerStr = new TextDecoder('ascii').decode(new Uint8Array(pdfOutput).slice(0, 8));
  assert.ok(headerStr.startsWith('%PDF-'), `Expected valid PDF header, got ${headerStr}`);
});
