import test from 'node:test';
import assert from 'node:assert/strict';
import { METRIC_CATEGORIES, METRIC_OPTIONS } from './valuation.ts';
import {
  METRIC_GUIDES,
  filterMetricCategories,
  getMetricGuide,
  getNextMetricOptionKey,
  type MetricCategoryGroup,
} from './metricGuides.ts';

test('METRIC_GUIDES covers every MetricKey with non-empty What, Peer check, and Direction', () => {
  const optionKeys = METRIC_OPTIONS.map((m) => m.key);
  const guideKeys = Object.keys(METRIC_GUIDES);

  assert.equal(
    guideKeys.length,
    optionKeys.length,
    `Expected ${optionKeys.length} guides, found ${guideKeys.length}`,
  );

  for (const opt of METRIC_OPTIONS) {
    const guide = getMetricGuide(opt.key);
    assert.ok(guide, `Missing guide for ${opt.key}`);
    assert.ok(guide.what.trim().length > 10, `Guide 'what' too short for ${opt.key}`);
    assert.ok(guide.peerCheck.trim().length > 10, `Guide 'peerCheck' too short for ${opt.key}`);
    assert.ok(guide.direction.trim().length > 10, `Guide 'direction' too short for ${opt.key}`);
  }
});

test('filterMetricCategories filters by label, shortLabel, and category and omits empty groups', () => {
  const groups: MetricCategoryGroup[] = METRIC_CATEGORIES.map((category) => ({
    category,
    options: METRIC_OPTIONS.filter((m) => m.category === category),
  })).filter((g) => g.options.length > 0);

  // Empty query preserves all groups
  assert.equal(filterMetricCategories(groups, '').length, groups.length);
  assert.equal(filterMetricCategories(groups, '   ').length, groups.length);

  // Search by metric label
  const invRes = filterMetricCategories(groups, 'inventory');
  assert.equal(invRes.length, 1);
  assert.equal(invRes[0].category, 'Ratios');
  assert.deepEqual(
    invRes[0].options.map((o) => o.key),
    ['ratio_inventory_days'],
  );

  // Search by category name
  const valRes = filterMetricCategories(groups, 'valuation');
  assert.equal(valRes.length, 1);
  assert.equal(valRes[0].category, 'Valuation');
  assert.equal(valRes[0].options.length, 5);

  // Multi-token search across category + label
  const qtrPeRes = filterMetricCategories(groups, 'valuation qtr p/e');
  assert.equal(qtrPeRes.length, 1);
  assert.deepEqual(
    qtrPeRes[0].options.map((o) => o.key),
    ['val_q_pe'],
  );

  // Unmatched query returns empty list
  assert.deepEqual(filterMetricCategories(groups, 'zzzz_nonexistent'), []);
});

test('getNextMetricOptionKey navigates ArrowDown, ArrowUp, wrap-around, PageDown, PageUp, Home, and End across filtered options', () => {
  const groups: MetricCategoryGroup[] = METRIC_CATEGORIES.map((category) => ({
    category,
    options: METRIC_OPTIONS.filter((m) => m.category === category),
  })).filter((g) => g.options.length > 0);

  const valuationOpts = filterMetricCategories(groups, 'valuation').flatMap((g) => g.options);
  assert.equal(valuationOpts.length, 5);

  // Empty list returns null
  assert.equal(getNextMetricOptionKey([], null, 'next'), null);

  // Initial next/prev from null
  assert.equal(getNextMetricOptionKey(valuationOpts, null, 'next'), valuationOpts[0].key);
  assert.equal(getNextMetricOptionKey(valuationOpts, null, 'prev'), valuationOpts[4].key);

  // Step forward & wrap around
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[0].key, 'next'), valuationOpts[1].key);
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[4].key, 'next'), valuationOpts[0].key);

  // Step backward & wrap around
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[0].key, 'prev'), valuationOpts[4].key);
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[2].key, 'prev'), valuationOpts[1].key);

  // Home / End / PageDown / PageUp clamping
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[2].key, 'first'), valuationOpts[0].key);
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[2].key, 'last'), valuationOpts[4].key);
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[0].key, 'pageDown', 3), valuationOpts[3].key);
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[3].key, 'pageDown', 3), valuationOpts[4].key);
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[4].key, 'pageUp', 3), valuationOpts[1].key);
  assert.equal(getNextMetricOptionKey(valuationOpts, valuationOpts[1].key, 'pageUp', 3), valuationOpts[0].key);
});
