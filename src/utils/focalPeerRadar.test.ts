import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import {
  computeFocalVsPeerRadar,
  computeFundamentalYoYGrowth,
  FUNDAMENTAL_RADAR_AXES,
} from './focalPeerRadar.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makePeer(opts: {
  ticker: string;
  opmPct: number;
  salesPrev: number;
  salesCurr: number;
  epsPrev: number;
  epsCurr: number;
  rocePct: number | null;
  roePct: number | null;
  useTtmOnlyPair?: boolean;
}): CompanyPeerData {
  const columns = opts.useTtmOnlyPair ? ['Mar 2025', 'TTM'] : ['Mar 2024', 'Mar 2025', 'TTM'];
  const salesVals = opts.useTtmOnlyPair
    ? [opts.salesPrev, opts.salesCurr]
    : [opts.salesPrev, opts.salesCurr, opts.salesCurr];
  const epsVals = opts.useTtmOnlyPair
    ? [opts.epsPrev, opts.epsCurr]
    : [opts.epsPrev, opts.epsCurr, opts.epsCurr];
  const opCurr = Math.round((opts.salesCurr * opts.opmPct) / 100);
  const opVals = opts.useTtmOnlyPair ? [opCurr, opCurr] : [opCurr, opCurr, opCurr];
  const opmVals = opts.useTtmOnlyPair
    ? [opts.opmPct, opts.opmPct]
    : [opts.opmPct, opts.opmPct, opts.opmPct];
  const npVals = opts.useTtmOnlyPair ? [100, 120] : [100, 120, 120];

  const profitLoss: FinancialTable = {
    columns,
    rows: [
      {
        label: 'Sales',
        values: salesVals,
        rawValues: salesVals.map(String),
        isStrong: false,
        isPercent: false,
      },
      {
        label: 'Operating Profit',
        values: opVals,
        rawValues: opVals.map(String),
        isStrong: false,
        isPercent: false,
      },
      {
        label: 'OPM %',
        values: opmVals,
        rawValues: opmVals.map((v) => `${v}%`),
        isStrong: false,
        isPercent: true,
      },
      {
        label: 'Net Profit',
        values: npVals,
        rawValues: npVals.map(String),
        isStrong: true,
        isPercent: false,
      },
      {
        label: 'EPS in Rs',
        values: epsVals,
        rawValues: epsVals.map(String),
        isStrong: false,
        isPercent: false,
      },
    ],
  };

  return {
    ticker: opts.ticker,
    yahooSymbol: `${opts.ticker}.NS`,
    companyName: `${opts.ticker} Ltd`,
    latestPrice: 1000,
    dayChangePct: 0.5,
    currency: 'INR',
    fetchedAt: '2026-11-29T00:00:00.000Z',
    weeklyPrices: [],
    screener: {
      ticker: opts.ticker,
      companyName: `${opts.ticker} Ltd`,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${opts.ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 10000,
        currentPrice: 1000,
        high52W: 1200,
        low52W: 800,
        stockPE: 40,
        bookValue: 200,
        dividendYieldPct: 0.5,
        rocePct: opts.rocePct,
        roePct: opts.roePct,
        faceValue: 10,
      },
      quarters: emptyTable(),
      profitLoss,
      balanceSheet: emptyTable(),
      cashFlow: emptyTable(),
      ratios: emptyTable(),
      shareholdingQuarterly: emptyTable(),
    },
  };
}

test('computeFocalVsPeerRadar compares focal stock against peer group average across OPM, Sales Growth, EPS Growth, RoCE, and ROE', () => {
  const trent = makePeer({
    ticker: 'TRENT',
    opmPct: 16,
    salesPrev: 10000,
    salesCurr: 14000, // +40%
    epsPrev: 20,
    epsCurr: 30, // +50%
    rocePct: 31,
    roePct: 28,
  });
  const dmart = makePeer({
    ticker: 'DMART',
    opmPct: 8,
    salesPrev: 40000,
    salesCurr: 48000, // +20%
    epsPrev: 40,
    epsCurr: 44, // +10%
    rocePct: 20,
    roePct: 16,
  });
  const vmart = makePeer({
    ticker: 'VMART',
    opmPct: 10,
    salesPrev: 2000,
    salesCurr: 2200, // +10%
    epsPrev: 10,
    epsCurr: 11, // +10%
    rocePct: 8,
    roePct: 6,
  });

  const radar = computeFocalVsPeerRadar([trent, dmart, vmart], 'TRENT');

  assert.equal(radar.focalTicker, 'TRENT');
  assert.equal(radar.peerGroupCount, 2);
  assert.equal(radar.isSinglePeer, false);
  assert.equal(radar.axes.length, FUNDAMENTAL_RADAR_AXES.length);
  assert.equal(radar.beatsPeerAvgCount, 5);
  assert.equal(radar.comparableMetricCount, 5);

  const byKey = Object.fromEntries(radar.axes.map((a) => [a.axisKey, a]));

  // OPM: TRENT = 16, peer avg (DMART 8, VMART 10) = 9 -> delta +7
  assert.equal(byKey.opm.focalRaw, 16);
  assert.equal(byKey.opm.peerAvgRaw, 9);
  assert.equal(byKey.opm.deltaRaw, 7);
  assert.equal(byKey.opm.focalScore, 100);
  assert.equal(byKey.opm.peerAvgScore, 12.5); // (9-8)/(16-8)*100

  // Sales Growth: TRENT = 40%, peer avg (20%, 10%) = 15%
  assert.equal(byKey.sales_growth.focalRaw, 40);
  assert.equal(byKey.sales_growth.peerAvgRaw, 15);
  assert.equal(byKey.sales_growth.deltaRaw, 25);

  // EPS Growth: TRENT = 50%, peer avg (10%, 10%) = 10%
  assert.equal(byKey.eps_growth.focalRaw, 50);
  assert.equal(byKey.eps_growth.peerAvgRaw, 10);
  assert.equal(byKey.eps_growth.focalScore, 100);
  assert.equal(byKey.eps_growth.peerAvgScore, 0);

  // RoCE: TRENT = 31%, peer avg (20%, 8%) = 14%
  assert.equal(byKey.roce.focalRaw, 31);
  assert.equal(byKey.roce.peerAvgRaw, 14);
  assert.equal(byKey.roce.deltaRaw, 17);

  // ROE: TRENT = 28%, peer avg (16%, 6%) = 11%
  assert.equal(byKey.roe.focalRaw, 28);
  assert.equal(byKey.roe.peerAvgRaw, 11);
  assert.equal(byKey.roe.deltaRaw, 17);

  // Switching focal to VMART recomputes peer avg from TRENT + DMART
  const vmartRadar = computeFocalVsPeerRadar([trent, dmart, vmart], 'VMART');
  assert.equal(vmartRadar.focalTicker, 'VMART');
  const vmartOpm = vmartRadar.axes.find((a) => a.axisKey === 'opm')!;
  assert.equal(vmartOpm.focalRaw, 10);
  assert.equal(vmartOpm.peerAvgRaw, 12); // avg(16, 8)
  assert.equal(vmartOpm.deltaRaw, -2);
  assert.equal(vmartRadar.beatsPeerAvgCount, 0);
});

test('computeFocalVsPeerRadar defaults focalTicker to first peer, supports TTM-vs-FY fallback, and handles single peer cleanly', () => {
  const compactPeer = makePeer({
    ticker: 'V2RETAIL',
    opmPct: 13.4,
    salesPrev: 1500,
    salesCurr: 1890, // +26%
    epsPrev: 25,
    epsCurr: 35, // +40%
    rocePct: 15,
    roePct: 19,
    useTtmOnlyPair: true,
  });

  assert.equal(computeFundamentalYoYGrowth(compactPeer, ['sales', 'revenue']), 26);
  assert.equal(computeFundamentalYoYGrowth(compactPeer, ['eps in rs', 'eps']), 40);

  const single = computeFocalVsPeerRadar([compactPeer], null);
  assert.equal(single.focalTicker, 'V2RETAIL');
  assert.equal(single.isSinglePeer, true);
  assert.equal(single.peerGroupCount, 0);
  assert.equal(single.comparableMetricCount, 0);
  for (const axis of single.axes) {
    assert.equal(axis.focalScore, 50);
    assert.equal(axis.peerAvgRaw, null);
    assert.equal(axis.peerAvgHasData, false);
  }
});
