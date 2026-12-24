import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildJsonAuthHeaders,
  createInitialProgressState,
  createInitialQueueStatus,
  formatFailedTickersSummary,
} from '../hooks/peerData/peerLoaderHelpers.ts';

describe('peerLoaderHelpers', () => {
  it('initializes queue status and progress state cleanly', () => {
    assert.deepEqual(createInitialQueueStatus(['TCS', 'INFY']), {
      TCS: 'pending',
      INFY: 'pending',
    });

    const progress = createInitialProgressState(['TCS', 'INFY'], 'Loading', {
      listId: 'l1',
      listName: 'IT',
    });
    assert.equal(progress.active, true);
    assert.equal(progress.total, 2);
    assert.equal(progress.completed, 0);
    assert.equal(progress.currentTicker, 'TCS');
    assert.equal(progress.phase, 'fetching');
    assert.equal(progress.listId, 'l1');
    assert.equal(progress.listName, 'IT');
  });

  it('builds auth headers conditionally and truncates failed ticker summaries at 5', () => {
    assert.deepEqual(buildJsonAuthHeaders(), { 'Content-Type': 'application/json' });
    assert.deepEqual(buildJsonAuthHeaders('tok-123'), {
      'Content-Type': 'application/json',
      Authorization: 'Bearer tok-123',
    });

    assert.equal(formatFailedTickersSummary(['A', 'B', 'C']), 'A, B, C');
    assert.equal(
      formatFailedTickersSummary(['A', 'B', 'C', 'D', 'E', 'F']),
      'A, B, C, D, E…',
    );
  });
});
