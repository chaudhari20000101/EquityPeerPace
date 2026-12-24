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
    });
  });

  it('drops invalid tab and focal ticker outside ticker list', () => {
    const parsed = parseStudyUrlParams('tickers=TRENT,VMART&tab=unknown_tab&focal=OTHER');
    assert.deepEqual(parsed, {
      tickers: ['TRENT', 'VMART'],
      tab: null,
      focal: null,
      view: null,
    });
  });

  it('parses view=notes and view=screener while rejecting unknown views', () => {
    assert.equal(parseStudyUrlParams('?view=notes').view, 'notes');
    assert.equal(parseStudyUrlParams('?view=SCREENER').view, 'screener');
    assert.equal(parseStudyUrlParams('?view=admin').view, null);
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
      }),
      '?view=screener',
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

  it('omits default metrics tab and default first-ticker focal param', () => {
    assert.equal(
      buildStudyUrlSearch({
        isLauncherOpen: false,
        isNotesHubOpen: false,
        isScreenerOpen: false,
        tickers: ['TRENT', 'V2RETAIL'],
        focalTicker: 'TRENT',
        activePeerMatrixTab: 'metrics',
      }),
      '?tickers=TRENT,V2RETAIL',
    );
  });

  it('includes non-default tab, secondary focal ticker, and full shareable URL', () => {
    const shareUrl = buildShareableStudyUrl('https://equitypeerpace.local/app?old=1#section', {
      isLauncherOpen: false,
      isNotesHubOpen: false,
      isScreenerOpen: false,
      tickers: ['TRENT', 'V2RETAIL', 'VMART'],
      focalTicker: 'V2RETAIL',
      activePeerMatrixTab: 'radar_matrix',
    });
    assert.equal(
      shareUrl,
      'https://equitypeerpace.local/app?tickers=TRENT,V2RETAIL,VMART&tab=radar_matrix&focal=V2RETAIL',
    );
  });
});
