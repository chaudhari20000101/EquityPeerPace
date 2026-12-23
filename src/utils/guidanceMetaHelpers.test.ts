import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyRevisionDirection,
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  parseQualitativeGuidancePhrase,
  parseSpeakerAttribution,
  recomputeRevisionDirections,
} from './guidance/guidanceMeta.ts';

describe('guidanceMeta helpers', () => {
  it('parses speaker attributions across structured and legacy formats', () => {
    assert.deepEqual(parseSpeakerAttribution('P. Venkatesalu, MD & CEO'), {
      speakerName: 'P. Venkatesalu',
      speakerDesignation: 'MD & CEO',
      display: 'P. Venkatesalu · MD & CEO',
    });
    assert.deepEqual(parseSpeakerAttribution('Ramesh Kumar (CFO)'), {
      speakerName: 'Ramesh Kumar',
      speakerDesignation: 'CFO',
      display: 'Ramesh Kumar · CFO',
    });
    assert.deepEqual(parseSpeakerAttribution('MD & CEO'), {
      speakerName: '',
      speakerDesignation: 'MD & CEO',
      display: 'MD & CEO',
    });
    assert.equal(parseSpeakerAttribution('', 'Anita Rao', 'EVP').display, 'Anita Rao · EVP');
    assert.equal(parseSpeakerAttribution('').display, 'Management');
  });

  it('normalizes Indian fiscal half-year labels onto ending quarters', () => {
    assert.deepEqual(normalizeHalfYearPeriodLabel('H1 FY26'), {
      isHalfYear: true,
      normalizedLabel: 'Sep 2025',
      periodEndDate: '2025-09-30',
      halfLabel: 'H1 FY26',
    });
    assert.deepEqual(normalizeHalfYearPeriodLabel('H2 FY2027E'), {
      isHalfYear: true,
      normalizedLabel: 'Mar 2027',
      periodEndDate: '2027-03-31',
      halfLabel: 'H2 FY27',
    });
    assert.equal(normalizeHalfYearPeriodLabel('FY27'), null);
  });

  it('normalizes inverted guidance bounds and clamps midpoints', () => {
    assert.deepEqual(normalizeGuidanceRange(20, 12, 50, '12-20%'), {
      low: 12,
      mid: 20,
      high: 20,
      rawPhrase: '12-20%',
    });
  });

  it('parses qualitative corporate guidance phrasing cleanly', () => {
    assert.deepEqual(parseQualitativeGuidancePhrase('14.5 to 16.5%'), {
      low: 14.5,
      mid: 15.5,
      high: 16.5,
      rawPhrase: '14.5 to 16.5%',
    });
    assert.deepEqual(parseQualitativeGuidancePhrase('low double-digit growth'), {
      low: 10,
      mid: 11.5,
      high: 13,
      rawPhrase: 'low double-digit growth',
    });
    assert.deepEqual(parseQualitativeGuidancePhrase('~20%'), {
      low: 19,
      mid: 20,
      high: 21,
      rawPhrase: '~20%',
    });
    assert.deepEqual(parseQualitativeGuidancePhrase('at least 18%'), {
      low: 18,
      mid: 19.5,
      high: 21,
      rawPhrase: 'at least 18%',
    });
    assert.equal(parseQualitativeGuidancePhrase('unquantified commentary'), null);
  });

  it('classifies and chronologically recomputes revision directions', () => {
    assert.equal(classifyRevisionDirection(null, { low: 10, mid: 12, high: 14 }), 'initial');
    assert.equal(
      classifyRevisionDirection(
        { low: 10, mid: 12, high: 14 },
        { low: 13, mid: 15, high: 17 },
      ),
      'raised',
    );
    assert.equal(
      classifyRevisionDirection(
        { low: 10, mid: 12, high: 14 },
        { low: 8, mid: 9, high: 10 },
      ),
      'lowered',
    );
    assert.equal(
      classifyRevisionDirection(
        { low: 10, mid: 15, high: 20 },
        { low: 14, mid: 15, high: 16 },
      ),
      'narrowed',
    );
    assert.equal(
      classifyRevisionDirection(
        { low: 14, mid: 15, high: 16 },
        { low: 10, mid: 15, high: 20 },
      ),
      'widened',
    );

    const recomputed = recomputeRevisionDirections([
      {
        id: 'r2',
        asOfQuarter: 'Dec 2025',
        reportedDate: '2026-02-01',
        sourceType: 'concall',
        sourceTitle: 'Q3 FY26 Concall',
        quote: 'Raising target to 14-18%',
        low: 14,
        mid: 16,
        high: 18,
        direction: 'initial',
      },
      {
        id: 'r1',
        asOfQuarter: 'Sep 2025',
        reportedDate: '2025-11-01',
        sourceType: 'concall',
        sourceTitle: 'Q2 FY26 Concall',
        quote: 'Guiding 10-14% growth',
        low: 10,
        mid: 12,
        high: 14,
        direction: 'lowered',
      },
    ]);
    assert.equal(recomputed[0].id, 'r1');
    assert.equal(recomputed[0].direction, 'initial');
    assert.equal(recomputed[1].id, 'r2');
    assert.equal(recomputed[1].direction, 'raised');
  });
});
