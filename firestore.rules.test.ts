import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  PEER_LIST_UPDATE_ALLOWED_KEYS,
  buildFirestoreChartSettingsPayload,
  buildFirestorePeerListCreatePayload,
  buildFirestorePeerListUpdatePayload,
  buildFirestoreUserProfilePayload,
  buildFirestoreUserResearchPayload,
  buildFirestoreUserStockThesisPayload,
  hydrateChartSettingsFromFirestore,
  hydratePeerListFromFirestore,
  hydrateUserResearchStateFromFirestore,
  hydrateUserStockThesisFromFirestore,
  isValidFirestoreId,
  sanitizeFirestoreId,
  sanitizeTickerDocId,
} from './src/lib/firebasePayloads.ts';

const ROOT = process.cwd();
const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8'),
) as {
  entities: Record<string, { required: string[]; properties: Record<string, unknown> }>;
  firestore: Record<string, { schema: { $ref: string }; description: string }>;
};

test('Phase 0 Blueprint Sync: defines all 6 collections and required entity schemas', () => {
  assert.ok(blueprint.entities.UserProfile);
  assert.ok(blueprint.entities.UserChartSetting);
  assert.ok(blueprint.entities.PeerList);
  assert.ok(blueprint.entities.AdminRecord);
  assert.ok(blueprint.entities.UserResearchState);
  assert.ok(blueprint.entities.UserStockThesis);

  assert.equal(blueprint.firestore['/users/{userId}'].schema.$ref, '#/entities/UserProfile');
  assert.equal(
    blueprint.firestore['/userSettings/{userId}'].schema.$ref,
    '#/entities/UserChartSetting',
  );
  assert.equal(blueprint.firestore['/peerLists/{listId}'].schema.$ref, '#/entities/PeerList');
  assert.equal(blueprint.firestore['/admins/{userId}'].schema.$ref, '#/entities/AdminRecord');
  assert.equal(
    blueprint.firestore['/userResearch/{userId}'].schema.$ref,
    '#/entities/UserResearchState',
  );
  assert.equal(
    blueprint.firestore['/userResearch/{userId}/theses/{tickerId}'].schema.$ref,
    '#/entities/UserStockThesis',
  );
});

test('Phase 0 Eight Pillars & Dirty Dozen: firestore.rules enforces strict security invariants', () => {
  // Pillar 0: Global default-deny safety net
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  // Pillar 2: Strict ID validation regex
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /\^\[a-zA-Z0-9_\\\\-\]\+\$/);

  // Pillar 3: Bootstrapped admin requires verified email
  assert.match(rulesText, /function isVerifiedUser\(\)[\s\S]*request\.auth\.token\.email_verified == true/);
  assert.ok(
    rulesText.includes(`request.auth.token.email == '${BOOTSTRAPPED_ADMIN_EMAIL}'`),
    'Bootstrapped admin must match workspace owner email',
  );

  // Pillar 4 & 5: Anti-update-gap schema validators + affectedKeys().hasOnly(...)
  assert.match(rulesText, /function isValidUserProfile\(data, userId\)/);
  assert.match(rulesText, /function isValidChartSettings\(data, userId\)/);
  assert.match(rulesText, /function isValidPeerList\(data, listId\)/);
  assert.match(rulesText, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);

  // Pillar 6: Server-side timestamps via request.time
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);

  // Pillar 7: PII isolation on /users (allow list: if false)
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);

  // Pillar 8: /peerLists allow list has zero get()/exists() calls
  const peerListsBlock = rulesText.slice(rulesText.indexOf('match /peerLists/{listId}'));
  const allowListLine = peerListsBlock.match(/allow list:[\s\S]*?;/)?.[0] ?? '';
  assert.ok(allowListLine.length > 0, 'peerLists allow list rule must exist');
  assert.doesNotMatch(allowListLine, /\b(get|exists)\s*\(/);
  assert.match(allowListLine, /existing\(\)\.visibility == 'public'/);

  // Dirty Dozen #12: Admin self-promotion blocked (no non-admin create, no update)
  const adminsBlock = rulesText.slice(rulesText.indexOf('match /admins/{userId}'));
  assert.match(adminsBlock, /allow create: if isAdmin\(\)/);
  assert.match(adminsBlock, /allow update: if false;/);
});

test('Client payload sanitizers enforce exact Firestore blueprint bounds & allowed update keys', () => {
  // ID sanitization against path traversal / invalid chars
  assert.equal(isValidFirestoreId('../etc/passwd'), false);
  assert.equal(isValidFirestoreId('list_123-abc'), true);
  const safeId = sanitizeFirestoreId('../../bad id!!');
  assert.equal(isValidFirestoreId(safeId), true);

  // User profile payload enforces max lengths
  const profile = buildFirestoreUserProfilePayload({
    uid: 'user_abc123',
    displayName: 'A'.repeat(120),
    email: 'investor@example.com',
    photoURL: 'https://example.com/' + 'x'.repeat(600),
  });
  assert.equal(profile.displayName.length, 80);
  assert.equal(profile.photoURL?.length, 500);

  // Peer list create payload enforces >=1 ticker (no max cap), maxLengths, cloneCount=0, default visibility='public'
  const created = buildFirestorePeerListCreatePayload({
    ownerId: 'user_abc123',
    ownerName: 'N'.repeat(100),
    name: 'M'.repeat(180),
    tickers: Array.from({ length: 20 }, (_, i) => `stock${i}.ns`),
    sectorTag: 'S'.repeat(120),
    notes: 'T'.repeat(500),
    sourceIndustryPath: '/market/' + 'p'.repeat(200),
    sourceIndustryName: 'I'.repeat(150),
  });
  assert.equal(created.name.length, 140);
  assert.equal(created.ownerName.length, 80);
  assert.equal(created.tickers.length, 20);
  assert.equal(created.tickers[0], 'STOCK0');
  assert.equal(created.tickers[19], 'STOCK19');
  assert.equal(created.sectorTag?.length, 100);
  assert.equal(created.notes?.length, 400);
  assert.equal(created.sourceIndustryPath?.length, 160);
  assert.equal(created.sourceIndustryName?.length, 100);
  assert.equal(created.visibility, 'public');
  assert.equal(created.cloneCount, 0);

  // Peer list update payload keys must be a strict subset of firestore.rules affectedKeys().hasOnly(...)
  const updated = buildFirestorePeerListUpdatePayload({
    name: 'Retail Leaders',
    tickers: ['TRENT', 'DMART'],
    visibility: 'private',
    pinned: true,
    ownerName: 'Analyst',
  });
  const allowedSet = new Set<string>(PEER_LIST_UPDATE_ALLOWED_KEYS);
  for (const key of Object.keys(updated)) {
    assert.ok(allowedSet.has(key), `Unexpected update key not whitelisted in firestore.rules: ${key}`);
  }
  assert.equal(updated.visibility, 'private');

  // Chart settings payload + round-trip hydration
  const chartPayload = buildFirestoreChartSettingsPayload('user_abc123', {
    panes: Array.from({ length: 60 }, (_, idx) => ({
      id: `p-${idx}`,
      metric: 'q_sales',
    })),
    timeframe: '5y',
    fairComparison: false,
    multiYAxis: true,
    reportingLagEnabled: true,
    showGuidanceOverlay: false,
  });
  assert.equal(chartPayload.paneMetrics.length, 48);
  assert.equal(chartPayload.timeframe, '5y');

  const hydratedSettings = hydrateChartSettingsFromFirestore(
    chartPayload as unknown as Record<string, unknown>,
  );
  assert.ok(hydratedSettings);
  assert.equal(hydratedSettings.panes.length, 48);
  assert.equal(hydratedSettings.multiYAxis, true);
  assert.equal(hydratedSettings.showGuidanceOverlay, false);

  // Hydrate peer list from Firestore snapshot
  const hydratedList = hydratePeerListFromFirestore('list_99', {
    ...created,
    id: 'list_99',
    cloneCount: 7,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T01:00:00.000Z',
  });
  assert.ok(hydratedList);
  assert.equal(hydratedList.cloneCount, 7);
  assert.equal(hydratedList.source, 'firestore');
});

test('UserResearchState & UserStockThesis rules and payload sanitizers enforce bounds', () => {
  assert.match(rulesText, /function isValidRadarWeights\(weights\)/);
  assert.match(rulesText, /function isValidUserResearchState\(data, userId\)/);
  assert.match(rulesText, /function isValidUserStockThesis\(data, userId, tickerId\)/);
  assert.ok(blueprint.entities.UserResearchState.properties.radarWeights);
  const researchBlock = rulesText.slice(rulesText.indexOf('match /userResearch/{userId}'));
  assert.match(researchBlock, /allow list: if false;/);
  assert.match(researchBlock, /'radarWeights'/);
  const thesesBlock = researchBlock.slice(researchBlock.indexOf('match /theses/{tickerId}'));
  const thesesListLine = thesesBlock.match(/allow list:[\s\S]*?;/)?.[0] ?? '';
  assert.ok(thesesListLine.length > 0);
  assert.doesNotMatch(thesesListLine, /\b(get|exists)\s*\(/);
  assert.match(thesesListLine, /isOwner\(userId\)/);

  assert.equal(sanitizeTickerDocId('M&M.NS'), 'M-M');
  assert.equal(sanitizeTickerDocId('trent'), 'TRENT');

  const researchPayload = buildFirestoreUserResearchPayload('user_abc123', {
    customMetrics: Array.from({ length: 35 }, (_, i) => ({
      id: `cm-${i}`,
      key: `custom_m_${i}`,
      label: `Metric ${i}`,
      shortLabel: `M${i}`,
      formula: 'q_sales / 100',
      unit: 'ratio',
      createdAt: '2026-12-18T00:00:00.000Z',
    })),
    savedLayouts: Array.from({ length: 35 }, (_, i) => ({
      id: `lay-${i}`,
      name: `Layout ${i}`,
      metrics: ['stock_price', 'q_sales'],
      updatedAt: '2026-12-18T00:00:00.000Z',
    })),
    collapsedSections: { charts: true, comparison: false },
    showChartEvents: true,
    promptPrefs: {
      sectorOverride: 'pharma_healthcare',
      includeSimpleMath: true,
      includePast4Q: false,
      horizonYears: 3,
      customFocus: 'Focus on USFDA clearance',
    },
    scenarioOverrides: {
      'TRENT:pe': { bullGrowthPct: 35, bullMultiple: 85, bearGrowthPct: 12 },
    },
    radarWeights: {
      valuation: 15,
      capital_return: 40,
      margin_trend: 30,
      guidance: 15,
    },
  });
  assert.equal(researchPayload.customMetrics.length, 30);
  assert.equal(researchPayload.savedLayouts.length, 30);
  assert.equal(researchPayload.showChartEvents, true);
  assert.equal(researchPayload.promptPrefs.horizonYears, 3);
  assert.equal(researchPayload.scenarioOverrides['TRENT:pe'].bullGrowthPct, 35);
  assert.deepEqual(researchPayload.radarWeights, {
    valuation: 15,
    capital_return: 40,
    margin_trend: 30,
    guidance: 15,
  });

  const hydratedResearch = hydrateUserResearchStateFromFirestore(
    researchPayload as unknown as Record<string, unknown>,
  );
  assert.ok(hydratedResearch);
  assert.equal(hydratedResearch.customMetrics.length, 30);
  assert.equal(hydratedResearch.promptPrefs.sectorOverride, 'pharma_healthcare');
  assert.equal(hydratedResearch.radarWeights?.capital_return, 40);

  const thesisPayload = buildFirestoreUserStockThesisPayload('user_abc123', {
    ticker: 'M&M.NS',
    conviction: 'High',
    stance: 'Bullish',
    targetBuyPrice: 2800,
    targetExitPrice: 3600,
    thesis: 'T'.repeat(5000),
    catalysts: 'C'.repeat(2500),
    risks: 'R'.repeat(2500),
  });
  assert.equal(thesisPayload.ticker, 'M&M');
  assert.equal(thesisPayload.tickerId, 'M-M');
  assert.equal(thesisPayload.thesis.length, 4000);
  assert.equal(thesisPayload.catalysts.length, 2000);
  assert.equal(thesisPayload.risks.length, 2000);

  const hydratedThesis = hydrateUserStockThesisFromFirestore({
    ...thesisPayload,
    updatedAt: '2026-12-18T10:00:00.000Z',
  });
  assert.ok(hydratedThesis);
  assert.equal(hydratedThesis.conviction, 'High');
  assert.equal(hydratedThesis.targetBuyPrice, 2800);
});
