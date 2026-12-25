import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyBulkAddTag,
  applyBulkRemoveTag,
  areAllVisibleNotesSelected,
  collectTagsAcrossSelected,
  pruneNotesSelection,
  toggleAllVisibleNotesSelection,
  toggleNoteTickerSelection,
} from './globalNotesBulk.ts';
import type { NotesHubRow } from './globalNotesHub.ts';
import { createEmptyThesisNote } from './researchThesis.ts';

function makeRow(ticker: string, tags: string[] = []): NotesHubRow {
  const note = createEmptyThesisNote(ticker);
  note.tags = tags;
  note.thesis = `Memo for ${ticker}`;
  return {
    ticker,
    companyName: `${ticker} Ltd`,
    note,
    peer: null,
    cmp: 100,
    buyDistancePct: null,
    exitUpsidePct: null,
    inBuyZone: false,
    isNearBuyZone: false,
  };
}

test('toggleNoteTickerSelection, select-all, and pruneNotesSelection manage sets cleanly', () => {
  const rows = [makeRow('TRENT', ['Compounder']), makeRow('DMART', ['Quality', 'Compounder'])];
  let sel = toggleNoteTickerSelection(new Set(), 'trent');
  assert.deepEqual([...sel], ['TRENT']);
  assert.equal(areAllVisibleNotesSelected(sel, rows), false);

  sel = toggleAllVisibleNotesSelection(sel, rows);
  assert.equal(areAllVisibleNotesSelected(sel, rows), true);
  assert.deepEqual([...sel].sort(), ['DMART', 'TRENT']);

  sel = toggleAllVisibleNotesSelection(sel, rows);
  assert.equal(sel.size, 0);

  const pruned = pruneNotesSelection(new Set(['TRENT', 'GONE']), new Set(['TRENT', 'DMART']));
  assert.deepEqual([...pruned], ['TRENT']);
});

test('applyBulkAddTag and applyBulkRemoveTag normalize, deduplicate, and enforce tag cap', () => {
  const note = createEmptyThesisNote('TRENT');
  note.tags = ['Compounder'];

  assert.equal(applyBulkAddTag(note, 'compounder'), null);
  assert.equal(applyBulkAddTag(note, '   '), null);
  assert.deepEqual(applyBulkAddTag(note, ' Watch Qtr '), ['Compounder', 'Watch Qtr']);

  note.tags = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'];
  assert.equal(applyBulkAddTag(note, 'T9'), null);

  note.tags = ['Compounder', 'Watch Qtr'];
  assert.equal(applyBulkRemoveTag(note, 'missing'), null);
  assert.deepEqual(applyBulkRemoveTag(note, 'watch qtr'), ['Compounder']);
});

test('collectTagsAcrossSelected returns sorted deduplicated tags across selected rows only', () => {
  const rows = [
    makeRow('TRENT', ['Compounder', 'Retail']),
    makeRow('DMART', ['retail', 'Quality']),
    makeRow('TCS', ['IT']),
  ];
  const tags = collectTagsAcrossSelected(rows, new Set(['TRENT', 'DMART']));
  assert.deepEqual(tags, ['Compounder', 'Quality', 'Retail']);
});
