import type { CompanyPeerData } from '../types/financial.ts';
import { findRowByKeywords } from './valuation/tableHelpers.ts';

export type FundamentalCagrMetric = 'revenue' | 'pat';
export type FundamentalCagrSortMode = 'basket' | 'cagr3y_desc' | 'cagr5y_desc' | 'accel_desc';

export interface FundamentalCagrPeerEntry {
  ticker: string;
  companyName: string;
  metric: FundamentalCagrMetric;
  endYear: number | null;
  endYearLabel: string | null;
  endValueCr: number | null;
  startYear3y: number | null;
  startYearLabel3y: string | null;
  startValue3yCr: number | null;
  cagr3yPct: number | null;
  unavailableReason3y: string | null;
  startYear5y: number | null;
  startYearLabel5y: string | null;
  startValue5yCr: number | null;
  cagr5yPct: number | null;
  unavailableReason5y: string | null;
  /** 3Y CAGR minus 5Y CAGR in percentage points. Positive = accelerating growth. */
  accelDeltaPct: number | null;
}

export interface FundamentalCagrComparisonResult {
  metric: FundamentalCagrMetric;
  entries: FundamentalCagrPeerEntry[];
  median3yPct: number | null;
  median5yPct: number | null;
  valid3yCount: number;
  valid5yCount: number;
  hasAnyData: boolean;
}

interface AnnualValuePoint {
  year: number;
  label: string;
  value: number;
}

const METRIC_KEYWORDS: Record<FundamentalCagrMetric, string[]> = {
  revenue: ['sales', 'revenue', 'interest earned'],
  pat: ['net profit', 'profit after tax', 'pat'],
};

const METRIC_LABELS: Record<FundamentalCagrMetric, { short: string; full: string }> = {
  revenue: { short: 'Revenue', full: 'Revenue (Sales)' },
  pat: { short: 'PAT', full: 'Net Profit (PAT)' },
};

export function getFundamentalCagrMetricLabel(metric: FundamentalCagrMetric): {
  short: string;
  full: string;
} {
  return METRIC_LABELS[metric];
}

function parseFiscalYearColumn(rawCol: string): { year: number; label: string } | null {
  const cleaned = rawCol.trim().replace(/\s*\([^)]*\)$/, '').trim();
  if (!cleaned || /^ttm$/i.test(cleaned)) return null;
  const monthYearMatch = cleaned.match(/^[A-Za-z]{3,9}\s+(\d{4})$/);
  if (monthYearMatch) {
    return { year: Number(monthYearMatch[1]), label: cleaned };
  }
  const fyMatch = cleaned.match(/^FY\s*(\d{2}|\d{4})$/i);
  if (fyMatch) {
    const rawNum = Number(fyMatch[1]);
    const year = rawNum < 100 ? 2000 + rawNum : rawNum;
    return { year, label: `FY${String(year).slice(-2)}` };
  }
  const plainYear = cleaned.match(/^(\d{4})$/);
  if (plainYear) {
    return { year: Number(plainYear[1]), label: cleaned };
  }
  return null;
}

function computeCagrPct(startVal: number, endVal: number, years: number): number | null {
  if (
    !Number.isFinite(startVal) ||
    !Number.isFinite(endVal) ||
    !Number.isFinite(years) ||
    years <= 0 ||
    startVal <= 0 ||
    endVal <= 0
  ) {
    return null;
  }
  const cagr = (Math.pow(endVal / startVal, 1 / years) - 1) * 100;
  if (!Number.isFinite(cagr)) return null;
  return Math.round(cagr * 10) / 10;
}

function computeMedian(values: number[]): number | null {
  const clean = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (clean.length === 0) return null;
  const mid = Math.floor(clean.length / 2);
  const val = clean.length % 2 === 1 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
  return Math.round(val * 10) / 10;
}

function extractAnnualMetricSeries(
  peer: CompanyPeerData,
  metric: FundamentalCagrMetric,
): AnnualValuePoint[] {
  const pl = peer.screener?.profitLoss;
  if (!pl || !Array.isArray(pl.columns) || !Array.isArray(pl.rows)) return [];
  const row = findRowByKeywords(pl, METRIC_KEYWORDS[metric]);
  if (!row) return [];

  const byYear = new Map<number, AnnualValuePoint>();
  for (let i = 0; i < pl.columns.length; i++) {
    const parsed = parseFiscalYearColumn(pl.columns[i]);
    const val = row.values[i];
    if (!parsed || typeof val !== 'number' || !Number.isFinite(val)) continue;
    byYear.set(parsed.year, { year: parsed.year, label: parsed.label, value: val });
  }

  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
}

function evaluateHorizon(
  points: AnnualValuePoint[],
  horizonYears: 3 | 5,
  metric: FundamentalCagrMetric,
): {
  startYear: number | null;
  startYearLabel: string | null;
  startValue: number | null;
  cagrPct: number | null;
  unavailableReason: string | null;
} {
  const label = METRIC_LABELS[metric].short;
  if (points.length === 0) {
    return {
      startYear: null,
      startYearLabel: null,
      startValue: null,
      cagrPct: null,
      unavailableReason: `No annual ${label} data`,
    };
  }

  const latest = points[points.length - 1];
  const targetYear = latest.year - horizonYears;
  const exactStart = points.find((pt) => pt.year === targetYear);

  if (!exactStart) {
    return {
      startYear: null,
      startYearLabel: null,
      startValue: null,
      cagrPct: null,
      unavailableReason: `Needs FY${String(targetYear).slice(-2)} base (${points.length}Y available)`,
    };
  }

  if (exactStart.value <= 0) {
    return {
      startYear: exactStart.year,
      startYearLabel: exactStart.label,
      startValue: exactStart.value,
      cagrPct: null,
      unavailableReason: `Non-positive ${exactStart.label} ${label} (${exactStart.value.toFixed(1)})`,
    };
  }

  if (latest.value <= 0) {
    return {
      startYear: exactStart.year,
      startYearLabel: exactStart.label,
      startValue: exactStart.value,
      cagrPct: null,
      unavailableReason: `Non-positive ${latest.label} ${label} (${latest.value.toFixed(1)})`,
    };
  }

  const cagrPct = computeCagrPct(exactStart.value, latest.value, horizonYears);
  return {
    startYear: exactStart.year,
    startYearLabel: exactStart.label,
    startValue: exactStart.value,
    cagrPct,
    unavailableReason: cagrPct === null ? 'Invalid CAGR range' : null,
  };
}

export function computeFundamentalCagrComparison(
  peers: CompanyPeerData[],
  metric: FundamentalCagrMetric,
): FundamentalCagrComparisonResult {
  const entries: FundamentalCagrPeerEntry[] = peers.map((peer) => {
    const series = extractAnnualMetricSeries(peer, metric);
    const latest = series.length > 0 ? series[series.length - 1] : null;
    const h3 = evaluateHorizon(series, 3, metric);
    const h5 = evaluateHorizon(series, 5, metric);
    const accelDeltaPct =
      h3.cagrPct !== null && h5.cagrPct !== null
        ? Math.round((h3.cagrPct - h5.cagrPct) * 10) / 10
        : null;

    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      metric,
      endYear: latest?.year ?? null,
      endYearLabel: latest?.label ?? null,
      endValueCr: latest ? Math.round(latest.value * 100) / 100 : null,
      startYear3y: h3.startYear,
      startYearLabel3y: h3.startYearLabel,
      startValue3yCr: h3.startValue !== null ? Math.round(h3.startValue * 100) / 100 : null,
      cagr3yPct: h3.cagrPct,
      unavailableReason3y: h3.unavailableReason,
      startYear5y: h5.startYear,
      startYearLabel5y: h5.startYearLabel,
      startValue5yCr: h5.startValue !== null ? Math.round(h5.startValue * 100) / 100 : null,
      cagr5yPct: h5.cagrPct,
      unavailableReason5y: h5.unavailableReason,
      accelDeltaPct,
    };
  });

  const valid3y = entries
    .map((e) => e.cagr3yPct)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const valid5y = entries
    .map((e) => e.cagr5yPct)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  return {
    metric,
    entries,
    median3yPct: computeMedian(valid3y),
    median5yPct: computeMedian(valid5y),
    valid3yCount: valid3y.length,
    valid5yCount: valid5y.length,
    hasAnyData: valid3y.length > 0 || valid5y.length > 0,
  };
}

export function sortFundamentalCagrEntries(
  entries: FundamentalCagrPeerEntry[],
  sortMode: FundamentalCagrSortMode,
): FundamentalCagrPeerEntry[] {
  if (sortMode === 'basket') return entries;
  const key =
    sortMode === 'cagr3y_desc'
      ? 'cagr3yPct'
      : sortMode === 'cagr5y_desc'
        ? 'cagr5yPct'
        : 'accelDeltaPct';

  return [...entries].sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    if (va === null && vb === null) return a.ticker.localeCompare(b.ticker);
    if (va === null) return 1;
    if (vb === null) return -1;
    if (vb !== va) return vb - va;
    return a.ticker.localeCompare(b.ticker);
  });
}

function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? String(raw) : '';
  }
  const str = String(raw);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateFundamentalCagrCsv(
  entries: FundamentalCagrPeerEntry[],
  metric: FundamentalCagrMetric,
): string {
  const short = METRIC_LABELS[metric].short;
  const headers = [
    'Ticker',
    'Company',
    'Metric',
    'Latest FY',
    `Latest ${short} (INR Cr)`,
    '3Y Base FY',
    `3Y Base ${short} (INR Cr)`,
    `3Y ${short} CAGR (%)`,
    '5Y Base FY',
    `5Y Base ${short} (INR Cr)`,
    `5Y ${short} CAGR (%)`,
    '3Y vs 5Y Acceleration (pp)',
  ];
  const rows = entries.map((e) =>
    [
      escapeCsvCell(e.ticker),
      escapeCsvCell(e.companyName),
      escapeCsvCell(short),
      escapeCsvCell(e.endYearLabel ?? ''),
      escapeCsvCell(e.endValueCr),
      escapeCsvCell(e.startYearLabel3y ?? ''),
      escapeCsvCell(e.startValue3yCr),
      escapeCsvCell(e.cagr3yPct),
      escapeCsvCell(e.startYearLabel5y ?? ''),
      escapeCsvCell(e.startValue5yCr),
      escapeCsvCell(e.cagr5yPct),
      escapeCsvCell(e.accelDeltaPct),
    ].join(','),
  );
  return `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
}
