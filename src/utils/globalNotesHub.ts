import type { CompanyPeerData } from '../types/financial.ts';
import {
  computePriceDistancePct,
  hasThesisContent,
  normalizeThesisTags,
  type ConvictionLevel,
  type StockThesisNote,
  type ThesisNotesMap,
} from './researchThesis.ts';

export type NotesHubFilter =
  | 'all'
  | 'buy_zone'
  | 'near_buy'
  | 'high'
  | 'bullish'
  | 'bearish';

export type NotesHubSort =
  | 'updated'
  | 'buy_distance'
  | 'exit_upside'
  | 'conviction'
  | 'ticker';

export interface NotesHubRow {
  ticker: string;
  companyName: string;
  note: StockThesisNote;
  peer: CompanyPeerData | null;
  cmp: number | null;
  buyDistancePct: number | null;
  exitUpsidePct: number | null;
  inBuyZone: boolean;
  isNearBuyZone: boolean;
}

export interface NotesHubSummary {
  totalNoted: number;
  inBuyZoneCount: number;
  nearBuyCount: number;
  highConvictionCount: number;
  avgExitUpsidePct: number | null;
}

const CONVICTION_RANK: Record<ConvictionLevel, number> = {
  High: 4,
  Medium: 3,
  Low: 2,
  Watchlist: 1,
  None: 0,
};

export function buildNotesHubRows(
  notes: ThesisNotesMap,
  peersByTicker: Record<string, CompanyPeerData>,
): NotesHubRow[] {
  const rows: NotesHubRow[] = [];

  for (const note of Object.values(notes)) {
    if (!note || !hasThesisContent(note)) continue;
    const ticker = note.ticker.toUpperCase();
    const peer = peersByTicker[ticker] ?? null;
    const cmp = peer?.latestPrice ?? peer?.screener?.topRatios?.currentPrice ?? null;
    const buyDistancePct = computePriceDistancePct(note.targetBuyPrice, cmp);
    const exitUpsidePct = computePriceDistancePct(note.targetExitPrice, cmp);
    const inBuyZone =
      cmp !== null &&
      note.targetBuyPrice !== null &&
      Number.isFinite(note.targetBuyPrice) &&
      note.targetBuyPrice > 0 &&
      cmp <= note.targetBuyPrice;
    const isNearBuyZone =
      !inBuyZone &&
      buyDistancePct !== null &&
      buyDistancePct < 0 &&
      buyDistancePct >= -10;

    rows.push({
      ticker,
      companyName: peer?.companyName || ticker,
      note,
      peer,
      cmp,
      buyDistancePct,
      exitUpsidePct,
      inBuyZone,
      isNearBuyZone,
    });
  }

  return rows;
}

export function computeNotesHubSummary(rows: readonly NotesHubRow[]): NotesHubSummary {
  let inBuyZoneCount = 0;
  let nearBuyCount = 0;
  let highConvictionCount = 0;
  let upsideSum = 0;
  let upsideCount = 0;

  for (const row of rows) {
    if (row.inBuyZone) inBuyZoneCount++;
    if (row.isNearBuyZone) nearBuyCount++;
    if (row.note.conviction === 'High') highConvictionCount++;
    if (row.exitUpsidePct !== null && Number.isFinite(row.exitUpsidePct)) {
      upsideSum += row.exitUpsidePct;
      upsideCount++;
    }
  }

  return {
    totalNoted: rows.length,
    inBuyZoneCount,
    nearBuyCount,
    highConvictionCount,
    avgExitUpsidePct:
      upsideCount > 0 ? Math.round((upsideSum / upsideCount) * 10) / 10 : null,
  };
}

export interface NotesTagCount {
  tag: string;
  count: number;
}

export function collectAllNotesTags(rows: readonly NotesHubRow[]): NotesTagCount[] {
  const map = new Map<string, NotesTagCount>();
  for (const row of rows) {
    for (const tag of normalizeThesisTags(row.note.tags)) {
      const key = tag.toLowerCase();
      const existing = map.get(key);
      if (existing) existing.count += 1;
      else map.set(key, { tag, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) =>
    b.count !== a.count ? b.count - a.count : a.tag.localeCompare(b.tag),
  );
}

export function filterAndSortNotesHubRows(
  rows: readonly NotesHubRow[],
  options: {
    filter: NotesHubFilter;
    sort: NotesHubSort;
    search: string;
    selectedTag?: string;
  },
): NotesHubRow[] {
  const q = options.search.trim().toLowerCase();
  const tagKey = options.selectedTag?.trim().toLowerCase() || '';

  const filtered = rows.filter((row) => {
    if (options.filter === 'buy_zone' && !row.inBuyZone) return false;
    if (options.filter === 'near_buy' && !(row.inBuyZone || row.isNearBuyZone)) {
      return false;
    }
    if (options.filter === 'high' && row.note.conviction !== 'High') return false;
    if (options.filter === 'bullish' && row.note.stance !== 'Bullish') return false;
    if (options.filter === 'bearish' && row.note.stance !== 'Bearish') return false;

    const tags = normalizeThesisTags(row.note.tags);
    if (tagKey && !tags.some((t) => t.toLowerCase() === tagKey)) {
      return false;
    }

    if (q) {
      const hay = [
        row.ticker,
        row.companyName,
        row.note.conviction,
        row.note.stance,
        row.note.thesis,
        row.note.catalysts,
        row.note.risks,
        tags.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (options.sort === 'ticker') {
      return a.ticker.localeCompare(b.ticker);
    }
    if (options.sort === 'conviction') {
      const diff = CONVICTION_RANK[b.note.conviction] - CONVICTION_RANK[a.note.conviction];
      if (diff !== 0) return diff;
      return (b.note.updatedAt || '').localeCompare(a.note.updatedAt || '');
    }
    if (options.sort === 'buy_distance') {
      const aVal = a.buyDistancePct ?? -99999;
      const bVal = b.buyDistancePct ?? -99999;
      if (aVal !== bVal) return bVal - aVal; // highest (already in buy zone / deepest discount) first
      return a.ticker.localeCompare(b.ticker);
    }
    if (options.sort === 'exit_upside') {
      const aVal = a.exitUpsidePct ?? -99999;
      const bVal = b.exitUpsidePct ?? -99999;
      if (aVal !== bVal) return bVal - aVal;
      return a.ticker.localeCompare(b.ticker);
    }
    // Default: 'updated' descending
    const timeDiff = (b.note.updatedAt || '').localeCompare(a.note.updatedAt || '');
    return timeDiff !== 0 ? timeDiff : a.ticker.localeCompare(b.ticker);
  });

  return sorted;
}

export function generateGlobalNotesCsv(rows: readonly NotesHubRow[]): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [
    [
      'Ticker',
      'Company',
      'Conviction',
      'Stance',
      'CMP (INR)',
      'Buy Zone (INR)',
      'Buy Distance %',
      'In Buy Zone',
      'Exit Target (INR)',
      'Exit Upside %',
      'Core Thesis',
      'Catalysts',
      'Risks',
      'Tags',
      'Updated At',
    ].join(','),
  ];

  for (const row of rows) {
    lines.push(
      [
        row.ticker,
        row.companyName,
        row.note.conviction,
        row.note.stance,
        row.cmp ?? '',
        row.note.targetBuyPrice ?? '',
        row.buyDistancePct ?? '',
        row.inBuyZone ? 'Yes' : 'No',
        row.note.targetExitPrice ?? '',
        row.exitUpsidePct ?? '',
        row.note.thesis,
        row.note.catalysts,
        row.note.risks,
        normalizeThesisTags(row.note.tags).join('; '),
        row.note.updatedAt,
      ]
        .map(esc)
        .join(','),
    );
  }

  return lines.join('\n');
}
