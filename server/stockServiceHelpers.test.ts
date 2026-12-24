import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  REFETCH_COOLDOWN_MS,
  buildPreservedPricePeerPayload,
  buildStoredPeerPayload,
  formatPriceSourceLabel,
  isWithinCooldown,
} from './stockServiceHelpers.ts';
import type { CompanyPeerData, ScreenerData } from '../src/types/financial.ts';
import type { YahooWeeklyResult } from './yahoo/priceNormalize.ts';

const baseScreener: ScreenerData = {
  ticker: 'ACME',
  companyName: 'Acme Corp Ltd',
  sourceType: 'consolidated',
  screenerUrl: 'https://www.screener.in/company/ACME/consolidated/',
  topRatios: {
    marketCapCr: 12000,
    currentPrice: 250,
    high52W: 300,
    low52W: 180,
    stockPE: 24,
    bookValue: 80,
    dividendYieldPct: 1.2,
    rocePct: 22,
    roePct: 19,
    faceValue: 2,
  },
  quarters: { columns: [], rows: [] },
  profitLoss: { columns: [], rows: [] },
  balanceSheet: { columns: [], rows: [] },
  cashFlow: { columns: [], rows: [] },
  ratios: { columns: [], rows: [] },
  shareholdingQuarterly: { columns: [], rows: [] },
};

const basePrices: YahooWeeklyResult = {
  yahooSymbol: 'ACME.NS',
  companyName: 'Acme Corp',
  latestPrice: 255.5,
  dayChangePct: 1.4,
  currency: 'INR',
  weeklyPrices: [
    { date: '2026-01-02', timestamp: Date.UTC(2026, 0, 2), close: 240 },
    { date: '2026-01-09', timestamp: Date.UTC(2026, 0, 9), close: 255.5 },
  ],
  priceSource: 'moneycontrol',
};

describe('stockServiceHelpers', () => {
  it('checks refetch cooldown bounds and ignores invalid timestamps', () => {
    const now = Date.parse('2026-12-23T10:00:00.000Z');
    assert.equal(isWithinCooldown(null, now), false);
    assert.equal(isWithinCooldown('not-a-date', now), false);
    assert.equal(
      isWithinCooldown(new Date(now - REFETCH_COOLDOWN_MS + 100).toISOString(), now),
      true,
    );
    assert.equal(
      isWithinCooldown(new Date(now - REFETCH_COOLDOWN_MS).toISOString(), now),
      false,
    );
  });

  it('formats price source labels for primary and backup feeds', () => {
    assert.equal(formatPriceSourceLabel('yahoo'), 'Yahoo Finance');
    assert.equal(formatPriceSourceLabel('moneycontrol'), 'Moneycontrol backup');
    assert.equal(formatPriceSourceLabel('groww'), 'Groww backup');
  });

  it('builds stored peer payload with backup source note and fresh timestamps', () => {
    const nowIso = '2026-12-23T10:00:00.000Z';
    const payload = buildStoredPeerPayload('ACME', baseScreener, basePrices, null, nowIso);
    assert.equal(payload.ticker, 'ACME');
    assert.equal(payload.companyName, 'Acme Corp Ltd');
    assert.equal(payload.latestPrice, 255.5);
    assert.equal(payload.priceSource, 'moneycontrol');
    assert.equal(payload.pricesFetchedAt, nowIso);
    assert.match(payload.sourceNote ?? '', /Moneycontrol backup/);

    const yahooPayload = buildStoredPeerPayload(
      'ACME',
      baseScreener,
      { ...basePrices, priceSource: 'yahoo' },
      null,
      nowIso,
    );
    assert.equal(yahooPayload.sourceNote, undefined);
  });

  it('preserves prior weekly prices when live feeds fail and flags unavailable when empty', () => {
    const nowIso = '2026-12-23T11:00:00.000Z';
    const existing: CompanyPeerData = {
      ticker: 'ACME',
      yahooSymbol: 'ACME.NS',
      companyName: 'Acme Old',
      latestPrice: 249,
      dayChangePct: -0.5,
      currency: 'INR',
      weeklyPrices: basePrices.weeklyPrices,
      screener: baseScreener,
      fetchedAt: '2026-12-20T09:00:00.000Z',
      pricesFetchedAt: '2026-12-20T09:00:00.000Z',
      priceSource: 'groww',
    };

    const preserved = buildPreservedPricePeerPayload('ACME', baseScreener, existing, nowIso);
    assert.equal(preserved.payload.weeklyPrices.length, 2);
    assert.equal(preserved.payload.priceSource, 'groww');
    assert.equal(preserved.payload.pricesFetchedAt, existing.pricesFetchedAt);
    assert.equal(preserved.payload.latestPrice, 249);
    assert.match(preserved.warning, /Previous cached weekly prices were preserved/);

    const freshFallback = buildPreservedPricePeerPayload('ACME', baseScreener, null, nowIso);
    assert.equal(freshFallback.payload.weeklyPrices.length, 0);
    assert.equal(freshFallback.payload.priceSource, 'unavailable');
    assert.equal(freshFallback.payload.priceHistoryStatus, 'unavailable');
    assert.equal(freshFallback.payload.latestPrice, 250);
  });
});
