import assert from 'node:assert/strict';
import test from 'node:test';
import type { FundamentalScreenerRow } from './fundamentalScreener.ts';
import {
  diagnoseZeroMatchFilters,
  EMPTY_SCREENER_RANGE_INPUTS,
  matchesStrategyPreset,
  SCREENER_STRATEGY_PRESETS,
} from './fundamentalScreenerPresets.ts';

const SAMPLE_ROWS: FundamentalScreenerRow[] = [
  {
    ticker: 'ALPHA',
    companyName: 'Alpha Industrials',
    industry: 'Capital Goods',
    cmp: 500,
    dayChangePct: 1.2,
    marketCapCr: 15000,
    stockPE: 18,
    evToEbitda: null,
    dividendYieldPct: 1.1,
    rocePct: 22,
    roePct: 19,
    opmPct: null,
    salesCagr3Y: null,
    patCagr3Y: null,
    hasGuidance: false,
    hasNote: false,
  },
  {
    ticker: 'BETA',
    companyName: 'Beta Consumer',
    industry: 'Retail',
    cmp: 800,
    dayChangePct: -0.4,
    marketCapCr: 25000,
    stockPE: 45,
    evToEbitda: null,
    dividendYieldPct: 0.2,
    rocePct: 26,
    roePct: 21,
    opmPct: null,
    salesCagr3Y: null,
    patCagr3Y: null,
    hasGuidance: true,
    hasNote: false,
  },
];

test('matchesStrategyPreset accurately detects active Value/Quality/Growth/Dividend presets', () => {
  const valuePreset = SCREENER_STRATEGY_PRESETS.find((p) => p.id === 'value')!;
  assert.equal(matchesStrategyPreset(EMPTY_SCREENER_RANGE_INPUTS, valuePreset), false);
  assert.equal(
    matchesStrategyPreset({ ...EMPTY_SCREENER_RANGE_INPUTS, ...valuePreset.ranges }, valuePreset),
    true,
  );
  assert.equal(
    matchesStrategyPreset(
      { ...EMPTY_SCREENER_RANGE_INPUTS, ...valuePreset.ranges, minMcap: '1000' },
      valuePreset,
    ),
    false,
  );
});

test('diagnoseZeroMatchFilters flags statement-derived summary gaps ahead of numeric thresholds', () => {
  const tips = diagnoseZeroMatchFilters(SAMPLE_ROWS, {
    filter: 'all',
    search: '',
    custom: { minOpm: 15, minRoce: 15 },
  });
  assert.ok(tips.length >= 2);
  assert.equal(tips[0].id, 'range-minOpm');
  assert.equal(tips[0].kind, 'summary_gap');
  assert.equal(tips[0].matchCountIfRemoved, 2);
  assert.match(tips[0].reason, /full financial statements/i);
});

test('diagnoseZeroMatchFilters reports match counts for tight ranges, sector, filter, and search', () => {
  const tips = diagnoseZeroMatchFilters(SAMPLE_ROWS, {
    filter: 'has_guidance',
    search: '',
    custom: { maxPe: 20, industry: 'Capital Goods' },
  });
  const byId = Object.fromEntries(tips.map((t) => [t.id, t]));
  assert.equal(byId['quick-filter'].matchCountIfRemoved, 1);
  assert.equal(byId['range-maxPe'].matchCountIfRemoved, 0);
  assert.equal(byId['industry'].matchCountIfRemoved, 0);

  const searchTips = diagnoseZeroMatchFilters(SAMPLE_ROWS, {
    filter: 'all',
    search: 'nonexistent',
    custom: {},
  });
  assert.equal(searchTips.length, 1);
  assert.equal(searchTips[0].id, 'search');
  assert.equal(searchTips[0].matchCountIfRemoved, 2);
});
