import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildNewPeerList } from '../hooks/peerListHandlersHelpers.ts';
import type { AdminAuthStatus } from '../types/financial.ts';

function makeAdminStatus(overrides: Partial<AdminAuthStatus> = {}): AdminAuthStatus {
  return {
    authenticated: false,
    mode: 'claimed',
    driver: 'local_sqlite',
    cachedStockCount: 0,
    savedListCount: 0,
    guidanceCount: 0,
    marketCacheCount: 0,
    ...overrides,
  };
}

describe('buildNewPeerList', () => {
  it('returns null when name or tickers are empty', () => {
    const guestAdmin = makeAdminStatus();
    assert.equal(
      buildNewPeerList({ name: '   ', tickers: ['TCS'] }, null, guestAdmin),
      null,
    );
    assert.equal(
      buildNewPeerList({ name: 'Empty', tickers: [] }, null, guestAdmin),
      null,
    );
  });

  it('deduplicates tickers, truncates fields, and tags local source for guests', () => {
    const res = buildNewPeerList(
      {
        name: 'A'.repeat(160),
        tickers: ['TCS', 'INFY', 'TCS'],
        sectorTag: 'IT Services',
        notes: 'Note text',
        visibility: 'private',
      },
      null,
      makeAdminStatus(),
    );
    assert.ok(res);
    assert.equal(res.newList.name.length, 140);
    assert.deepEqual(res.newList.tickers, ['TCS', 'INFY']);
    assert.equal(res.newList.visibility, 'private');
    assert.equal(res.newList.source, 'local');
  });

  it('assigns firestore or admin owner metadata accurately', () => {
    const cloud = buildNewPeerList(
      { name: 'Cloud List', tickers: ['TRENT'] },
      { uid: 'u-1', displayName: 'Ada Lovelace', email: 'ada@example.com' },
      makeAdminStatus(),
    );
    assert.equal(cloud?.newList.source, 'firestore');
    assert.equal(cloud?.newList.ownerId, 'u-1');
    assert.equal(cloud?.newList.ownerName, 'Ada Lovelace');

    const admin = buildNewPeerList(
      { name: 'Admin Basket', tickers: ['DMART'] },
      { uid: 'a-1', displayName: 'Owner' },
      makeAdminStatus({ authenticated: true }),
    );
    assert.equal(admin?.newList.source, 'admin');
    assert.equal(admin?.newList.ownerLabel, 'Admin');
  });
});
