import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  GuidanceArchiveSnapshot,
  GuidanceDriverReference,
  GuidancePeriodEntry,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  mergeManagementGuidance,
  replaceAiGuidancePreservingManual,
  restoreAiGuidanceSnapshot,
} from './guidance/guidanceMerge.ts';

function makeEntry(overrides: Partial<GuidancePeriodEntry> = {}): GuidancePeriodEntry {
  return {
    id: 'entry-1',
    metric: 'sales',
    frequency: 'yearly',
    periodLabel: 'FY27E',
    periodEndDate: '2027-03-31',
    valueType: 'growth_pct',
    currentRange: { low: 12, mid: 14, high: 16, rawPhrase: '12-16% growth' },
    guidanceBasis: 'direct',
    isHistorical: false,
    derivedFromDriverIds: [],
    revisions: [
      {
        id: 'rev-1',
        asOfQuarter: 'Q2 FY26',
        reportedDate: '2025-10-20',
        low: 12,
        mid: 14,
        high: 16,
        sourceType: 'concall',
        sourceTitle: 'Q2 FY26 Concall',
        quote: 'We expect 12-16% revenue growth.',
        direction: 'initial',
      },
    ],
    ...overrides,
  };
}

function makeDriver(overrides: Partial<GuidanceDriverReference> = {}): GuidanceDriverReference {
  return {
    id: 'drv-1',
    sectorType: 'retail',
    driverName: 'Store Additions',
    guidedRangeText: '40-50 stores',
    targetMetrics: ['sales'],
    derivationNote: 'New store footprint drives top-line expansion.',
    speaker: 'CFO',
    sourceType: 'concall',
    sourceDate: '2025-10-20',
    sourceTitle: 'Q2 FY26 Concall',
    ...overrides,
  };
}

function makeGuidance(overrides: Partial<ManagementGuidance> = {}): ManagementGuidance {
  return {
    ticker: 'ACME',
    companyName: 'Acme Ltd',
    horizonLabel: 'FY27E',
    targets: {
      salesGrowthPct: 14,
      opmPct: null,
      netProfitGrowthPct: null,
      epsTarget: null,
    },
    entries: [],
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Initial summary',
    extractedAt: '2026-01-10T00:00:00.000Z',
    ...overrides,
  };
}

describe('mergeManagementGuidance', () => {
  it('merges revision trails, preserves prior derivation/speaker notes, and dedupes drivers and source URLs', () => {
    const existing = makeGuidance({
      isUserCustomized: true,
      entries: [
        makeEntry({
          derivedFromDriverIds: ['drv-1'],
          derivationBasis: 'Original note',
          revisions: [
            {
              id: 'rev-existing',
              asOfQuarter: 'Q2 FY26',
              reportedDate: '2025-10-20',
              low: 10,
              mid: 12,
              high: 14,
              speakerName: 'Anita Sharma',
              speakerDesignation: 'CFO',
              derivationBasis: 'Management comment',
              sourceType: 'concall',
              sourceTitle: 'Q2 Concall',
              quote: '10-14%',
              direction: 'initial',
            },
          ],
        }),
      ],
      drivers: [makeDriver()],
      statements: ['Existing statement'],
      sources: [
        { title: 'Shared URL', url: 'https://example.com/shared' },
        { title: 'Existing Only', url: 'https://example.com/old' },
      ],
    });

    const incoming = makeGuidance({
      companyName: 'Acme Industries Ltd',
      sourceSummary: 'Updated summary',
      extractedAt: '2026-02-01T00:00:00.000Z',
      entries: [
        makeEntry({
          derivedFromDriverIds: ['drv-2'],
          revisions: [
            // Matching key updates numeric range while retaining speakerName/designation/derivationBasis
            {
              id: 'rev-incoming-same',
              asOfQuarter: 'q2 fy26',
              reportedDate: '2025-10-20',
              low: 11,
              mid: 13,
              high: 15,
              sourceType: 'concall',
              sourceTitle: 'Q2 Concall Updated',
              quote: '11-15%',
              direction: 'initial',
            },
            // Newer revision raises the currentRange
            {
              id: 'rev-incoming-new',
              asOfQuarter: 'Q3 FY26',
              reportedDate: '2026-01-25',
              low: 15,
              mid: 17,
              high: 19,
              sourceType: 'concall',
              sourceTitle: 'Q3 Concall',
              quote: 'Raised to 15-19%',
              direction: 'raised',
            },
          ],
        }),
      ],
      drivers: [
        // Duplicate by name + sourceDate should be ignored
        makeDriver({ id: 'drv-dup', driverName: 'store additions' }),
        makeDriver({ id: 'drv-2', driverName: 'Capex Plan', sourceDate: '2026-01-25' }),
      ],
      statements: ['New statement', 'Existing statement'],
      sources: [
        { title: 'Shared URL New', url: 'https://example.com/shared' },
        { title: 'New Only', url: 'https://example.com/new' },
      ],
    });

    const merged = mergeManagementGuidance(existing, incoming);
    assert.equal(merged.companyName, 'Acme Industries Ltd');
    assert.equal(merged.isUserCustomized, true);
    assert.equal(merged.entries.length, 1);

    const entry = merged.entries[0];
    assert.equal(entry.revisions.length, 2);
    assert.deepEqual(entry.derivedFromDriverIds.sort(), ['drv-1', 'drv-2']);
    assert.equal(entry.revisions[0].id, 'rev-existing');
    assert.equal(entry.revisions[0].speakerName, 'Anita Sharma');
    assert.equal(entry.revisions[0].speakerDesignation, 'CFO');
    assert.equal(entry.revisions[0].derivationBasis, 'Management comment');
    assert.equal(entry.currentRange.mid, 17);

    assert.equal(merged.drivers.length, 2);
    assert.deepEqual(merged.statements, ['New statement', 'Existing statement']);
    assert.deepEqual(
      merged.sources.map((s) => s.url),
      ['https://example.com/shared', 'https://example.com/new', 'https://example.com/old'],
    );
  });

  it('normalizes incoming directly when no existing record is present', () => {
    const incoming = makeGuidance({ entries: [makeEntry()] });
    const merged = mergeManagementGuidance(undefined, incoming);
    assert.equal(merged.ticker, 'ACME');
    assert.equal(merged.entries.length, 1);
  });
});

describe('replaceAiGuidancePreservingManual', () => {
  it('archives prior ai_web entries while keeping manual and document entries intact', () => {
    const existing = makeGuidance({
      aiFetchedAt: '2026-01-05T00:00:00.000Z',
      entries: [
        makeEntry({ id: 'ai-old', metric: 'sales', origin: 'ai_web' }),
        makeEntry({
          id: 'manual-keep',
          metric: 'opm',
          valueType: 'margin_pct',
          origin: 'manual',
          currentRange: { low: 18, mid: 19, high: 20 },
        }),
        makeEntry({
          id: 'doc-keep',
          metric: 'capex',
          valueType: 'absolute_cr',
          origin: 'document',
          currentRange: { low: 500, mid: 550, high: 600 },
        }),
      ],
      drivers: [
        makeDriver({ id: 'drv-ai-old', origin: 'ai_web' }),
        makeDriver({ id: 'drv-manual', driverName: 'Custom Driver', origin: 'manual' }),
      ],
      statements: ['Prior AI statement'],
      sources: [{ title: 'Prior Source', url: 'https://example.com/prior' }],
    });

    const incomingAi = makeGuidance({
      extractedAt: '2026-03-01T00:00:00.000Z',
      entries: [
        makeEntry({
          id: 'ai-new',
          metric: 'sales',
          currentRange: { low: 20, mid: 22, high: 24 },
        }),
      ],
      drivers: [makeDriver({ id: 'drv-ai-new', driverName: 'Fresh AI Driver' })],
      sourceSummary: 'Fresh AI scan',
    });

    const { merged, archivedAiSnapshot } = replaceAiGuidancePreservingManual(
      existing,
      incomingAi,
      '2026-03-01T12:00:00.000Z',
    );

    assert.ok(archivedAiSnapshot);
    assert.equal(archivedAiSnapshot.reason, 'pre_refetch_archive');
    assert.equal(archivedAiSnapshot.entryCount, 1);
    assert.deepEqual(
      archivedAiSnapshot.entries.map((e) => e.id),
      ['ai-old'],
    );
    assert.deepEqual(
      archivedAiSnapshot.drivers.map((d) => d.id),
      ['drv-ai-old'],
    );

    assert.equal(merged.isUserCustomized, true);
    assert.equal(merged.aiFetchedAt, '2026-03-01T00:00:00.000Z');
    assert.deepEqual(
      merged.entries.map((e) => `${e.id}:${e.origin}`),
      ['ai-new:ai_web', 'manual-keep:manual', 'doc-keep:document'],
    );
    assert.deepEqual(
      merged.drivers.map((d) => `${d.id}:${d.origin}`),
      ['drv-ai-new:ai_web', 'drv-manual:manual'],
    );
  });

  it('returns null archivedAiSnapshot when there is no prior record', () => {
    const { merged, archivedAiSnapshot } = replaceAiGuidancePreservingManual(
      null,
      makeGuidance({ entries: [makeEntry()] }),
      '2026-03-01T12:00:00.000Z',
    );
    assert.equal(archivedAiSnapshot, null);
    assert.equal(merged.isUserCustomized, false);
    assert.equal(merged.entries[0].origin, 'ai_web');
  });
});

describe('restoreAiGuidanceSnapshot', () => {
  it('restores archived AI entries while preserving current manual entries', () => {
    const current = makeGuidance({
      companyName: 'Acme Corp',
      entries: [
        makeEntry({ id: 'ai-current', metric: 'sales', origin: 'ai_web' }),
        makeEntry({ id: 'manual-current', metric: 'opm', valueType: 'margin_pct', origin: 'manual' }),
      ],
    });

    const snapshot: GuidanceArchiveSnapshot = {
      id: 'snap-1',
      ticker: 'ACME',
      aiFetchedAt: '2025-12-01T00:00:00.000Z',
      archivedAt: '2026-02-01T00:00:00.000Z',
      entryCount: 1,
      reason: 'pre_refetch_archive',
      horizonLabel: 'FY26E',
      sourceSummary: 'Dec snapshot',
      entries: [
        makeEntry({
          id: 'ai-restored',
          metric: 'eps',
          valueType: 'eps_inr',
          periodLabel: 'FY26E',
          periodEndDate: '2026-03-31',
        }),
      ],
      drivers: [makeDriver({ id: 'drv-restored' })],
      statements: ['Restored statement'],
      sources: [{ title: 'Archived Source', url: 'https://example.com/archived' }],
    };

    const restored = restoreAiGuidanceSnapshot(current, snapshot, '2026-04-01T00:00:00.000Z');
    assert.equal(restored.companyName, 'Acme Corp');
    assert.equal(restored.horizonLabel, 'FY26E–FY27E');
    assert.equal(restored.aiFetchedAt, '2025-12-01T00:00:00.000Z');
    assert.deepEqual(
      restored.entries.map((e) => `${e.id}:${e.origin}`),
      ['ai-restored:ai_web', 'manual-current:manual'],
    );
    assert.deepEqual(
      restored.drivers.map((d) => `${d.id}:${d.origin}`),
      ['drv-restored:ai_web'],
    );
    assert.deepEqual(restored.statements, ['Restored statement']);
  });
});
