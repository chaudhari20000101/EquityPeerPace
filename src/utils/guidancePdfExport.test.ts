import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  buildGuidancePdfDocument,
  getGuidancePdfFilename,
} from './guidancePdfExport.ts';

function makeMockPeer(ticker = 'TRENT'): CompanyPeerData {
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: 'Trent Ltd',
    latestPrice: 6420,
    dayChangePct: 1.15,
    currency: 'INR',
    weeklyPrices: [
      { date: '2025-03-28', timestamp: Date.UTC(2025, 2, 28), close: 5200 },
      { date: '2026-03-27', timestamp: Date.UTC(2026, 2, 27), close: 6420 },
    ],
    fetchedAt: '2026-11-29T00:00:00Z',
    screener: {
      ticker,
      companyName: 'Trent Ltd',
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 228000,
        currentPrice: 6420,
        high52W: 7200,
        low52W: 4800,
        stockPE: 92,
        bookValue: 185,
        dividendYieldPct: 0.1,
        rocePct: 31,
        roePct: 26,
        faceValue: 1,
      },
      quarters: {
        columns: ['Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025'],
        rows: [
          {
            label: 'Sales',
            values: [4466, 4217, 4883, 5120],
            rawValues: ['4466', '4217', '4883', '5120'],
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: [16.2, 15.8, 16.5, 17.1],
            rawValues: ['16.2%', '15.8%', '16.5%', '17.1%'],
            isStrong: false,
            isPercent: true,
          },
          {
            label: 'Net Profit',
            values: [496, 355, 425, 468],
            rawValues: ['496', '355', '425', '468'],
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'EPS in Rs',
            values: [13.9, 10.0, 11.9, 13.1],
            rawValues: ['13.9', '10.0', '11.9', '13.1'],
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      profitLoss: {
        columns: ['Mar 2024', 'Mar 2025', 'TTM'],
        rows: [
          {
            label: 'Sales',
            values: [12375, 17134, 18686],
            rawValues: ['12375', '17134', '18686'],
            isStrong: false,
            isPercent: false,
          },
          {
            label: 'OPM %',
            values: [15.5, 16.0, 16.4],
            rawValues: ['15.5%', '16.0%', '16.4%'],
            isStrong: false,
            isPercent: true,
          },
          {
            label: 'Net Profit',
            values: [1477, 1585, 1744],
            rawValues: ['1477', '1585', '1744'],
            isStrong: true,
            isPercent: false,
          },
          {
            label: 'EPS in Rs',
            values: [41.5, 44.6, 48.9],
            rawValues: ['41.5', '44.6', '48.9'],
            isStrong: false,
            isPercent: false,
          },
        ],
      },
      balanceSheet: { columns: ['Mar 2024', 'Mar 2025'], rows: [] },
      cashFlow: { columns: ['Mar 2024', 'Mar 2025'], rows: [] },
      ratios: { columns: ['Mar 2024', 'Mar 2025'], rows: [] },
      shareholdingQuarterly: { columns: ['Sep 2025'], rows: [] },
    },
  };
}

function makeRichGuidance(): ManagementGuidance {
  return {
    ticker: 'TRENT',
    companyName: 'Trent Ltd',
    horizonLabel: 'FY26E-FY27E',
    targets: {
      salesGrowthPct: 26,
      opmPct: 16.8,
      netProfitGrowthPct: 24,
      epsTarget: 62,
    },
    entries: [
      {
        id: 'e-sep25-sales',
        metric: 'sales',
        frequency: 'quarterly',
        periodLabel: 'Sep 2025',
        periodEndDate: '2025-09-30',
        valueType: 'absolute_cr',
        currentRange: { low: 4900, mid: 5020, high: 5150, rawPhrase: '4,900-5,150 Cr' },
        guidanceBasis: 'direct',
        isHistorical: true,
        derivedFromDriverIds: ['d-zudio'],
        origin: 'ai_web',
        revisions: [
          {
            id: 'r-1',
            asOfQuarter: 'Q1 FY26',
            reportedDate: '2025-08-05',
            low: 4750,
            mid: 4880,
            high: 5000,
            speakerName: 'P. Venkatesalu',
            speakerDesignation: 'MD & CEO',
            sourceType: 'concall',
            sourceTitle: 'Q1 FY26 Earnings Call',
            quote: 'We expect Zudio additions and festive ramp to lift Q2 revenue toward ₹4,750–₹5,000 Cr.',
            direction: 'initial',
          },
          {
            id: 'r-2',
            asOfQuarter: 'Q2 FY26',
            reportedDate: '2025-10-18',
            low: 4900,
            mid: 5020,
            high: 5150,
            speakerName: 'P. Venkatesalu',
            speakerDesignation: 'MD & CEO',
            sourceType: 'business_update',
            sourceTitle: 'Q2 Business Update',
            quote: 'Store productivity exceeded plan; narrowing Q2 revenue outlook higher.',
            direction: 'raised',
          },
        ],
      },
      {
        id: 'e-fy27-sales',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'growth_pct',
        currentRange: { low: 24, mid: 26, high: 28, rawPhrase: '24-28% YoY revenue growth' },
        guidanceBasis: 'estimated',
        derivationBasis: 'Derived from 210+ net Zudio store additions and 8% LFL SSSG.',
        isHistorical: false,
        derivedFromDriverIds: ['d-zudio'],
        origin: 'manual',
        revisions: [
          {
            id: 'r-3',
            asOfQuarter: 'Q4 FY25',
            reportedDate: '2025-05-12',
            low: 20,
            mid: 22,
            high: 24,
            speakerName: 'P. Venkatesalu',
            speakerDesignation: 'MD & CEO',
            sourceType: 'annual_report',
            sourceTitle: 'FY25 Annual Presentation',
            quote: 'Targeting 20%+ multi-year expansion runway.',
            direction: 'initial',
          },
          {
            id: 'r-4',
            asOfQuarter: 'Q2 FY26',
            reportedDate: '2025-11-04',
            low: 24,
            mid: 26,
            high: 28,
            speakerName: 'Neelam Chhabra',
            speakerDesignation: 'CFO',
            sourceType: 'ppt',
            sourceTitle: 'Q2 FY26 Investor Deck',
            quote: 'Raising FY27E revenue growth band to 24-28% after Star & Zudio throughput beat.',
            direction: 'raised',
          },
        ],
      },
      {
        id: 'e-fy27-opm',
        metric: 'opm',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'margin_pct',
        currentRange: { low: 16.2, mid: 16.8, high: 17.4 },
        guidanceBasis: 'direct',
        isHistorical: false,
        derivedFromDriverIds: [],
        origin: 'document',
        revisions: [
          {
            id: 'r-5',
            asOfQuarter: 'Q2 FY26',
            reportedDate: '2025-11-04',
            low: 16.2,
            mid: 16.8,
            high: 17.4,
            speaker: 'Neelam Chhabra, CFO',
            sourceType: 'concall',
            sourceTitle: 'Q2 Concall Transcript',
            quote: 'Operating leverage should sustain consolidated EBITDA margin near 16.2-17.4%.',
            direction: 'initial',
          },
        ],
      },
    ],
    drivers: [
      {
        id: 'd-zudio',
        sectorType: 'retail',
        driverName: 'Zudio Store Additions',
        guidedRangeText: '200-230 net stores in FY27',
        targetMetrics: ['sales', 'opm'],
        derivationNote: '215 stores × ₹18 Cr mature store run-rate adds ~₹3,870 Cr incremental top-line.',
        speaker: 'P. Venkatesalu, MD & CEO',
        sourceType: 'ppt',
        sourceDate: '2025-11-04',
        sourceTitle: 'Q2 FY26 Investor Presentation',
      },
    ],
    statements: [
      'Management reiterated 25%+ long-term compounded revenue ambition across Westside and Zudio.',
      'Supply chain automation cut inventory days while supporting faster store rollouts.',
    ],
    sources: [
      {
        title: 'Trent Q2 FY26 Investor Presentation',
        url: 'https://www.bseindia.com/example-trent-ppt.pdf',
      },
    ],
    sourceSummary: 'BSE Investor Presentation Q2 FY26 & Q2 Earnings Concall',
    extractedAt: '2026-11-28T10:15:00Z',
    aiFetchedAt: '2026-11-28T10:15:00Z',
  };
}

function makeArchivedSnapshots(): GuidanceArchiveSnapshot[] {
  return [
    {
      id: 'snap-1',
      ticker: 'TRENT',
      aiFetchedAt: '2026-08-14T09:30:00Z',
      archivedAt: '2026-11-28T10:14:55Z',
      entryCount: 2,
      reason: 'ai_refetch',
      horizonLabel: 'FY26E',
      sourceSummary: 'Q1 FY26 Investor Presentation & Concall',
      entries: [
        {
          id: 'snap-e-1',
          metric: 'sales',
          frequency: 'yearly',
          periodLabel: 'FY26E',
          periodEndDate: '2026-03-31',
          valueType: 'growth_pct',
          currentRange: { low: 20, mid: 22, high: 25, rawPhrase: '20-25% growth' },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [
            {
              id: 'snap-r-1',
              asOfQuarter: 'Q1 FY26',
              reportedDate: '2025-08-05',
              low: 20,
              mid: 22,
              high: 25,
              sourceType: 'concall',
              sourceTitle: 'Q1 FY26 Call',
              quote: 'Baseline FY26 growth expectation at 20-25% prior to festive beat.',
              direction: 'initial',
            },
          ],
        },
        {
          id: 'snap-e-2',
          metric: 'opm',
          frequency: 'yearly',
          periodLabel: 'FY26E',
          periodEndDate: '2026-03-31',
          valueType: 'margin_pct',
          currentRange: { low: 15.5, mid: 16.0, high: 16.5 },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
      ],
      drivers: [],
      statements: ['Earlier AI snapshot prior to Q2 festive acceleration.'],
      sources: [],
    },
    {
      id: 'snap-2',
      ticker: 'TRENT',
      aiFetchedAt: '2026-05-18T11:00:00Z',
      archivedAt: '2026-08-14T09:29:50Z',
      entryCount: 1,
      reason: 'ai_refetch',
      horizonLabel: 'FY26E',
      sourceSummary: 'Q4 FY25 Annual Results Filing',
      entries: [
        {
          id: 'snap-e-3',
          metric: 'eps',
          frequency: 'yearly',
          periodLabel: 'FY26E',
          periodEndDate: '2026-03-31',
          valueType: 'eps_inr',
          currentRange: { low: 52, mid: 55, high: 58 },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
      ],
      drivers: [],
      statements: [],
      sources: [],
    },
  ];
}

test('getGuidancePdfFilename sanitizes tickers and formats clean report filename', () => {
  assert.equal(
    getGuidancePdfFilename('TRENT', new Date(2026, 10, 29)),
    'EquityPeerPace_Guidance_TRENT_2026-11-29.pdf',
  );
  assert.equal(
    getGuidancePdfFilename('m&m/auto!', new Date(2026, 0, 5)),
    'EquityPeerPace_Guidance_MMAUTO_2026-01-05.pdf',
  );
});

test('buildGuidancePdfDocument generates a structured multi-page PDF with current guidance, revisions, drivers, and archived snapshots', () => {
  const peer = makeMockPeer('TRENT');
  const guidance = makeRichGuidance();
  const archivedSnapshots = makeArchivedSnapshots();

  const doc = buildGuidancePdfDocument({
    peer,
    guidance,
    archivedSnapshots,
    exportedAt: new Date(2026, 10, 29, 14, 30),
  });

  const pageCount = doc.getNumberOfPages();
  assert.ok(pageCount >= 2, `Expected multi-page report for rich guidance + snapshots, got ${pageCount}`);

  const pdfBuffer = doc.output('arraybuffer');
  assert.ok(pdfBuffer.byteLength > 3500, `Expected non-trivial PDF binary, got ${pdfBuffer.byteLength} bytes`);

  const headerStr = new TextDecoder('ascii').decode(new Uint8Array(pdfBuffer).slice(0, 8));
  assert.ok(headerStr.startsWith('%PDF-'), `Expected %PDF- header, got ${headerStr}`);

  // Verify raw vector drawing stream text contains sanitized company details, revisions, drivers, and snapshots
  const rawStreamText = doc.internal.pages.slice(1).flat().join('\n');
  assert.ok(rawStreamText.includes('Trent Ltd'), 'Expected company name in PDF text stream');
  assert.ok(rawStreamText.includes('TRENT'), 'Expected ticker in PDF text stream');
  assert.ok(rawStreamText.includes('Zudio Store Additions'), 'Expected operational driver in PDF');
  assert.ok(rawStreamText.includes('Baseline FY26 growth expectation'), 'Expected archived snapshot quote in PDF');
  assert.ok(rawStreamText.includes('Rs.'), 'Expected sanitized Rs. currency glyph instead of raw Rupee Unicode');
  assert.equal(rawStreamText.includes('\u20B9'), false, 'PDF stream must not contain un-sanitized ₹ symbol');
  assert.ok(rawStreamText.includes(`Page ${pageCount} of ${pageCount}`), 'Expected global footer page numbering');
});

test('buildGuidancePdfDocument handles empty guidance and zero snapshots gracefully', () => {
  const peer = makeMockPeer('EMPTYCO');
  const doc = buildGuidancePdfDocument({
    peer,
    guidance: null,
    archivedSnapshots: [],
    exportedAt: new Date(2026, 10, 29),
  });

  assert.equal(doc.getNumberOfPages(), 1);
  const pdfBuffer = doc.output('arraybuffer');
  const headerStr = new TextDecoder('ascii').decode(new Uint8Array(pdfBuffer).slice(0, 8));
  assert.ok(headerStr.startsWith('%PDF-'));

  const rawStreamText = doc.internal.pages.slice(1).flat().join('\n');
  assert.ok(rawStreamText.includes('EMPTYCO'));
  assert.ok(rawStreamText.includes('Page 1 of 1'));
});
