import type {
  CompanyPeerData,
  FinancialRow,
  FinancialTable,
  GuidanceCredibilitySummary,
} from '../types/financial.ts';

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
  updatedAt: string;
}

export type ThesisNotesMap = Record<string, StockThesisNote>;

export const THESIS_STORAGE_KEY = 'equitypeerpace.thesis.v1';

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
      note.risks.trim(),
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

// ---------------------------------------------------------------------------
// 2. Screener Tables YoY / QoQ Growth Calculation
// ---------------------------------------------------------------------------

export type StatementDisplayMode = 'abs' | 'yoy' | 'qoq';

export interface GrowthCellResult {
  text: string;
  numeric: number | null;
  isPointDelta: boolean;
  compareLabel: string | null;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function parseQuarterMonthYear(label: string): { monthIdx: number; year: number } | null {
  const m = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})$/i.exec(
    label.trim(),
  );
  if (!m) return null;
  const monthIdx = MONTH_INDEX[m[1].toLowerCase()];
  const year = Number.parseInt(m[2], 10);
  if (monthIdx === undefined || !Number.isFinite(year)) return null;
  return { monthIdx, year };
}

/**
 * Finds the baseline column index for YoY or QoQ comparison.
 * - For quarterly tables: YoY matches the exact same month 1 year earlier (falls back to colIdx - 4).
 * - For annual tables: YoY matches colIdx - 1 (skipping TTM -> compares TTM to prior full FY).
 * - For QoQ / Sequential: matches colIdx - 1 (skipping TTM).
 */
export function findComparisonColumnIndex(
  columns: string[],
  colIdx: number,
  mode: 'yoy' | 'qoq',
  isQuarterlyTable: boolean,
): number | null {
  if (colIdx <= 0 || colIdx >= columns.length) return null;
  const colLabel = columns[colIdx].trim();
  const isTtm = colLabel.toUpperCase() === 'TTM';

  if (mode === 'qoq') {
    if (isTtm) return null; // Sequential QoQ doesn't apply cleanly to TTM
    return colIdx - 1;
  }

  // YoY mode
  if (isQuarterlyTable) {
    const parsed = parseQuarterMonthYear(colLabel);
    if (parsed) {
      for (let i = colIdx - 1; i >= 0; i--) {
        const candidate = parseQuarterMonthYear(columns[i]);
        if (candidate && candidate.monthIdx === parsed.monthIdx && candidate.year === parsed.year - 1) {
          return i;
        }
      }
      return null;
    }
    return colIdx >= 4 ? colIdx - 4 : null;
  }

  // Annual tables: TTM vs previous reported FY, or year vs prior year
  return colIdx - 1;
}

export function computeScreenerGrowthCell(
  row: FinancialRow,
  columns: string[],
  colIdx: number,
  mode: 'yoy' | 'qoq',
  isQuarterlyTable: boolean,
): GrowthCellResult {
  const baseIdx = findComparisonColumnIndex(columns, colIdx, mode, isQuarterlyTable);
  if (baseIdx === null) {
    return { text: '—', numeric: null, isPointDelta: false, compareLabel: null };
  }

  const curr = row.values[colIdx];
  const prev = row.values[baseIdx];
  const compareLabel = columns[baseIdx];

  if (curr === null || prev === null || !Number.isFinite(curr) || !Number.isFinite(prev)) {
    return { text: '—', numeric: null, isPointDelta: false, compareLabel };
  }

  const isPctRow = row.isPercent || row.label.includes('%');
  if (isPctRow) {
    const delta = Math.round((curr - prev) * 10) / 10;
    const sign = delta > 0 ? '+' : '';
    return {
      text: `${sign}${delta.toFixed(1)} pp`,
      numeric: delta,
      isPointDelta: true,
      compareLabel,
    };
  }

  if (Math.abs(prev) < 1e-6) {
    return { text: 'NM', numeric: null, isPointDelta: false, compareLabel };
  }

  const pct = Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
  if (!Number.isFinite(pct) || Math.abs(pct) > 9999) {
    return { text: 'NM', numeric: null, isPointDelta: false, compareLabel };
  }
  const sign = pct > 0 ? '+' : '';
  return {
    text: `${sign}${pct.toFixed(1)}%`,
    numeric: pct,
    isPointDelta: false,
    compareLabel,
  };
}

export function generateScreenerTableCsv(
  table: FinancialTable,
  mode: StatementDisplayMode,
  isQuarterlyTable: boolean,
): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Particulars', ...table.columns];
  const lines = [header.map(esc).join(',')];
  for (const row of table.rows) {
    const vals = table.columns.map((_, cIdx) => {
      if (mode === 'abs') return row.rawValues[cIdx] ?? '';
      return computeScreenerGrowthCell(row, table.columns, cIdx, mode, isQuarterlyTable).text;
    });
    lines.push([row.label, ...vals].map(esc).join(','));
  }
  return lines.join('\n');
}
