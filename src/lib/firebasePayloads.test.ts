import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildFirestoreChartSettingsPayload,
  buildFirestorePeerListCreatePayload,
  buildFirestoreUserResearchPayload,
  buildFirestoreUserStockThesisPayload,
  hydrateChartSettingsFromFirestore,
  hydratePeerListFromFirestore,
  hydrateUserResearchStateFromFirestore,
  hydrateUserStockThesisFromFirestore,
  isValidFirestoreId,
  sanitizeFirestoreId,
  sanitizePeerListTickers,
  sanitizeTickerDocId,
  timestampToIso,
} from './firebasePayloads.ts';

describe('firebasePayloads', () => {
  it('sanitizes Firestore document IDs and ticker IDs safely', () => {
    assert.equal(sanitizeFirestoreId('  my list/2026! '), 'my-list-2026');
    assert.equal(isValidFirestoreId('abc_123-XYZ'), true);
    assert.equal(isValidFirestoreId('bad/id'), false);
    assert.equal(sanitizeTickerDocId('trent.ns'), 'TRENT');
    assert.equal(sanitizeTickerDocId('m&m.bo'), 'M-M');
    assert.equal(sanitizeTickerDocId('!!!'), 'UNKNOWN');
  });

  it('normalizes and deduplicates peer list ticker arrays', () => {
    assert.deepEqual(sanitizePeerListTickers(['trent.ns', 'TRENT', ' vbl.bo ', '', 'dmart']), [
      'TRENT',
      'VBL',
      'DMART',
    ]);
  });

  it('builds and hydrates chart settings with safe defaults', () => {
    const payload = buildFirestoreChartSettingsPayload('user/1', {
      panes: [],
      timeframe: '99y' as '3y',
      fairComparison: true,
      multiYAxis: false,
      reportingLagEnabled: false,
      showGuidanceOverlay: true,
    });
    assert.equal(payload.ownerId, 'user-1');
    assert.equal(payload.timeframe, '3y');
    assert.deepEqual(payload.paneMetrics, ['stock_price', 'q_sales']);

    const hydrated = hydrateChartSettingsFromFirestore({
      timeframe: '5y',
      paneMetrics: ['stock_price', 'hist_pe'],
      fairComparison: true,
      reportingLagEnabled: false,
    });
    assert.ok(hydrated);
    assert.equal(hydrated.timeframe, '5y');
    assert.equal(hydrated.panes.length, 2);
    assert.equal(hydrated.reportingLagEnabled, false);
    assert.equal(hydrateChartSettingsFromFirestore({ paneMetrics: [] }), null);
  });

  it('validates peer list create payloads and hydrates Firestore documents', () => {
    const payload = buildFirestorePeerListCreatePayload({
      ownerId: 'u1',
      name: '  Retail Leaders ',
      tickers: ['trent.ns', 'DMART', 'trent'],
      visibility: 'private',
      pinned: true,
    });
    assert.equal(payload.name, 'Retail Leaders');
    assert.deepEqual(payload.tickers, ['TRENT', 'DMART']);
    assert.equal(payload.visibility, 'private');
    assert.equal(payload.pinned, true);

    assert.throws(() =>
      buildFirestorePeerListCreatePayload({
        ownerId: 'u1',
        name: 'Empty',
        tickers: ['   '],
      }),
    );

    const hydrated = hydratePeerListFromFirestore('doc-1', {
      name: 'Retail Leaders',
      tickers: ['TRENT', 'DMART'],
      visibility: 'public',
      cloneCount: 3.9,
      createdAt: { toDate: () => new Date('2026-01-01T00:00:00.000Z') },
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    assert.ok(hydrated);
    assert.equal(hydrated.id, 'doc-1');
    assert.equal(hydrated.cloneCount, 3);
    assert.equal(hydrated.createdAt, '2026-01-01T00:00:00.000Z');
  });

  it('clamps research state and stock thesis payloads through firebaseResearchPayloads', () => {
    const research = buildFirestoreUserResearchPayload('owner 1', {
      customMetrics: [
        {
          id: 'cm 1',
          key: 'custom_ratio',
          label: 'Custom Ratio',
          shortLabel: 'CR',
          formula: 'sales / eps',
          unit: 'ratio',
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          id: 'bad',
          key: 'not_custom',
          label: 'Ignored',
          shortLabel: 'IG',
          formula: '1',
          unit: 'ratio',
          createdAt: '2026-01-01T00:00:00Z',
        },
      ],
      savedLayouts: [],
      collapsedSections: { charts: true, unknown: true } as Record<'charts', boolean>,
      showChartEvents: true,
      promptPrefs: {
        sectorOverride: 'retail',
        includeSimpleMath: false,
        includePast4Q: true,
        horizonYears: 3,
        customFocus: 'store additions',
      },
      scenarioOverrides: {
        'TRENT:pe': { bullGrowthPct: 999, bearMultiple: -5, baseGrowthPct: null },
      },
      radarWeights: {
        valuation: -10,
        capital_return: 150,
        margin_trend: 30,
        guidance: 15,
      },
    });
    assert.equal(research.ownerId, 'owner-1');
    assert.equal(research.customMetrics.length, 1);
    assert.deepEqual(research.collapsedSections, { charts: true });
    assert.deepEqual(research.scenarioOverrides['TRENT:pe'], {
      bullGrowthPct: 500,
      bearMultiple: 0,
      baseGrowthPct: null,
    });
    assert.deepEqual(research.radarWeights, {
      valuation: 0,
      capital_return: 100,
      margin_trend: 30,
      guidance: 15,
    });

    const hydratedResearch = hydrateUserResearchStateFromFirestore({
      ...research,
      showChartEvents: true,
    });
    assert.ok(hydratedResearch);
    assert.equal(hydratedResearch.promptPrefs.horizonYears, 3);
    assert.deepEqual(hydratedResearch.radarWeights, {
      valuation: 0,
      capital_return: 100,
      margin_trend: 30,
      guidance: 15,
    });

    const hydratedDefaultWeights = hydrateUserResearchStateFromFirestore({
      ownerId: 'owner-1',
    });
    assert.deepEqual(hydratedDefaultWeights?.radarWeights, {
      valuation: 25,
      capital_return: 25,
      margin_trend: 25,
      guidance: 25,
    });

    const thesis = buildFirestoreUserStockThesisPayload('owner 1', {
      ticker: 'trent.ns',
      conviction: 'Invalid' as 'High',
      stance: 'Bullish',
      targetBuyPrice: -10,
      targetExitPrice: 6500,
      thesis: 'Strong Zudio rollout',
      catalysts: 'FY27 stores',
      risks: 'SSSG moderation',
      tags: ['Compounder', ' compounder ', 'Retail Growth', ''],
    });
    assert.equal(thesis.ticker, 'TRENT');
    assert.equal(thesis.conviction, 'None');
    assert.equal(thesis.targetBuyPrice, 0);
    assert.equal(thesis.targetExitPrice, 6500);
    assert.deepEqual(thesis.tags, ['Compounder', 'Retail Growth']);

    const hydratedThesis = hydrateUserStockThesisFromFirestore({
      ...thesis,
      updatedAt: { toDate: () => new Date('2026-03-01T00:00:00.000Z') },
    });
    assert.ok(hydratedThesis);
    assert.equal(hydratedThesis.updatedAt, '2026-03-01T00:00:00.000Z');
    assert.deepEqual(hydratedThesis.tags, ['Compounder', 'Retail Growth']);
  });

  it('converts Firestore Timestamp-like objects and strings to ISO dates', () => {
    assert.equal(timestampToIso('2026-05-01T12:00:00Z'), '2026-05-01T12:00:00Z');
    assert.equal(
      timestampToIso({ toDate: () => new Date('2026-05-02T00:00:00.000Z') }),
      '2026-05-02T00:00:00.000Z',
    );
  });
});
