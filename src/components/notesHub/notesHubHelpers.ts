import type { ResearchStance, StockThesisNote } from '../../utils/researchThesis.ts';
import type { NotesHubFilter, NotesHubSort } from '../../utils/globalNotesHub.ts';

export const FILTER_OPTIONS: Array<{ key: NotesHubFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'buy_zone', label: 'In buy zone' },
  { key: 'near_buy', label: 'Within 10% of buy' },
  { key: 'high', label: 'High conviction' },
  { key: 'bullish', label: 'Bullish' },
  { key: 'bearish', label: 'Bearish' },
];

export const SORT_OPTIONS: Array<{ key: NotesHubSort; label: string }> = [
  { key: 'updated', label: 'Recently updated' },
  { key: 'buy_distance', label: 'Closest to buy zone' },
  { key: 'exit_upside', label: 'Highest exit upside' },
  { key: 'conviction', label: 'Highest conviction' },
  { key: 'ticker', label: 'Ticker (A → Z)' },
];

export function formatNotesPreview(note: StockThesisNote): string {
  const raw = note.thesis.trim() || note.catalysts.trim() || note.risks.trim();
  if (!raw) return 'No thesis text yet';
  const clean = raw.replace(/\s+/g, ' ');
  return clean.length > 78 ? `${clean.slice(0, 78)}…` : clean;
}

export function getStanceTone(stance: ResearchStance): string {
  if (stance === 'Bullish') return 'text-emerald-700 dark:text-emerald-400';
  if (stance === 'Bearish') return 'text-red-700 dark:text-red-400';
  return 'text-slate-600 dark:text-slate-400';
}
