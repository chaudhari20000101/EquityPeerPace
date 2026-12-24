import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GuidanceDriverReference } from '../types/financial.ts';
import { normalizeSourcesList } from './guidancePrompt/promptJsonExtract.ts';
import { normalizeGuidanceEntries } from './guidancePrompt/promptEntryNormalizer.ts';

describe('normalizeGuidanceEntries', () => {
  it('maps half-year labels to estimated quarterly entries, parses qualitative phrases, and counts verified citations', () => {
    const { sourceById } = normalizeSourcesList([
      {
        id: 's1',
        title: 'BSE Q3 Filing',
        url: 'https://www.bseindia.com/xml-data/corpfiling/AttachLive/test.pdf',
        sourceType: 'concall',
        date: '2026-01-22',
      },
      {
        id: 's2',
        title: 'Brokerage Note',
        url: 'https://broker.example.com/note',
        sourceType: 'analyst',
        date: '2026-01-25',
      },
    ]);

    const drivers: GuidanceDriverReference[] = [
      {
        id: 'drv-sales',
        sectorType: 'retail',
        driverName: 'Store Rollout',
        guidedRangeText: '50 stores',
        targetMetrics: ['sales'],
        derivationNote: 'Drives revenue expansion',
        speaker: 'MD',
        sourceType: 'concall',
        sourceDate: '2026-01-22',
        sourceTitle: 'BSE Q3 Filing',
      },
    ];

    const warnings: string[] = [];
    const result = normalizeGuidanceEntries({
      rawEntries: [
        // Half-year period with qualitative phrase & verified primary filing ref
        {
          metric: 'sales',
          periodLabel: 'H2 FY26',
          src: 's1',
          rawPhrase: 'mid-teens growth',
          quote: 'We remain on track for mid-teens growth in the second half.',
          speaker: 'Rajesh Mehta (CEO)',
        },
        // Missing top-level range, supplied via revisions; analyst source counted unverified
        {
          metric: 'opm',
          periodLabel: 'FY27E',
          revisions: [
            {
              asOfQuarter: 'Q2 FY26',
              reportedDate: '2025-10-20',
              low: 18,
              high: 20,
              sourceType: 'analyst',
              quote: 'Model assumes 18-20% margin.',
            },
            {
              asOfQuarter: 'Q3 FY26',
              reportedDate: '2026-01-22',
              mid: 21,
              src: 's1',
              quote: 'Operating margin expected around 21% in FY27.',
            },
          ],
        },
        // Invalid entry missing period -> emits warning & skipped
        { metric: 'eps' },
        // Missing numeric or qualitative range -> emits warning & skipped
        { metric: 'net_profit', periodLabel: 'FY28E' },
      ],
      resolvedTicker: 'ACME',
      matchedPeer: undefined,
      drivers,
      sourceById,
      defaultSourceUrl: undefined,
      sourceSummary: 'Q3 Earnings',
      todayIso: '2026-04-01',
      warnings,
    });

    assert.equal(warnings.length, 2);
    assert.equal(result.entries.length, 2);
    assert.equal(result.analystSourceCount, 1);
    assert.equal(result.verifiedCitationCount, 2);
    assert.equal(result.unverifiedCitationCount, 1);

    const h2 = result.entries[0];
    assert.equal(h2.frequency, 'quarterly');
    assert.equal(h2.guidanceBasis, 'estimated');
    assert.equal(h2.periodEndDate, '2026-03-31');
    assert.ok(h2.derivationBasis?.includes('H2 FY26'));
    assert.deepEqual(h2.derivedFromDriverIds, ['drv-sales']);
    assert.equal(h2.revisions[0].speakerName, 'Rajesh Mehta');
    assert.equal(h2.revisions[0].speakerDesignation, 'CEO');
    assert.ok(h2.currentRange.low > 0 && h2.currentRange.high >= h2.currentRange.low);

    const opm = result.entries[1];
    assert.equal(opm.revisions.length, 2);
    assert.equal(opm.currentRange.mid, 21);
    assert.equal(opm.currentRange.low, 21);
    assert.equal(opm.currentRange.high, 21);
    assert.equal(opm.revisions[1].direction, 'raised');
  });

  it('filters derivedFromDriverIds against known drivers and respects explicit isHistorical', () => {
    const warnings: string[] = [];
    const result = normalizeGuidanceEntries({
      rawEntries: [
        {
          metric: 'capex',
          periodLabel: 'FY26E',
          low: 400,
          high: 500,
          isHistorical: true,
          derivedFromDriverIds: ['drv-valid', 'drv-unknown'],
        },
      ],
      resolvedTicker: 'TEST',
      matchedPeer: undefined,
      drivers: [
        {
          id: 'drv-valid',
          sectorType: 'manufacturing',
          driverName: 'Plant Capex',
          guidedRangeText: '400-500 Cr',
          targetMetrics: ['capex'],
          derivationNote: 'Brownfield expansion',
          speaker: 'CFO',
          sourceType: 'concall',
          sourceDate: '2026-01-10',
          sourceTitle: 'Call',
        },
      ],
      sourceById: new Map(),
      defaultSourceUrl: undefined,
      sourceSummary: 'Summary',
      todayIso: '2026-04-01',
      warnings,
    });

    assert.equal(warnings.length, 0);
    assert.equal(result.entries.length, 1);
    assert.equal(result.entries[0].isHistorical, true);
    assert.deepEqual(result.entries[0].derivedFromDriverIds, ['drv-valid']);
  });
});
