import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
} from '../types/financial.ts';
export {
  computeScreenerGrowthCell,
  findComparisonColumnIndex,
  generateScreenerTableCsv,
  type GrowthCellResult,
  type StatementDisplayMode,
} from './screenerTableGrowth.ts';

// ---------------------------------------------------------------------------
// 1. Stock Thesis, Conviction & Research Memo Store (Local-First)
// ---------------------------------------------------------------------------

export type ConvictionLevel = 'High' | 'Medium' | 'Low' | 'Watchlist' | 'None';
export type ResearchStance = 'Bullish' | 'Neutral' | 'Bearish';

export interface StockThesisNote {
  ticker: string;
  conviction: ConvictionLevel;
  stance: ResearchStance;
  targetBuyPrice: number | null;
  targetExitPrice: number | null;
  thesis: string;
  catalysts: string;
  risks: string;
  tags?: string[];
  updatedAt: string;
}

export type ThesisNotesMap = Record<string, StockThesisNote>;

export const THESIS_STORAGE_KEY = 'equitypeerpace.thesis.v1';
export const MAX_THESIS_TAGS = 8;
export const MAX_THESIS_TAG_LENGTH = 24;

export const SUGGESTED_THESIS_TAGS: readonly string[] = [
  'Compounder',
  'Turnaround',
  'Cyclical',
  'Special Sit',
  'Dividend',
  'Smallcap',
  'Watch Qtr',
] as const;

export function normalizeThesisTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/\s+/g, ' ').trim().slice(0, MAX_THESIS_TAG_LENGTH);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= MAX_THESIS_TAGS) break;
  }
  return out;
}

export const CONVICTION_OPTIONS: readonly ConvictionLevel[] = [
  'High',
  'Medium',
  'Low',
  'Watchlist',
  'None',
] as const;

export const STANCE_OPTIONS: readonly ResearchStance[] = [
  'Bullish',
  'Neutral',
  'Bearish',
] as const;

export function createEmptyThesisNote(ticker: string): StockThesisNote {
  return {
    ticker,
    conviction: 'None',
    stance: 'Neutral',
    targetBuyPrice: null,
    targetExitPrice: null,
    thesis: '',
    catalysts: '',
    risks: '',
    tags: [],
    updatedAt: '',
  };
}

export function hasThesisContent(note: StockThesisNote | undefined | null): boolean {
  if (!note) return false;
  return Boolean(
    note.conviction !== 'None' ||
      note.targetBuyPrice !== null ||
      note.targetExitPrice !== null ||
      note.thesis.trim() ||
      note.catalysts.trim() ||
      note.risks.trim() ||
      (Array.isArray(note.tags) && note.tags.some((t) => typeof t === 'string' && t.trim().length > 0)),
  );
}

export function loadThesisNotes(): ThesisNotesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(THESIS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ThesisNotesMap) : {};
  } catch {
    return {};
  }
}

export function saveThesisNotes(map: ThesisNotesMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THESIS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function computePriceDistancePct(
  targetPrice: number | null,
  currentPrice: number | null,
): number | null {
  if (
    targetPrice === null ||
    currentPrice === null ||
    !Number.isFinite(targetPrice) ||
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0
  ) {
    return null;
  }
  return Math.round(((targetPrice - currentPrice) / currentPrice) * 1000) / 10;
}

export function generateThesisBasketCsv(
  peers: CompanyPeerData[],
  notes: ThesisNotesMap,
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>,
): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    const s = String(v).replace(/\r?\n/g, ' | ');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'Ticker',
    'Company',
    'Conviction',
    'Stance',
    'CMP (INR)',
    'Buy Zone (INR)',
    'Dist to Buy %',
    'Exit Target (INR)',
    'Upside to Exit %',
    'Guidance Hit Rate %',
    'Core Thesis',
    'Catalysts',
    'Key Risks',
    'Tags',
    'Last Updated',
  ];
  const lines = [header.map(esc).join(',')];
  for (const peer of peers) {
    const note = notes[peer.ticker] ?? createEmptyThesisNote(peer.ticker);
    const cmp = peer.latestPrice ?? peer.screener.topRatios.currentPrice;
    const cred = credibilityByTicker[peer.ticker];
    lines.push(
      [
        peer.ticker,
        peer.companyName,
        note.conviction,
        note.stance,
        cmp,
        note.targetBuyPrice,
        computePriceDistancePct(note.targetBuyPrice, cmp),
        note.targetExitPrice,
        computePriceDistancePct(note.targetExitPrice, cmp),
        cred?.hitRatePct ?? null,
        note.thesis,
        note.catalysts,
        note.risks,
        normalizeThesisTags(note.tags).join('; '),
        note.updatedAt ? note.updatedAt.slice(0, 10) : '',
      ]
        .map(esc)
        .join(','),
    );
  }
  return lines.join('\n');
}

export function getConvictionTone(level: ConvictionLevel): string {
  switch (level) {
    case 'High':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'Medium':
      return 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    case 'Low':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'Watchlist':
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700';
    default:
      return 'bg-transparent text-slate-400 dark:text-slate-500 border-transparent';
  }
}
