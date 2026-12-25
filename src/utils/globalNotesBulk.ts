import { normalizeThesisTags, type StockThesisNote } from './researchThesis.ts';
import type { NotesHubRow } from './globalNotesHub.ts';

export function toggleNoteTickerSelection(
  selected: ReadonlySet<string>,
  ticker: string,
): Set<string> {
  const key = ticker.trim().toUpperCase();
  const next = new Set(selected);
  if (!key) return next;
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

export function areAllVisibleNotesSelected(
  selected: ReadonlySet<string>,
  rows: readonly NotesHubRow[],
): boolean {
  if (rows.length === 0) return false;
  return rows.every((row) => selected.has(row.ticker));
}

export function toggleAllVisibleNotesSelection(
  selected: ReadonlySet<string>,
  rows: readonly NotesHubRow[],
): Set<string> {
  const next = new Set(selected);
  if (rows.length === 0) return next;
  if (areAllVisibleNotesSelected(selected, rows)) {
    for (const row of rows) next.delete(row.ticker);
  } else {
    for (const row of rows) next.add(row.ticker);
  }
  return next;
}

export function pruneNotesSelection(
  selected: ReadonlySet<string>,
  validTickers: ReadonlySet<string>,
): Set<string> {
  const next = new Set<string>();
  for (const ticker of selected) {
    if (validTickers.has(ticker)) next.add(ticker);
  }
  return next;
}

export function applyBulkAddTag(note: StockThesisNote, rawTag: string): string[] | null {
  const cleaned = normalizeThesisTags([rawTag]);
  if (cleaned.length === 0) return null;
  const tagToAdd = cleaned[0];
  const current = normalizeThesisTags(note.tags);
  if (current.some((t) => t.toLowerCase() === tagToAdd.toLowerCase())) {
    return null;
  }
  const next = normalizeThesisTags([...current, tagToAdd]);
  return next.length === current.length ? null : next;
}

export function applyBulkRemoveTag(note: StockThesisNote, rawTag: string): string[] | null {
  const key = rawTag.trim().toLowerCase();
  if (!key) return null;
  const current = normalizeThesisTags(note.tags);
  const next = current.filter((t) => t.toLowerCase() !== key);
  return next.length === current.length ? null : next;
}

export function collectTagsAcrossSelected(
  rows: readonly NotesHubRow[],
  selected: ReadonlySet<string>,
): string[] {
  const map = new Map<string, string>();
  for (const row of rows) {
    if (!selected.has(row.ticker)) continue;
    for (const tag of normalizeThesisTags(row.note.tags)) {
      const key = tag.toLowerCase();
      if (!map.has(key)) map.set(key, tag);
    }
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b));
}
