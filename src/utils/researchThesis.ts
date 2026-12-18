import { jsPDF } from 'jspdf';
import type {
  CompanyPeerData,
  FinancialRow,
  FinancialTable,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { computeAnnualCagrPct, computePeerScenarioRow } from './valuationScenarios.ts';
import { computeTrailingEvEbitda, getLatestTtmBaseline } from './valuation.ts';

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

export function exportStockResearchMemoPdf(params: {
  peer: CompanyPeerData;
  note: StockThesisNote;
  guidance: ManagementGuidance | null;
  credibility: GuidanceCredibilitySummary | null;
}): void {
  const { peer, note, guidance, credibility } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  const maxW = pageW - margin * 2;
  let y = 46;

  const ensureSpace = (needed: number) => {
    if (y + needed > 790) {
      doc.addPage();
      y = 46;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(`${peer.companyName} (${peer.ticker})`, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const updatedStr = note.updatedAt
    ? `Thesis updated ${note.updatedAt.slice(0, 10)}`
    : 'Generated from EquityPeerPace';
  doc.text(
    `Research Memo · Stance: ${note.stance} · Conviction: ${note.conviction} · ${updatedStr}`,
    margin,
    y,
  );
  y += 18;

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageW - margin, y);
  y += 18;

  // Fundamental Snapshot Grid
  const cmp = peer.latestPrice ?? peer.screener.topRatios.currentPrice;
  const r = peer.screener.topRatios;
  const baseline = getLatestTtmBaseline(peer);
  const evEbitda = computeTrailingEvEbitda(peer);
  const salesCagr = computeAnnualCagrPct(peer, ['sales', 'revenue'], 3);
  const patCagr = computeAnnualCagrPct(peer, ['net profit'], 3);

  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y - 6, maxW, 66, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y - 6, maxW, 66);

  const items: Array<[string, string]> = [
    ['CMP', cmp !== null ? `Rs ${Math.round(cmp).toLocaleString('en-IN')}` : '-'],
    ['Market Cap', r.marketCapCr !== null ? `Rs ${Math.round(r.marketCapCr).toLocaleString('en-IN')} Cr` : '-'],
    ['TTM P/E', r.stockPE !== null ? `${r.stockPE.toFixed(1)}x` : '-'],
    ['EV/EBITDA', evEbitda !== null ? `${evEbitda.toFixed(1)}x` : '-'],
    ['TTM Sales', baseline.sales !== null ? `Rs ${Math.round(baseline.sales).toLocaleString('en-IN')} Cr` : '-'],
    ['TTM OPM', baseline.opmPct !== null ? `${baseline.opmPct.toFixed(1)}%` : '-'],
    ['ROCE / ROE', `${r.rocePct !== null ? `${r.rocePct.toFixed(1)}%` : '-'} / ${r.roePct !== null ? `${r.roePct.toFixed(1)}%` : '-'}`],
    ['3Y Sales / PAT CAGR', `${salesCagr !== null ? `${salesCagr}%` : '-'} / ${patCagr !== null ? `${patCagr}%` : '-'}`],
  ];

  const colW = maxW / 4;
  items.forEach(([label, val], idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const ix = margin + col * colW + 10;
    const iy = y + 10 + row * 28;
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), ix, iy);
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, ix, iy + 12);
  });
  y += 80;

  // Price Targets & Scenario Summary
  const buyDist = computePriceDistancePct(note.targetBuyPrice, cmp);
  const exitDist = computePriceDistancePct(note.targetExitPrice, cmp);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Valuation Targets & Scenario Range', margin, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const buyText =
    note.targetBuyPrice !== null
      ? `Buy Zone: Rs ${note.targetBuyPrice.toLocaleString('en-IN')}${buyDist !== null ? ` (${buyDist >= 0 ? '+' : ''}${buyDist}% vs CMP)` : ''}`
      : 'Buy Zone: Not set';
  const exitText =
    note.targetExitPrice !== null
      ? `Exit Target: Rs ${note.targetExitPrice.toLocaleString('en-IN')}${exitDist !== null ? ` (${exitDist >= 0 ? '+' : ''}${exitDist}% vs CMP)` : ''}`
      : 'Exit Target: Not set';
  doc.text(`${buyText}   |   ${exitText}`, margin, y);
  y += 14;

  const scenario = computePeerScenarioRow({
    peer,
    peerIndex: 0,
    guidance,
    mode: 'pe',
  });
  if (scenario) {
    doc.text(
      `Forward P/E (${scenario.horizonLabel}, ${scenario.source}): Bear Rs ${scenario.bear.impliedPrice} (${scenario.bear.upsidePct}%)  ·  Base Rs ${scenario.base.impliedPrice} (${scenario.base.upsidePct}%)  ·  Bull Rs ${scenario.bull.impliedPrice} (${scenario.bull.upsidePct}%)`,
      margin,
      y,
      { maxWidth: maxW },
    );
    y += 16;
  }

  if (credibility) {
    doc.text(
      `Management Guidance Credibility: Hit Rate ${credibility.hitRatePct !== null ? `${credibility.hitRatePct}%` : 'Unrated'} · Beat ${credibility.beatCount} / In-Range ${credibility.inRangeCount} / Miss ${credibility.missedCount} · Style: ${credibility.managementStyle}`,
      margin,
      y,
      { maxWidth: maxW },
    );
    y += 20;
  } else {
    y += 10;
  }

  const writeSection = (heading: string, body: string) => {
    ensureSpace(64);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(heading, margin, y);
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const content = body.trim() || 'No notes recorded yet.';
    const lines = doc.splitTextToSize(content, maxW) as string[];
    for (const line of lines) {
      ensureSpace(16);
      doc.text(line, margin, y);
      y += 13;
    }
    y += 12;
  };

  writeSection('Core Investment Thesis', note.thesis);
  writeSection('Key Catalysts & Upcoming Triggers', note.catalysts);
  writeSection('Key Risks & Monitorables', note.risks);

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'EquityPeerPace · Personal local-first equity research memo (not investment advice).',
    margin,
    812,
  );

  doc.save(`equitypeerpace-memo-${peer.ticker.toLowerCase()}.pdf`);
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
