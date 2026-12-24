import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  formatFeedbackSuccessMessage,
  postFeedbackSubmission,
  postRoadmapUpvote,
} from '../hooks/communityFeedbackApi.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('formatFeedbackSuccessMessage', () => {
  it('returns distinct plain-language confirmations per feedback category', () => {
    assert.match(formatFeedbackSuccessMessage('feature_request'), /Upvoting Roadmap/);
    assert.match(formatFeedbackSuccessMessage('stock_request', false), /added to the queue/);
    assert.match(formatFeedbackSuccessMessage('stock_request', true), /incremented its queue demand/);
    assert.match(formatFeedbackSuccessMessage('bug_report'), /Admin Inbox/);
  });
});

describe('postFeedbackSubmission', () => {
  it('posts JSON payload with headers and returns parsed response when ok', async () => {
    let seenUrl = '';
    let seenAuth = '';
    globalThis.fetch = (async (input, init) => {
      seenUrl = String(input);
      seenAuth = (init?.headers as Record<string, string>)?.Authorization ?? '';
      return new Response(
        JSON.stringify({ ok: true, mergedExistingRequest: true }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const result = await postFeedbackSubmission(
      { Authorization: 'Bearer tok-123' },
      {
        category: 'stock_request',
        title: 'Add TRENT',
        description: 'Please fetch TRENT',
        requestedTicker: 'TRENT',
      },
    );

    assert.equal(seenUrl, '/api/feedback');
    assert.equal(seenAuth, 'Bearer tok-123');
    assert.equal(result.mergedExistingRequest, true);
  });

  it('throws server error message on failed submission', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ ok: false, error: 'Rate limit exceeded' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(
      () =>
        postFeedbackSubmission({}, {
          category: 'bug_report',
          title: 'Crash',
          description: 'Details',
        }),
      /Rate limit exceeded/,
    );
  });
});

describe('postRoadmapUpvote', () => {
  it('marks 401 responses with requiresLogin=true', async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ error: 'Sign in required', requiresLogin: true }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    await assert.rejects(
      () => postRoadmapUpvote({}, 'item/1'),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.equal((err as { requiresLogin?: boolean }).requiresLogin, true);
        assert.match(err.message, /Sign in required/);
        return true;
      },
    );
  });

  it('encodes item ID and returns updated roadmap item on success', async () => {
    let seenUrl = '';
    globalThis.fetch = (async (input) => {
      seenUrl = String(input);
      return new Response(
        JSON.stringify({ item: { id: 'fb 1', upvoteCount: 4 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const { item } = await postRoadmapUpvote({ Authorization: 'Bearer abc' }, 'fb 1');
    assert.equal(seenUrl, '/api/roadmap/fb%201/upvote');
    assert.equal(item.upvoteCount, 4);
  });
});
