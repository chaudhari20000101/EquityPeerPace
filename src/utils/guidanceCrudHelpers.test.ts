import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  appendRevisionToEntry,
  buildManualGuidanceDriver,
  buildManualGuidanceEntry,
  tagIncomingDocumentGuidance,
} from '../hooks/guidanceCrudHelpers.ts';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';

const samplePeer: CompanyPeerData = {
  ticker: 'INFY',
  yahooSymbol: 'INFY.NS',
  companyName: 'Infosys Ltd',
  latestPrice: 1800,
  dayChangePct: 0.5,
  currency: 'INR',
  weeklyPrices: [],
  fetchedAt: '2026-06-01T00:00:00.000Z',
  screener: {
    ticker: 'INFY',
    companyName: 'Infosys Ltd',
    sourceType: 'consolidated',
    screenerUrl: 'https://www.screener.in/company/INFY/consolidated/',
    topRatios: {
      marketCapCr: 750000,
      currentPrice: 1800,
      high52W: 2000,
      low52W: 1350,
      stockPE: 26,
      bookValue: 220,
      dividendYieldPct: 2.2,
      rocePct: 38,
      roePct: 31,
      faceValue: 5,
    },
    quarters: { columns: ['Mar 2025', 'Mar 2026'], rows: [] },
    profitLoss: { columns: ['Mar 2025', 'Mar 2026'], rows: [] },
    balanceSheet: { columns: [], rows: [] },
    cashFlow: { columns: [], rows: [] },
    ratios: { columns: [], rows: [] },
    shareholdingQuarterly: { columns: [], rows: [] },
  },
};

describe('guidanceCrudHelpers', () => {
  it('builds manual entry with initial snapshot and manual origin', () => {
    const entry = buildManualGuidanceEntry(
      samplePeer,
      {
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        valueType: 'growth_pct',
        low: 6,
        mid: 7,
        high: 8,
        rawPhrase: '6% to 8%',
        guidanceBasis: 'direct',
        derivedFromDriverIds: [],
        asOfQuarter: 'Q4FY26',
        reportedDate: '2026-04-16',
        speaker: 'CEO',
        sourceType: 'concall',
        sourceTitle: 'Q4 FY26 Call',
        quote: 'Guided 6-8% CC revenue growth.',
      },
      1700000000000,
    );

    assert.equal(entry.origin, 'manual');
    assert.ok(entry.id.startsWith('entry-1700000000000-'));
    assert.equal(entry.revisions.length, 1);
    assert.equal(entry.revisions[0].direction, 'initial');
    assert.equal(entry.currentRange.mid, 7);
  });

  it('appends revision, recomputes raised direction, and preserves document origin', () => {
    const base = buildManualGuidanceEntry(
      samplePeer,
      {
        metric: 'opm',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        valueType: 'margin_pct',
        low: 20,
        mid: 21,
        high: 22,
        guidanceBasis: 'direct',
        derivedFromDriverIds: [],
        asOfQuarter: 'Q4FY26',
        reportedDate: '2026-04-16',
        speaker: 'CFO',
        sourceType: 'concall',
        sourceTitle: 'Q4 Call',
        quote: 'OPM band 20-22%.',
      },
      1700000000000,
    );
    const docEntry = { ...base, origin: 'document' as const };

    const updated = appendRevisionToEntry(
      docEntry,
      {
        asOfQuarter: 'Q1FY27',
        reportedDate: '2026-07-16',
        low: 22,
        mid: 23,
        high: 24,
        speaker: 'CFO',
        sourceType: 'concall',
        sourceTitle: 'Q1 Call',
        quote: 'Raised OPM band to 22-24%.',
      },
      1700000001000,
    );

    assert.equal(updated.origin, 'document');
    assert.equal(updated.revisions.length, 2);
    assert.equal(updated.currentRange.mid, 23);
    assert.equal(updated.revisions[1].direction, 'raised');
  });

  it('builds manual drivers and tags incoming guidance items as document by default', () => {
    const driver = buildManualGuidanceDriver(
      {
        sectorType: 'it_banks',
        driverName: 'AI Lab Expansion',
        guidedRangeText: '500 racks',
        targetMetrics: ['sales'],
        derivationNote: 'Incremental revenue capacity.',
        sourceDate: '2026-04-16',
        sourceTitle: 'Investor Deck',
        sourceType: 'ppt',
        speaker: 'CEO',
      },
      1700000002000,
    );
    assert.equal(driver.origin, 'manual');
    assert.ok(driver.id.startsWith('drv-1700000002000-'));

    const incoming: ManagementGuidance = {
      ticker: 'INFY',
      companyName: 'Infosys Ltd',
      horizonLabel: 'FY27E',
      targets: { salesGrowthPct: null, opmPct: null, netProfitGrowthPct: null, epsTarget: null },
      entries: [
        {
          id: 'e1',
          metric: 'sales',
          frequency: 'yearly',
          periodLabel: 'FY27E',
          periodEndDate: '2027-03-31',
          valueType: 'growth_pct',
          currentRange: { low: 5, mid: 6, high: 7 },
          isHistorical: false,
          derivedFromDriverIds: [],
          revisions: [],
        },
      ],
      drivers: [
        {
          id: 'd1',
          sectorType: 'it_banks',
          driverName: 'TCV',
          guidedRangeText: '$3B',
          targetMetrics: ['sales'],
          derivationNote: 'Deal pipeline.',
          sourceDate: '2026-04-16',
          sourceTitle: 'PR',
          sourceType: 'filing',
          speaker: 'CEO',
          origin: 'manual',
        },
      ],
      statements: [],
      sources: [],
      sourceSummary: 'PR',
      extractedAt: '2026-04-16T00:00:00.000Z',
    };

    const tagged = tagIncomingDocumentGuidance(incoming);
    assert.equal(tagged.entries[0].origin, 'document');
    assert.equal(tagged.drivers[0].origin, 'manual');
  });
});
