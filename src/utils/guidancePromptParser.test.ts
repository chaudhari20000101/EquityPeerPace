import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractRawJsonFromLlmText,
  isNonHttpTemplatePlaceholder,
  looksLikeSingleCompanyObject,
  normalizeDriversList,
  normalizeSourcesList,
} from './guidancePrompt/promptJsonExtract.ts';

describe('extractRawJsonFromLlmText', () => {
  it('parses direct JSON and strips a leading UTF-8 BOM', () => {
    const parsed = extractRawJsonFromLlmText('\uFEFF  {"ticker":"TCS","entries":[]}  ');
    assert.deepEqual(parsed, { ticker: 'TCS', entries: [] });
  });

  it('extracts JSON from markdown code fences with prose around it', () => {
    const text = [
      'Here is the extracted guidance:',
      '```json',
      '{"ticker":"INFY","entries":[{"metric":"sales"}]}',
      '```',
      'Let me know if you need more detail.',
    ].join('\n');
    assert.deepEqual(extractRawJsonFromLlmText(text), {
      ticker: 'INFY',
      entries: [{ metric: 'sales' }],
    });
  });

  it('falls back to outermost braces or brackets when fences are absent', () => {
    assert.deepEqual(
      extractRawJsonFromLlmText('Result: [{"ticker":"WIPRO"}] — end.'),
      [{ ticker: 'WIPRO' }],
    );
    assert.deepEqual(
      extractRawJsonFromLlmText('Summary follows {"ok":true} done'),
      { ok: true },
    );
  });

  it('throws clear errors for empty or malformed inputs', () => {
    assert.throws(() => extractRawJsonFromLlmText('   '), /Paste JSON output/);
    assert.throws(
      () => extractRawJsonFromLlmText('```json\n{bad json\n```'),
      /Could not parse valid JSON/,
    );
    assert.throws(
      () => extractRawJsonFromLlmText('no json payload here'),
      /No valid JSON object was found/,
    );
  });
});

describe('isNonHttpTemplatePlaceholder', () => {
  it('detects template placeholder URL strings accurately', () => {
    assert.equal(isNonHttpTemplatePlaceholder('https://...'), true);
    assert.equal(isNonHttpTemplatePlaceholder('http://...'), true);
    assert.equal(isNonHttpTemplatePlaceholder('https://x.com/actual_primary_source_url'), true);
    assert.equal(isNonHttpTemplatePlaceholder('https://example.com/<url>'), true);
    assert.equal(isNonHttpTemplatePlaceholder('https://example.com/report/...'), true);
    assert.equal(isNonHttpTemplatePlaceholder('https://www.bseindia.com/filing.pdf'), false);
    assert.equal(isNonHttpTemplatePlaceholder(null), false);
  });
});

describe('normalizeSourcesList', () => {
  it('keeps safe http URLs, deduplicates URLs, tracks analyst sources, and flags placeholders', () => {
    const { sources, sourceById, analystSourceCount } = normalizeSourcesList([
      {
        id: 'S1',
        title: 'Q3 Concall Transcript',
        url: 'https://www.bseindia.com/q3-transcript.pdf',
        sourceType: 'concall',
        reportedDate: '2026-01-20T00:00:00Z',
      },
      {
        id: 's2',
        url: 'https://www.bseindia.com/q3-transcript.pdf',
      },
      {
        id: 's3',
        title: 'Broker Note',
        url: 'javascript:alert(1)',
        sourceType: 'analyst',
        date: '2026-01-25',
      },
      {
        id: 's4',
        title: 'Template Filing',
        url: 'https://...',
      },
    ]);

    assert.equal(sources.length, 1);
    assert.equal(sources[0].title, 'Q3 Concall Transcript');
    assert.equal(analystSourceCount, 1);

    const s1 = sourceById.get('s1');
    assert.ok(s1);
    assert.equal(s1.date, '2026-01-20');
    assert.equal(s1.sourceType, 'concall');
    assert.equal(s1.isPlaceholderUrl, false);

    const s3 = sourceById.get('s3');
    assert.ok(s3);
    assert.equal(s3.url, undefined);
    assert.equal(s3.isPlaceholderUrl, true);
    assert.equal(s3.date, '2026-01-25');

    const s4 = sourceById.get('s4');
    assert.ok(s4);
    assert.equal(s4.url, undefined);
    assert.equal(s4.isPlaceholderUrl, true);
  });
});

describe('normalizeDriversList', () => {
  it('resolves source refs, normalizes driver metadata, and counts unlinked analyst drivers', () => {
    const { sourceById } = normalizeSourcesList([
      {
        id: 's1',
        title: 'Annual Investor Day',
        url: 'https://investor.example.com/day-2026',
        sourceType: 'presentation',
        date: '2026-02-10',
      },
    ]);

    const { drivers, analystSourceCount } = normalizeDriversList({
      rawDrivers: [
        {
          name: 'Capacity Addition',
          range: '12000 -> 15000 MT',
          src: 'S1',
          targetMetric: 'sales',
          speaker: 'Ramesh Rao (MD)',
        },
        {
          driverName: 'Channel Check Demand',
          guidedRangeText: '8-10% volume growth',
          sourceType: 'analyst',
          sourceUrl: 'https://...',
          note: 'Dealer check',
        },
        // Invalid entry missing range should be skipped
        { driverName: 'Incomplete' },
      ],
      resolvedTicker: 'ACME',
      sourceById,
      defaultSourceUrl: 'https://fallback.example.com/doc',
      sourceSummary: 'Default Summary',
      todayIso: '2026-04-01',
    });

    assert.equal(drivers.length, 2);
    assert.equal(analystSourceCount, 1);

    assert.equal(drivers[0].driverName, 'Capacity Addition');
    assert.equal(drivers[0].sourceType, 'ppt');
    assert.equal(drivers[0].sourceDate, '2026-02-10');
    assert.equal(drivers[0].sourceUrl, 'https://investor.example.com/day-2026');
    assert.equal(drivers[0].sourceTitle, 'Annual Investor Day');
    assert.deepEqual(drivers[0].targetMetrics, ['sales']);
    assert.equal(drivers[0].speakerName, 'Ramesh Rao');
    assert.equal(drivers[0].speakerDesignation, 'MD');

    assert.equal(drivers[1].sourceType, 'analyst');
    assert.equal(drivers[1].sourceUrl, 'https://fallback.example.com/doc');
    assert.equal(drivers[1].sourceDate, '2026-04-01');
    assert.equal(drivers[1].derivationNote, 'Dealer check');
  });
});

describe('looksLikeSingleCompanyObject', () => {
  it('distinguishes single-company guidance payloads from wrapper objects', () => {
    assert.equal(looksLikeSingleCompanyObject({ entries: [] }), true);
    assert.equal(looksLikeSingleCompanyObject({ drivers: [] }), true);
    assert.equal(looksLikeSingleCompanyObject({ targets: {} }), true);
    assert.equal(looksLikeSingleCompanyObject({ salesGrowthPct: 14 }), true);
    assert.equal(looksLikeSingleCompanyObject({ statements: [] }), true);
    assert.equal(looksLikeSingleCompanyObject({ companies: [] }), false);
    assert.equal(looksLikeSingleCompanyObject({}), false);
  });
});
