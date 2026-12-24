import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import {
  findAutoAdvancePeerTicker,
  findNextGuidancePeer,
  isPeerGuidedForList,
} from '../hooks/externalLlmPromptHelpers.ts';

function makePeer(ticker: string): CompanyPeerData {
  return { ticker, companyName: `${ticker} Ltd` } as CompanyPeerData;
}

function makeGuidance(ticker: string, count: number): ManagementGuidance {
  return {
    ticker,
    entries: Array.from({ length: count }, (_, i) => ({ id: `e-${i}` })),
  } as unknown as ManagementGuidance;
}

describe('externalLlmPromptHelpers', () => {
  it('marks a peer guided if it has existing entries, session imports, or extra imports', () => {
    const existing = { AAA: makeGuidance('AAA', 1), BBB: makeGuidance('BBB', 0) };
    assert.equal(isPeerGuidedForList('AAA', existing, []), true);
    assert.equal(isPeerGuidedForList('BBB', existing, []), false);
    assert.equal(isPeerGuidedForList('BBB', existing, ['BBB']), true);
    assert.equal(isPeerGuidedForList('CCC', existing, [], ['CCC']), true);
  });

  it('prefers the next unguided peer when finding nextPeer in single scope', () => {
    const peers = [makePeer('AAA'), makePeer('BBB'), makePeer('CCC')];
    const existing = { BBB: makeGuidance('BBB', 2) };
    const next = findNextGuidancePeer({
      scope: 'single',
      peers,
      selectedPeer: peers[0],
      sessionImportedTickers: [],
      existingGuidanceByTicker: existing,
    });
    assert.equal(next?.ticker, 'CCC');
    assert.equal(
      findNextGuidancePeer({
        scope: 'batch',
        peers,
        selectedPeer: peers[0],
        sessionImportedTickers: [],
        existingGuidanceByTicker: existing,
      }),
      null,
    );
  });

  it('auto-advances to the next unguided ticker or returns null when all peers are guided', () => {
    const peers = [makePeer('AAA'), makePeer('BBB'), makePeer('CCC')];
    assert.equal(
      findAutoAdvancePeerTicker({
        peers,
        startTicker: 'AAA',
        selectedTicker: 'AAA',
        existingGuidanceByTicker: { BBB: makeGuidance('BBB', 1) },
        nextSessionImported: ['AAA'],
      }),
      'CCC',
    );
    assert.equal(
      findAutoAdvancePeerTicker({
        peers,
        startTicker: 'AAA',
        selectedTicker: 'AAA',
        existingGuidanceByTicker: { BBB: makeGuidance('BBB', 1) },
        nextSessionImported: ['AAA', 'CCC'],
      }),
      null,
    );
  });
});
