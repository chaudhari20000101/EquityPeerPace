import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_RECENT_STUDIES,
  RECENT_STUDIES_STORAGE_KEY,
  buildRecentStudyKey,
  clearRecentStudies,
  formatRelativeStudyTime,
  loadRecentStudies,
  recordRecentStudy,
  removeRecentStudy,
  saveRecentStudies,
} from './recentStudies.ts';

function createMemoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

test('recordRecentStudy normalizes tickers, deduplicates regardless of order, and preserves label', () => {
  const s1 = recordRecentStudy([], {
    tickers: ['trent.ns', 'dmart', 'TRENT'],
    label: 'Retail Core',
    listId: 'list-1',
    nowIso: '2026-12-22T08:00:00.000Z',
  });
  assert.equal(s1.length, 1);
  assert.deepEqual(s1[0].tickers, ['TRENT', 'DMART']);
  assert.equal(s1[0].label, 'Retail Core');
  assert.equal(s1[0].id, buildRecentStudyKey(['DMART', 'TRENT']));

  const s2 = recordRecentStudy(s1, {
    tickers: ['DMART', 'TRENT'],
    nowIso: '2026-12-22T09:00:00.000Z',
  });
  assert.equal(s2.length, 1);
  assert.equal(s2[0].label, 'Retail Core');
  assert.equal(s2[0].openedAt, '2026-12-22T09:00:00.000Z');
});

test('recordRecentStudy caps entries at MAX_RECENT_STUDIES with newest first', () => {
  let list: ReturnType<typeof recordRecentStudy> = [];
  for (let i = 0; i < MAX_RECENT_STUDIES + 4; i++) {
    list = recordRecentStudy(list, {
      tickers: [`STK${i}`],
      nowIso: `2026-12-22T0${i % 10}:00:00.000Z`,
    });
  }
  assert.equal(list.length, MAX_RECENT_STUDIES);
  assert.deepEqual(list[0].tickers, [`STK${MAX_RECENT_STUDIES + 3}`]);
});

test('load/save/remove/clear handle persistence and corrupted JSON gracefully', () => {
  const store = createMemoryStorage();
  store.setItem(RECENT_STUDIES_STORAGE_KEY, '{not-valid-json');
  assert.deepEqual(loadRecentStudies(store), []);

  const records = recordRecentStudy([], {
    tickers: ['INFY', 'TCS'],
    label: 'IT Leaders',
    nowIso: '2026-12-22T08:00:00.000Z',
  });
  saveRecentStudies(records, store);

  const loaded = loadRecentStudies(store);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].label, 'IT Leaders');

  const removed = removeRecentStudy(loaded, loaded[0].id);
  assert.equal(removed.length, 0);

  clearRecentStudies(store);
  assert.deepEqual(loadRecentStudies(store), []);
});

test('formatRelativeStudyTime formats seconds, minutes, hours, days, and invalid dates', () => {
  const now = Date.parse('2026-12-22T10:00:00.000Z');
  assert.equal(formatRelativeStudyTime('2026-12-22T09:59:45.000Z', now), 'Just now');
  assert.equal(formatRelativeStudyTime('2026-12-22T09:42:00.000Z', now), '18m ago');
  assert.equal(formatRelativeStudyTime('2026-12-22T07:00:00.000Z', now), '3h ago');
  assert.equal(formatRelativeStudyTime('2026-12-20T10:00:00.000Z', now), '2d ago');
  assert.equal(formatRelativeStudyTime('2026-10-01T10:00:00.000Z', now), '2mo ago');
  assert.equal(formatRelativeStudyTime('invalid', now), 'Recently');
});
