import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createWorkspaceExportJson,
  formatFetchDateShort,
  formatLocalSaveTimestamp,
  parseWorkspaceImportJson,
} from './localWorkspace/workspaceSnapshotIo.ts';

describe('workspaceSnapshotIo', () => {
  it('round-trips a workspace JSON snapshot with saved peer lists', () => {
    const json = createWorkspaceExportJson({
      activeTickers: ['DMART', 'TRENT'],
      peersByTicker: {},
      guidanceByTicker: {},
      savedPeerLists: [
        {
          id: 'list-retail',
          name: 'Retail Leaders',
          tickers: ['DMART', 'TRENT'],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      ],
    });

    const parsed = parseWorkspaceImportJson(json);
    assert.deepEqual(parsed.activeTickers, ['DMART', 'TRENT']);
    assert.equal(parsed.savedListCount, 1);
    assert.equal(parsed.savedPeerLists[0]?.name, 'Retail Leaders');
    assert.equal(parsed.peerCount, 0);
  });

  it('rejects malformed or empty workspace payloads', () => {
    assert.throws(() => parseWorkspaceImportJson('{bad'), /Invalid JSON file/);
    assert.throws(() => parseWorkspaceImportJson('[]'), /expected an EquityPeerPace JSON object/);
    assert.throws(
      () => parseWorkspaceImportJson(JSON.stringify({ peers: {}, savedPeerLists: [] })),
      /No valid EquityPeerPace/,
    );
  });

  it('formats relative local save timestamps and short fetch dates', () => {
    const now = Date.parse('2026-12-22T12:00:00.000Z');
    assert.equal(formatLocalSaveTimestamp(null, now), 'Not saved yet');
    assert.equal(formatLocalSaveTimestamp('2026-12-22T11:59:30.000Z', now), 'Just now');
    assert.equal(formatLocalSaveTimestamp('2026-12-22T11:45:00.000Z', now), '15m ago');
    assert.equal(formatLocalSaveTimestamp('2026-12-22T09:00:00.000Z', now), '3h ago');
    assert.equal(formatLocalSaveTimestamp('2026-12-20T12:00:00.000Z', now), '2d ago');
    assert.equal(formatFetchDateShort(null), 'Not fetched');
    assert.equal(formatFetchDateShort('invalid'), 'Cached');
  });
});
