import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  rowToCompanyPeerData,
  rowToFeedbackInboxItem,
  rowToGuidanceSnapshot,
  rowToSavedPeerList,
} from './repo/rowMappers.ts';

describe('server/db/repo/rowMappers', () => {
  it('maps stock row JSON and fills safe defaults for missing timestamps', () => {
    const mapped = rowToCompanyPeerData({
      ticker: 'TCS',
      yahooSymbol: 'TCS.NS',
      companyName: 'TCS Ltd',
      latestPrice: 4100,
      dayChangePct: 0.8,
      currency: '',
      weeklyPricesJson: JSON.stringify([{ date: '2026-01-02', timestamp: 1, close: 4100 }]),
      screenerJson: JSON.stringify({ companyName: 'TCS Ltd', topRatios: {} }),
      fetchedAt: '2026-01-05T10:00:00.000Z',
      fundamentalsFetchedAt: null,
      pricesFetchedAt: null,
      lastError: null,
      lastAttemptAt: null,
      dataSource: 'screener_html',
      priceHistoryStatus: 'live',
      priceSource: '',
      sourceNote: 'Imported',
    } as Parameters<typeof rowToCompanyPeerData>[0]);

    assert.equal(mapped.currency, 'INR');
    assert.equal(mapped.fundamentalsFetchedAt, '2026-01-05T10:00:00.000Z');
    assert.equal(mapped.pricesFetchedAt, '2026-01-05T10:00:00.000Z');
    assert.equal(mapped.dataSource, 'screener_html');
    assert.equal(mapped.priceSource, 'yahoo');
    assert.equal(mapped.sourceNote, 'Imported');
  });

  it('handles malformed tickers JSON gracefully in rowToSavedPeerList', () => {
    const mapped = rowToSavedPeerList({
      id: 'lst-1',
      name: 'IT Giants',
      tickersJson: '{bad-json',
      sectorTag: 'IT',
      notes: null,
      visibility: 'private',
      ownerId: 'admin',
      ownerLabel: '',
      pinned: 1,
      sourceIndustryPath: null,
      sourceIndustryName: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    } as Parameters<typeof rowToSavedPeerList>[0]);

    assert.deepEqual(mapped.tickers, []);
    assert.equal(mapped.visibility, 'private');
    assert.equal(mapped.ownerLabel, 'Admin');
    assert.equal(mapped.pinned, true);
    assert.equal(mapped.source, 'admin');
  });

  it('returns null on corrupted guidance snapshot JSON and defaults entryCount otherwise', () => {
    const invalid = rowToGuidanceSnapshot({
      id: 'snap-bad',
      ticker: 'INFY',
      aiFetchedAt: null,
      archivedAt: '2026-01-01T00:00:00.000Z',
      entryCount: null,
      reason: '',
      snapshotJson: '{nope',
    } as unknown as Parameters<typeof rowToGuidanceSnapshot>[0]);
    assert.equal(invalid, null);

    const valid = rowToGuidanceSnapshot({
      id: 'snap-1',
      ticker: 'INFY',
      aiFetchedAt: '2026-01-01T00:00:00.000Z',
      archivedAt: '2026-01-02T00:00:00.000Z',
      entryCount: null,
      reason: '',
      snapshotJson: JSON.stringify({ entries: [{ id: 'e1' }], drivers: [], statements: [], sources: [] }),
    } as unknown as Parameters<typeof rowToGuidanceSnapshot>[0]);
    assert.equal(valid?.entryCount, 1);
    assert.equal(valid?.reason, 'pre_refetch_archive');
  });

  it('normalizes invalid feedback enums and malformed diagnostics JSON', () => {
    const item = rowToFeedbackInboxItem({
      id: 'fb-1',
      category: 'unknown_cat',
      title: 'Hello',
      description: 'World',
      requestedTicker: null,
      contactEmail: null,
      authorName: null,
      authorUid: null,
      diagnosticsJson: '{invalid',
      adminStatus: 'bogus',
      roadmapStatus: 'bogus',
      isPublicRoadmap: 1,
      adminReplyNote: null,
      upvoteCount: null,
      requestCount: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    } as unknown as Parameters<typeof rowToFeedbackInboxItem>[0]);

    assert.equal(item.category, 'general_message');
    assert.equal(item.adminStatus, 'new');
    assert.equal(item.roadmapStatus, 'under_review');
    assert.equal(item.diagnostics, null);
    assert.equal(item.isPublicRoadmap, true);
    assert.equal(item.upvoteCount, 0);
    assert.equal(item.requestCount, 1);
  });
});
