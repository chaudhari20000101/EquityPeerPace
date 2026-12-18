import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CompanyPeerData,
  FinancialTable,
  GuidanceCredibilitySummary,
} from '../types/financial.ts';
import {
  PEER_MATRIX_CSV_HEADERS,
  buildPeerMatrixCsvRows,
  escapeCsvCell,
  generatePeerMatrixCsv,
  getPeerMatrixCsvFilename,
} from './peerMatrixCsvExport.ts';

function emptyTable(): FinancialTable {
  return { columns: [], rows: [] };
}

function makePeer(overrides: {
  ticker: string;
  companyName: string;
  marketCapCr: number | null;
  price: number | null;
  pe: number | null;
  roce: number | null;
  roe: number | null;
  salesPair: [number, number];
  opPair: [number, number];
  opmPair: [number, number];
  npPair: [number, number];
  epsPair: [number, number];
}): CompanyPeerData {
  const profitLoss: FinancialTable = {
    columns: ['Mar 2025', 'TTM'],
    rows: [
      {
        label: 'Sales',
        values: overrides.salesPair,
        rawValues: overrides.salesPair.map(String),
        isStrong: false,
        isPercent: false,
      },
      {
        label: 'Operating Profit',
        values: overrides.opPair,
        rawValues: overrides.opPair.map(String),
        isStrong: false,
        isPercent: false,
      },
      {
        label: 'OPM %',
        values: overrides.opmPair,
        rawValues: overrides.opmPair.map((v) => `${v}%`),
        isStrong: false,
        isPercent: true,
      },
      {
        label: 'Net Profit',
        values: overrides.npPair,
        rawValues: overrides.npPair.map(String),
        isStrong: true,
        isPercent: false,
      },
      {
        label: 'EPS in Rs',
        values: overrides.epsPair,
        rawValues: overrides.epsPair.map(String),
        isStrong: false,
        isPercent: false,
      },
    ],
  };

  return {
    ticker: overrides.ticker,
    yahooSymbol: `${overrides.ticker}.NS`,
    companyName: overrides.companyName,
    latestPrice: overrides.price,
    dayChangePct: 1.2,
    currency: 'INR',
    weeklyPrices: [],
    fetchedAt: '2026-11-29T05:30:00.000Z',
    screener: {
      ticker: overrides.ticker,
      companyName: overrides.companyName,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${overrides.ticker}/consolidated/`,
      topRatios: {
        marketCapCr: overrides.marketCapCr,
        currentPrice: overrides.price,
        high52W: overrides.price ? overrides.price * 1.2 : null,
        low52W: overrides.price ? overrides.price * 0.8 : null,
        stockPE: overrides.pe,
        bookValue: 210.5,
        dividendYieldPct: 0.45,
        rocePct: overrides.roce,
        roePct: overrides.roe,
        faceValue: 1,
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

test('escapeCsvCell handles RFC 4180 quoting, signed numbers, nulls, and formula injection', () => {
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(undefined), '');
  assert.equal(escapeCsvCell(Number.NaN), '');
  assert.equal(escapeCsvCell(-12.5), '-12.5');
  assert.equal(escapeCsvCell(14500), '14500');
  assert.equal(escapeCsvCell('Trent Ltd, India'), '"Trent Ltd, India"');
  assert.equal(escapeCsvCell('Line "A"\nLine B'), '"Line ""A""\nLine B"');
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+SUM(A1:A5)'), `'+SUM(A1:A5)`);
  assert.equal(escapeCsvCell('@HYPERLINK'), `'@HYPERLINK`);
});

test('generatePeerMatrixCsv exports complete financial metrics and credibility grid for all active peers', () => {
  const trent = makePeer({
    ticker: 'TRENT',
    companyName: 'Trent Ltd, Tata Group',
    marketCapCr: 185000,
    price: 5200.5,
    pe: 112.4,
    roce: 31.2,
    roe: 28.4,
    salesPair: [12000, 16800],
    opPair: [1800, 2688],
    opmPair: [15.0, 16.0],
    npPair: [1000, 1512],
    epsPair: [28.0, 42.0],
  });

  const vmart = makePeer({
    ticker: 'VMART',
    companyName: 'V-Mart Retail Ltd',
    marketCapCr: 7400,
    price: 3750,
    pe: null,
    roce: 8.5,
    roe: null,
    salesPair: [2800, 3220],
    opPair: [224, 290],
    opmPair: [8.0, 9.0],
    npPair: [50, 96.6],
    epsPair: [25.0, 48.3],
  });

  const credibilityByTicker: Record<string, GuidanceCredibilitySummary> = {
    TRENT: {
      evaluatedCount: 4,
      beatCount: 2,
      inRangeCount: 1,
      missedCount: 1,
      hitRatePct: 75,
      managementStyle: 'Conservative',
      netRevisionTrend: 'raised',
      latestSalesGrowthRange: { low: 25, mid: 27.5, high: 30 },
      latestSalesDirection: 'raised',
    },
    VMART: {
      evaluatedCount: 0,
      beatCount: 0,
      inRangeCount: 0,
      missedCount: 0,
      hitRatePct: null,
      managementStyle: 'Unrated',
      netRevisionTrend: 'none',
      latestSalesGrowthRange: null,
      latestSalesDirection: null,
    },
  };

  const csvWithBom = generatePeerMatrixCsv([trent, vmart], credibilityByTicker);
  assert.ok(csvWithBom.startsWith('\uFEFF'), 'Should prepend UTF-8 BOM for Excel compatibility');

  const lines = csvWithBom.slice(1).split('\r\n');
  assert.equal(lines.length, 3, 'Should contain header + 2 peer rows');
  assert.equal(lines[0], PEER_MATRIX_CSV_HEADERS.join(','));

  // Row 1: TRENT (note quoted company name with comma; unguided -> trailing EV/EBITDA = 185000/2688 = 68.82)
  assert.ok(lines[1].startsWith('TRENT,"Trent Ltd, Tata Group",consolidated,185000,5200.5,'));
  assert.ok(lines[1].includes(',68.82,,,,'));
  assert.ok(lines[1].includes(',16800,2688,16,1512,42,31.2,28.4,'));
  // Guided sales range + credibility columns at end
  assert.ok(lines[1].endsWith(',25,27.5,30,raised,3/4,75,Conservative,2026-11-29'));

  // Row 2: VMART (null P/E, EV/EBITDA = 7400/290 = 25.52, null ROE)
  assert.ok(lines[2].startsWith('VMART,V-Mart Retail Ltd,consolidated,7400,3750,4500,3000,,25.52,,,,210.5,0.45,3220,290,9,96.6,48.3,8.5,,'));
  assert.ok(lines[2].endsWith(',,,,,,,2026-11-29'));

  const trentGuidedRows = buildPeerMatrixCsvRows([trent, vmart], credibilityByTicker, {
    TRENT: {
      ticker: 'TRENT',
      companyName: 'Trent Ltd',
      horizonLabel: 'FY27E',
      targets: { salesGrowthPct: 25, opmPct: 16, netProfitGrowthPct: null, epsTarget: null },
      entries: [
        {
          id: 'e-sales',
          metric: 'sales',
          frequency: 'yearly',
          periodLabel: 'FY27E',
          periodEndDate: '2027-03-31',
          valueType: 'growth_pct',
          currentRange: { low: 25, mid: 25, high: 25 },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
        {
          id: 'e-opm',
          metric: 'opm',
          frequency: 'yearly',
          periodLabel: 'FY27E',
          periodEndDate: '2027-03-31',
          valueType: 'margin_pct',
          currentRange: { low: 16, mid: 16, high: 16 },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
      ],
      drivers: [],
      statements: [],
      sources: [],
      sourceSummary: 'Test',
      extractedAt: '2026-11-29T00:00:00.000Z',
    },
  });
  assert.equal(trentGuidedRows[0][9], 'FY27E');
  assert.ok(Number(trentGuidedRows[0][10]) > 0 && Number(trentGuidedRows[0][10]) < 120);
  assert.ok(Number(trentGuidedRows[0][11]) > 0 && Number(trentGuidedRows[0][11]) < 70);

  const csvWithGuidance = generatePeerMatrixCsv([trent, vmart], credibilityByTicker, {
    includeBom: false,
    guidanceByTicker: {
      TRENT: {
        ticker: 'TRENT',
        companyName: 'Trent Ltd',
        horizonLabel: 'FY27E',
        targets: { salesGrowthPct: 25, opmPct: 16, netProfitGrowthPct: null, epsTarget: null },
        entries: [
          {
            id: 'e-sales',
            metric: 'sales',
            frequency: 'yearly',
            periodLabel: 'FY27E',
            periodEndDate: '2027-03-31',
            valueType: 'growth_pct',
            currentRange: { low: 25, mid: 25, high: 25 },
            isHistorical: false,
            derivedFromDriverIds: [],
            revisions: [],
          },
          {
            id: 'e-opm',
            metric: 'opm',
            frequency: 'yearly',
            periodLabel: 'FY27E',
            periodEndDate: '2027-03-31',
            valueType: 'margin_pct',
            currentRange: { low: 16, mid: 16, high: 16 },
            isHistorical: false,
            derivedFromDriverIds: [],
            revisions: [],
          },
        ],
        drivers: [],
        statements: [],
        sources: [],
        sourceSummary: 'Test',
        extractedAt: '2026-11-29T00:00:00.000Z',
      },
    },
  });
  assert.ok(csvWithGuidance.includes(`,68.82,FY27E,${trentGuidedRows[0][10]},${trentGuidedRows[0][11]},`));
});

test('getPeerMatrixCsvFilename builds deterministic clean filenames across basket sizes', () => {
  assert.equal(
    getPeerMatrixCsvFilename(['TRENT', 'V2RETAIL', 'VMART'], '2026-11-29T10:00:00Z'),
    'equitypeerpace-peer-matrix-TRENT-V2RETAIL-VMART-2026-11-29.csv',
  );
  assert.equal(
    getPeerMatrixCsvFilename(['TCS', 'INFY', 'HCLTECH', 'WIPRO', 'TECHM', 'LTIM'], '2026-11-29T10:00:00Z'),
    'equitypeerpace-peer-matrix-TCS-INFY-HCLTECH-WIPRO-plus2-2026-11-29.csv',
  );
  assert.equal(
    getPeerMatrixCsvFilename([], '2026-11-29T10:00:00Z'),
    'equitypeerpace-peer-matrix-2026-11-29.csv',
  );
});
