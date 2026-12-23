import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  sanitizeExtractedDrivers,
  sanitizeExtractedEntries,
} from './guidance/guidanceResponseSanitizer.ts';

describe('guidanceResponseSanitizer', () => {
  it('sanitizes unit drivers, drops incomplete items, filters unsafe URLs, and parses speaker roles', () => {
    const drivers = sanitizeExtractedDrivers(
      [
        {
          sectorType: 'retail',
          driverName: 'Zudio Store Additions',
          guidedRangeText: '180-200 stores in FY26',
          targetMetrics: ['sales', 'ebitda', 'invalid_metric'],
          speaker: 'P. Venkatesalu, MD & CEO',
          sourceType: 'concall',
          sourceDate: '2025-08-05',
          sourceTitle: 'Q1 FY26 Concall',
          sourceUrl: 'javascript:alert(1)',
        },
        {
          driverName: 'Missing range',
          guidedRangeText: '',
        },
      ],
      {
        ticker: 'TRENT',
        todayIso: '2026-01-20',
        defaultSourceUrl: 'https://example.com/q1-call',
        sourceSummary: 'Q1 Call',
      },
    );

    assert.equal(drivers.length, 1);
    assert.deepEqual(drivers[0].targetMetrics, ['sales', 'ebitda']);
    assert.equal(drivers[0].sourceUrl, 'https://example.com/q1-call');
    assert.equal(drivers[0].speakerName, 'P. Venkatesalu');
    assert.equal(drivers[0].speakerDesignation, 'MD & CEO');
  });

  it('normalizes half-year labels, qualitative phrases, driver links, and revision directions', () => {
    const drivers = sanitizeExtractedDrivers(
      [
        {
          sectorType: 'it',
          driverName: 'Large Deal TCV',
          guidedRangeText: '$2.5-3.0B',
          targetMetrics: ['sales'],
        },
      ],
      { ticker: 'TCS', todayIso: '2026-01-20' },
    );

    const entries = sanitizeExtractedEntries(
      [
        {
          metric: 'sales',
          periodLabel: 'H1 FY26',
          valueType: 'growth_pct',
          rawPhrase: 'low double-digit',
          isHistorical: true,
          revisions: [
            {
              asOfQuarter: 'Q4 FY25',
              reportedDate: '2025-04-15',
              low: 8,
              mid: 10,
              high: 12,
              quote: 'Initial guide',
            },
            {
              asOfQuarter: 'Q1 FY26',
              reportedDate: '2025-07-15',
              low: 10,
              mid: 12,
              high: 14,
              quote: 'Raised slightly',
            },
          ],
        },
        {
          metric: 'opm',
          periodLabel: 'FY27E',
          valueType: 'margin_pct',
          low: 24,
          high: 26,
        },
      ],
      drivers,
      {
        ticker: 'TCS',
        todayIso: '2026-01-20',
        defaultSourceUrl: 'https://example.com/tcs-ppt',
        sourceSummary: 'Investor PPT',
      },
    );

    assert.equal(entries.length, 2);
    assert.equal(entries[0].periodLabel, 'Sep 2025');
    assert.equal(entries[0].periodEndDate, '2025-09-30');
    assert.equal(entries[0].frequency, 'quarterly');
    assert.equal(entries[0].guidanceBasis, 'estimated');
    assert.deepEqual(entries[0].currentRange, {
      low: 10,
      mid: 11.5,
      high: 13,
      rawPhrase: 'low double-digit',
    });
    assert.deepEqual(entries[0].derivedFromDriverIds, [drivers[0].id]);
    assert.equal(entries[0].revisions[0].direction, 'initial');
    assert.equal(entries[0].revisions[1].direction, 'raised');

    assert.equal(entries[1].metric, 'opm');
    assert.equal(entries[1].revisions.length, 1);
    assert.equal(entries[1].revisions[0].sourceUrl, 'https://example.com/tcs-ppt');
  });
});
