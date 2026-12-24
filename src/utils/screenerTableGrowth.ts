import type { FinancialRow, FinancialTable } from '../types/financial.ts';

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
    if (isTtm) return null;
    return colIdx - 1;
  }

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
