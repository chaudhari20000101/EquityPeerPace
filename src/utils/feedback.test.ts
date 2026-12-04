import test from 'node:test';
import assert from 'node:assert/strict';
import type { FeedbackInboxItem } from '../types/financial.ts';
import {
  normalizeFeedbackTicker,
  normalizeVoterKey,
  sanitizeFeedbackDiagnostics,
  sortPublicRoadmapItems,
  stripFeedbackItemForPublicRoadmap,
  stripFeedbackItemForStockQueue,
  validateFeedbackSubmission,
} from './feedback.ts';

test('validateFeedbackSubmission validates and normalizes all categories cleanly', () => {
  // Valid stock request auto-fills title & description when omitted
  const stockRes = validateFeedbackSubmission({
    category: 'stock_request',
    requestedTicker: 'dmart.ns',
    title: '',
    description: '',
    contactEmail: 'USER@Example.COM ',
  });
  assert.equal(stockRes.ok, true);
  if (stockRes.ok) {
    assert.equal(stockRes.value.requestedTicker, 'DMART');
    assert.equal(stockRes.value.title, 'Fetch stock data: DMART');
    assert.equal(stockRes.value.contactEmail, 'user@example.com');
  }

  // Reject invalid ticker for stock request
  const badTicker = validateFeedbackSubmission({
    category: 'stock_request',
    requestedTicker: 'INVALID TICKER!!',
  });
  assert.equal(badTicker.ok, false);

  // Reject malformed email
  const badEmail = validateFeedbackSubmission({
    category: 'bug_report',
    title: 'Chart lag on zoom',
    description: 'Zooming quickly causes duplicate legend rows.',
    contactEmail: 'not-an-email',
  });
  assert.equal(badEmail.ok, false);

  // Reject short description for bug report
  const shortDesc = validateFeedbackSubmission({
    category: 'bug_report',
    title: 'Broken chart',
    description: 'oops',
  });
  assert.equal(shortDesc.ok, false);
});

test('sanitizeFeedbackDiagnostics cleans fields without truncating large peer baskets', () => {
  const cleaned = sanitizeFeedbackDiagnostics({
    activeTickers: Array.from({ length: 20 }, (_, i) => `tkr${i}.ns`),
    focalTicker: 'trent.bo',
    theme: 'dark',
    peerCount: 42,
    activeSection: 'comparison',
  });
  assert.ok(cleaned);
  assert.equal(cleaned.activeTickers?.length, 20);
  assert.equal(cleaned.activeTickers?.[0], 'TKR0');
  assert.equal(cleaned.activeTickers?.[19], 'TKR19');
  assert.equal(cleaned.focalTicker, 'TRENT');
  assert.equal(cleaned.theme, 'dark');
  assert.equal(cleaned.peerCount, 42);
  assert.equal(cleaned.activeSection, 'comparison');
});

test('stripFeedbackItemForPublicRoadmap and stripFeedbackItemForStockQueue strip all PII', () => {
  const sensitiveItem: FeedbackInboxItem = {
    id: 'fb_123',
    category: 'feature_request',
    title: 'Export Peer Matrix to Excel',
    description: 'Add .xlsx export button beside Copy Table.',
    requestedTicker: null,
    contactEmail: 'secret@private.com',
    authorName: 'Aarav',
    authorUid: 'firebase_uid_999',
    diagnostics: { activeTickers: ['TRENT'], focalTicker: 'TRENT', theme: 'light' },
    adminStatus: 'in_progress',
    roadmapStatus: 'planned',
    isPublicRoadmap: true,
    adminReplyNote: 'Scheduled for next release.',
    upvoteCount: 7,
    requestCount: 1,
    createdAt: '2026-11-29T10:00:00.000Z',
    updatedAt: '2026-11-29T10:00:00.000Z',
  };

  const publicRoadmap = stripFeedbackItemForPublicRoadmap(sensitiveItem, true);
  assert.equal('contactEmail' in publicRoadmap, false);
  assert.equal('authorUid' in publicRoadmap, false);
  assert.equal('diagnostics' in publicRoadmap, false);
  assert.equal(publicRoadmap.authorLabel, 'Aarav');
  assert.equal(publicRoadmap.hasUpvoted, true);
  assert.equal(publicRoadmap.upvoteCount, 7);

  const stockRequestItem: FeedbackInboxItem = {
    ...sensitiveItem,
    category: 'stock_request',
    requestedTicker: 'DMART',
    adminStatus: 'new',
    requestCount: 3,
  };
  const publicQueuePending = stripFeedbackItemForStockQueue(stockRequestItem, null);
  assert.equal('contactEmail' in publicQueuePending, false);
  assert.equal('authorUid' in publicQueuePending, false);
  assert.equal('authorName' in publicQueuePending, false);
  assert.equal(publicQueuePending.status, 'pending');
  assert.equal(publicQueuePending.requestCount, 3);

  const publicQueueCached = stripFeedbackItemForStockQueue(stockRequestItem, {
    companyName: 'Avenue Supermarts Ltd',
  });
  assert.equal(publicQueueCached.status, 'fetched');
  assert.equal(publicQueueCached.isCachedInDb, true);
  assert.equal(publicQueueCached.companyName, 'Avenue Supermarts Ltd');
});

test('sortPublicRoadmapItems orders open items by upvotes before shipped items', () => {
  const sorted = sortPublicRoadmapItems(
    [
      {
        id: '1',
        title: 'Shipped high vote',
        description: 'Done',
        roadmapStatus: 'shipped',
        upvoteCount: 50,
        hasUpvoted: false,
        adminReplyNote: null,
        authorLabel: 'User',
        createdAt: '2026-11-20T00:00:00Z',
        updatedAt: '2026-11-20T00:00:00Z',
      },
      {
        id: '2',
        title: 'Planned mid vote',
        description: 'Soon',
        roadmapStatus: 'planned',
        upvoteCount: 4,
        hasUpvoted: false,
        adminReplyNote: null,
        authorLabel: 'User',
        createdAt: '2026-11-22T00:00:00Z',
        updatedAt: '2026-11-22T00:00:00Z',
      },
      {
        id: '3',
        title: 'Under review top vote',
        description: 'Popular',
        roadmapStatus: 'under_review',
        upvoteCount: 12,
        hasUpvoted: true,
        adminReplyNote: null,
        authorLabel: 'User',
        createdAt: '2026-11-21T00:00:00Z',
        updatedAt: '2026-11-21T00:00:00Z',
      },
    ],
    'top',
  );

  assert.deepEqual(
    sorted.map((i) => i.id),
    ['3', '2', '1'],
  );

  assert.equal(normalizeFeedbackTicker('m&m.ns'), 'M&M');
  assert.equal(normalizeVoterKey('short'), null);
  assert.equal(normalizeVoterKey('anon_12345678'), 'anon_12345678');
});
