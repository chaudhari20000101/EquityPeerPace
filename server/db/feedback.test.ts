import test from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData } from '../../src/types/financial.ts';
import { validateFeedbackSubmission } from '../../src/utils/feedback.ts';
import { createDbContext } from './index.ts';
import { WorkspaceRepository } from './repository.ts';

function makeStock(ticker: string, companyName: string): CompanyPeerData {
  const emptyTable = { columns: ['Mar 2025'], rows: [] };
  return {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName,
    latestPrice: 3800,
    dayChangePct: 0.4,
    currency: 'INR',
    weeklyPrices: [],
    screener: {
      ticker,
      companyName,
      sourceType: 'consolidated',
      screenerUrl: `https://www.screener.in/company/${ticker}/consolidated/`,
      topRatios: {
        marketCapCr: 250000,
        currentPrice: 3800,
        high52W: 5400,
        low52W: 3300,
        stockPE: 85,
        bookValue: 320,
        dividendYieldPct: 0,
        rocePct: 21,
        roePct: 16,
        faceValue: 10,
      },
      quarters: emptyTable,
      profitLoss: emptyTable,
      balanceSheet: emptyTable,
      cashFlow: emptyTable,
      ratios: emptyTable,
      shareholdingQuarterly: emptyTable,
    },
    fetchedAt: '2026-11-29T10:00:00.000Z',
    fundamentalsFetchedAt: '2026-11-29T10:00:00.000Z',
    pricesFetchedAt: null,
    dataSource: 'live',
    priceHistoryStatus: 'unavailable',
    priceSource: 'unavailable',
  };
}

test('WorkspaceRepository stores feedback, strips PII on public roadmap, and handles atomic upvote toggles', async () => {
  const ctx = await createDbContext({ url: ':memory:' });
  const repo = new WorkspaceRepository(ctx.db);

  // 1. Private Bug Report with email & diagnostics
  const bugInput = validateFeedbackSubmission({
    category: 'bug_report',
    title: 'Heatmap tooltip clipped near right edge',
    description: 'When hovering the rightmost ticker in Correlation Matrix, tooltip clips.',
    contactEmail: 'tester@example.com',
    diagnostics: { activeTickers: ['TRENT', 'DMART'], focalTicker: 'TRENT', theme: 'dark' },
  });
  assert.equal(bugInput.ok, true);
  if (!bugInput.ok) return;
  await repo.createFeedbackItem(bugInput.value, { authorName: 'Tester', authorUid: 'uid_1' });

  // 2. Public Feature Request
  const featureInput = validateFeedbackSubmission({
    category: 'feature_request',
    title: 'Export Peer Matrix to Excel',
    description: 'Allow downloading the peer comparison metrics table cleanly as .xlsx.',
    contactEmail: 'feature-requester@private.org',
  });
  assert.equal(featureInput.ok, true);
  if (!featureInput.ok) return;
  const { item: featureItem } = await repo.createFeedbackItem(featureInput.value, {
    authorName: 'InvestorA',
    authorUid: 'uid_secret_author',
    voterKey: 'anon_voter_author_1',
  });

  // Public roadmap must ONLY contain the feature request and NEVER contain emails or UIDs
  const roadmapVoter2 = await repo.getPublicRoadmapItems('anon_voter_second_2');
  assert.equal(roadmapVoter2.length, 1);
  assert.equal(roadmapVoter2[0].id, featureItem.id);
  assert.equal(roadmapVoter2[0].upvoteCount, 1);
  assert.equal(roadmapVoter2[0].hasUpvoted, false);
  assert.equal('contactEmail' in roadmapVoter2[0], false);
  assert.equal('authorUid' in roadmapVoter2[0], false);

  // Second voter upvotes -> count becomes 2
  const voteOn = await repo.toggleFeatureUpvote(featureItem.id, 'anon_voter_second_2');
  assert.ok(voteOn);
  assert.equal(voteOn.upvoted, true);
  assert.equal(voteOn.item.upvoteCount, 2);

  // Toggle again -> count returns to 1
  const voteOff = await repo.toggleFeatureUpvote(featureItem.id, 'anon_voter_second_2');
  assert.ok(voteOff);
  assert.equal(voteOff.upvoted, false);
  assert.equal(voteOff.item.upvoteCount, 1);

  // Admin updates roadmap stage + adds reply note
  const updated = await repo.updateAdminInboxItem(featureItem.id, {
    adminStatus: 'in_progress',
    roadmapStatus: 'planned',
    adminReplyNote: 'Planned for next sprint!',
  });
  assert.ok(updated);
  assert.equal(updated.roadmapStatus, 'planned');
  assert.equal(updated.adminReplyNote, 'Planned for next sprint!');

  const refreshedRoadmap = await repo.getPublicRoadmapItems('anon_voter_author_1');
  assert.equal(refreshedRoadmap[0].roadmapStatus, 'planned');
  assert.equal(refreshedRoadmap[0].adminReplyNote, 'Planned for next sprint!');
  assert.equal(refreshedRoadmap[0].hasUpvoted, true);

  // Admin inbox counts & filter check
  const counts = await repo.getAdminInboxCounts();
  assert.equal(counts.unreadInboxCount, 1); // only bug report is still 'new'

  const bugOnly = await repo.getAdminInboxItems({ category: 'bug_report' });
  assert.equal(bugOnly.length, 1);
  assert.equal(bugOnly[0].contactEmail, 'tester@example.com');
  assert.deepEqual(bugOnly[0].diagnostics?.activeTickers, ['TRENT', 'DMART']);

  // Deleting removes item + its upvotes
  const deleted = await repo.deleteAdminInboxItem(featureItem.id);
  assert.equal(deleted, true);
  const afterDelete = await repo.getPublicRoadmapItems('anon_voter_author_1');
  assert.equal(afterDelete.length, 0);
});

test('WorkspaceRepository deduplicates active Stock Fetch Requests and resolves when stock is stored', async () => {
  const ctx = await createDbContext({ url: ':memory:' });
  const repo = new WorkspaceRepository(ctx.db);

  const req1 = validateFeedbackSubmission({
    category: 'stock_request',
    requestedTicker: 'dmart',
    description: 'Please add Avenue Supermarts for retail peer check.',
  });
  const req2 = validateFeedbackSubmission({
    category: 'stock_request',
    requestedTicker: 'DMART.NS',
    description: 'Also need quarterly margins.',
  });
  assert.equal(req1.ok && req2.ok, true);
  if (!req1.ok || !req2.ok) return;

  const first = await repo.createFeedbackItem(req1.value);
  const second = await repo.createFeedbackItem(req2.value);

  assert.equal(first.mergedExistingRequest, false);
  assert.equal(second.mergedExistingRequest, true);
  assert.equal(second.item.id, first.item.id);
  assert.equal(second.item.requestCount, 2);

  const pendingQueue = await repo.getPublicStockRequestQueue();
  assert.equal(pendingQueue.length, 1);
  assert.equal(pendingQueue[0].ticker, 'DMART');
  assert.equal(pendingQueue[0].status, 'pending');
  assert.equal(pendingQueue[0].requestCount, 2);

  // Store stock in shared DB & resolve matching stock requests
  await repo.upsertStock(makeStock('DMART', 'Avenue Supermarts Ltd'));
  const resolvedCount = await repo.resolveStockRequestsForTicker(
    'DMART',
    'Fetched live into shared DB.',
  );
  assert.equal(resolvedCount, 1);

  const resolvedQueue = await repo.getPublicStockRequestQueue();
  assert.equal(resolvedQueue[0].status, 'fetched');
  assert.equal(resolvedQueue[0].isCachedInDb, true);
  assert.equal(resolvedQueue[0].companyName, 'Avenue Supermarts Ltd');
  assert.equal(resolvedQueue[0].adminReplyNote, 'Fetched live into shared DB.');

  const countsAfter = await repo.getAdminInboxCounts();
  assert.equal(countsAfter.pendingStockRequestCount, 0);
  assert.equal(countsAfter.unreadInboxCount, 0);
});
