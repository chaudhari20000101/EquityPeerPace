import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShareableStudyUrl,
  buildStudyUrlSearch,
  parseStudyUrlParams,
  sanitizeUrlTicker,
} from './studyUrlParams.ts';

describe('sanitizeUrlTicker', () => {
  it('normalizes valid uppercase tickers and rejects unsafe inputs', () => {
    assert.equal(sanitizeUrlTicker(' trent '), 'TRENT');
    assert.equal(sanitizeUrlTicker('M&M'), 'M&M');
    assert.equal(sanitizeUrlTicker('STYLE.BAAZA-1_A'), 'STYLE.BAAZA-1_A');
    assert.equal(sanitizeUrlTicker(''), null);
    assert.equal(sanitizeUrlTicker(null), null);
    assert.equal(sanitizeUrlTicker('BAD TICKER!'), null);
    assert.equal(sanitizeUrlTicker('A'.repeat(25)), null);
  });
});

describe('parseStudyUrlParams', () => {
  it('parses deduplicated tickers, valid tab, focal ticker, and view', () => {
    const parsed = parseStudyUrlParams('?tickers=trent,v2retail,trent,bad!ticker&tab=radar_matrix&focal=v2retail');
    assert.deepEqual(parsed, {
      tickers: ['TRENT', 'V2RETAIL'],
      tab: 'radar_matrix',
      focal: 'V2RETAIL',
      view: null,
      timeframe: null,
      fairComparison: null,
      multiYAxis: null,
      reportingLagEnabled: null,
      screenerMode: null,
    });
  });

  it('drops invalid tab and focal ticker outside ticker list', () => {
    const parsed = parseStudyUrlParams('tickers=TRENT,VMART&tab=unknown_tab&focal=OTHER');
    assert.deepEqual(parsed, {
      tickers: ['TRENT', 'VMART'],
      tab: null,
      focal: null,
      view: null,
      timeframe: null,
      fairComparison: null,
      multiYAxis: null,
      reportingLagEnabled: null,
      screenerMode: null,
    });
  });

  it('parses view=notes and view=screener with screenerMode while rejecting unknown values', () => {
    assert.equal(parseStudyUrlParams('?view=notes').view, 'notes');
    assert.equal(parseStudyUrlParams('?view=SCREENER').view, 'screener');
    assert.equal(parseStudyUrlParams('?view=screener&screener=fundamentals').screenerMode, 'fundamentals');
    assert.equal(parseStudyUrlParams('?view=screener&screener=unknown').screenerMode, null);
    assert.equal(parseStudyUrlParams('?view=admin').view, null);
  });

  it('parses tf, fair, multiy, and lag toggles while dropping invalid values', () => {
    const parsed = parseStudyUrlParams('?tickers=TRENT,VMART&tf=1Y&fair=0&multiy=1&lag=false');
    assert.equal(parsed.timeframe, '1y');
    assert.equal(parsed.fairComparison, false);
    assert.equal(parsed.multiYAxis, true);
    assert.equal(parsed.reportingLagEnabled, false);

    const invalid = parseStudyUrlParams('?tickers=TRENT&tf=10y&fair=maybe&multiy=foo&lag=bar');
    assert.equal(invalid.timeframe, null);
    assert.equal(invalid.fairComparison, null);
    assert.equal(invalid.multiYAxis, null);
    assert.equal(invalid.reportingLagEnabled, null);
  });
});

describe('buildStudyUrlSearch & buildShareableStudyUrl', () => {
  it('builds view queries when notes or screener overlays are open', () => {
    assert.equal(
      buildStudyUrlSearch({
        isLauncherOpen: false,
        isNotesHubOpen: true,
        isScreenerOpen: false,
        tickers: ['TRENT'],
        focalTicker: 'TRENT',
        activePeerMatrixTab: 'radar_matrix',
      }),
      '?view=notes',
    );
    assert.equal(
      buildStudyUrlSearch({
        isLauncherOpen: false,
        isNotesHubOpen: false,
        isScreenerOpen: true,
        tickers: ['TRENT'],
        focalTicker: 'TRENT',
        activePeerMatrixTab: 'metrics',
        screenerMode: 'guidance',
      }),
      '?view=screener',
    );
    assert.equal(
      buildStudyUrlSearch({
        isLauncherOpen: false,
        isNotesHubOpen: false,
        isScreenerOpen: true,
        tickers: ['TRENT'],
        focalTicker: 'TRENT',
        activePeerMatrixTab: 'metrics',
        screenerMode: 'fundamentals',
      }),
      '?view=screener&screener=fundamentals',
    );
  });

  it('clears query parameters when launcher is open or basket is empty', () => {
    assert.equal(
      buildStudyUrlSearch({
        isLauncherOpen: true,
        isNotesHubOpen: false,
        isScreenerOpen: false,
        tickers: ['TRENT', 'V2RETAIL'],
        focalTicker: 'V2RETAIL',
        activePeerMatrixTab: 'radar_matrix',
      }),
      '',
    );
  });

  it('omits default metrics tab, default focal ticker, and default chart toggles', () => {
    assert.equal(
      buildStudyUrlSearch({
        isLauncherOpen: false,
        isNotesHubOpen: false,
        isScreenerOpen: false,
        tickers: ['TRENT', 'V2RETAIL'],
        focalTicker: 'TRENT',
        activePeerMatrixTab: 'metrics',
        timeframe: '3y',
        fairComparison: true,
        multiYAxis: false,
        reportingLagEnabled: true,
      }),
      '?tickers=TRENT,V2RETAIL',
    );
  });

  it('includes non-default tab, secondary focal ticker, non-default toggles, and full shareable URL', () => {
    const shareUrl = buildShareableStudyUrl('https://equitypeerpace.local/app?old=1#section', {
      isLauncherOpen: false,
      isNotesHubOpen: false,
      isScreenerOpen: false,
      tickers: ['TRENT', 'V2RETAIL', 'VMART'],
      focalTicker: 'V2RETAIL',
      activePeerMatrixTab: 'radar_matrix',
      timeframe: '1y',
      fairComparison: false,
      multiYAxis: true,
      reportingLagEnabled: false,
    });
    assert.equal(
      shareUrl,
      'https://equitypeerpace.local/app?tickers=TRENT,V2RETAIL,VMART&tab=radar_matrix&focal=V2RETAIL&tf=1y&fair=0&multiy=1&lag=0',
    );
  });
});
