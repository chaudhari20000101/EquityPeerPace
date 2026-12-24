import type { CompanyPeerData } from '../types/financial.ts';
import { hasThesisContent, type ThesisNotesMap } from './researchThesis.ts';
import {
  countFilterThresholds,
  extractScreenerExtendedMetrics,
  matchesScreenerThresholds,
  normalizeFilterThresholds,
} from './fundamentalScreenerMetrics.ts';

export type FundamentalScreenerFilter =
  | 'all'
  | 'has_guidance'
  | 'high_roce'
  | 'low_pe'
  | 'large_cap'
  | 'in_notes';

export type FundamentalScreenerSort =
  | 'mcap'
  | 'roce'
  | 'roe'
  | 'opm'
  | 'sales_cagr_3y'
  | 'pat_cagr_3y'
  | 'pe_asc'
  | 'ev_ebitda_asc'
  | 'div_yield'
  | 'day_change'
  | 'ticker';

import {
  FUNDAMENTAL_PAGE_SIZE,
  HIGH_ROCE_THRESHOLD,
  LARGE_CAP_THRESHOLD_CR,
  LOW_PE_THRESHOLD,
  areAllPageRowsSelected,
  buildDefaultBasketName,
  paginateFundamentalRows,
  togglePageSelection,
  toggleSelectedTicker,
} from './fundamentalScreenerSelection.ts';

export {
  FUNDAMENTAL_PAGE_SIZE,
  HIGH_ROCE_THRESHOLD,
  LARGE_CAP_THRESHOLD_CR,
  LOW_PE_THRESHOLD,
  areAllPageRowsSelected,
  buildDefaultBasketName,
  paginateFundamentalRows,
  togglePageSelection,
  toggleSelectedTicker,
};

export interface FundamentalScreenerRow {
  ticker: string;
  companyName: string;
  industry: string | null;
  cmp: number | null;
  dayChangePct: number | null;
  marketCapCr: number | null;
  stockPE: number | null;
  evToEbitda: number | null;
  dividendYieldPct: number | null;
  rocePct: number | null;
  roePct: number | null;
  opmPct: number | null;
  salesCagr3Y: number | null;
  patCagr3Y: number | null;
  hasGuidance: boolean;
  hasNote: boolean;
}

export interface FundamentalScreenerSummary {
  totalStocks: number;
  highRoceCount: number;
  lowPeCount: number;
  largeCapCount: number;
  withGuidanceCount: number;
  inNotesCount: number;
}

function toFiniteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function buildFundamentalScreenerRows(
  cachedPeersByTicker: Record<string, CompanyPeerData>,
  options: {
    guidedTickers?: Set<string>;
    notes?: ThesisNotesMap;
  } = {},
): FundamentalScreenerRow[] {
  const guided = options.guidedTickers ?? new Set<string>();
  const notes = options.notes ?? {};

  const rows: FundamentalScreenerRow[] = [];
  for (const peer of Object.values(cachedPeersByTicker)) {
    if (!peer || !peer.ticker) continue;
    const ratios = peer.screener?.topRatios;
    const cmp = toFiniteOrNull(peer.latestPrice) ?? toFiniteOrNull(ratios?.currentPrice);
    const note = notes[peer.ticker];
    const ext = extractScreenerExtendedMetrics(peer);
    rows.push({
      ticker: peer.ticker,
      companyName: peer.companyName || peer.ticker,
      industry: peer.screener?.basicIndustry?.trim() || null,
      cmp,
      dayChangePct: toFiniteOrNull(peer.dayChangePct),
      marketCapCr: toFiniteOrNull(ratios?.marketCapCr),
      stockPE: toFiniteOrNull(ratios?.stockPE),
      evToEbitda: ext.evToEbitda,
      dividendYieldPct: ext.dividendYieldPct,
      rocePct: toFiniteOrNull(ratios?.rocePct),
      roePct: toFiniteOrNull(ratios?.roePct),
      opmPct: ext.opmPct,
      salesCagr3Y: ext.salesCagr3Y,
      patCagr3Y: ext.patCagr3Y,
      hasGuidance: guided.has(peer.ticker),
      hasNote: Boolean(note && hasThesisContent(note)),
    });
  }
  return rows;
}

export function computeFundamentalScreenerSummary(
  rows: FundamentalScreenerRow[],
): FundamentalScreenerSummary {
  let highRoceCount = 0;
  let lowPeCount = 0;
  let largeCapCount = 0;
  let withGuidanceCount = 0;
  let inNotesCount = 0;

  for (const row of rows) {
    if (row.rocePct !== null && row.rocePct >= HIGH_ROCE_THRESHOLD) highRoceCount += 1;
    if (row.stockPE !== null && row.stockPE > 0 && row.stockPE <= LOW_PE_THRESHOLD) lowPeCount += 1;
    if (row.marketCapCr !== null && row.marketCapCr >= LARGE_CAP_THRESHOLD_CR) largeCapCount += 1;
    if (row.hasGuidance) withGuidanceCount += 1;
    if (row.hasNote) inNotesCount += 1;
  }

  return {
    totalStocks: rows.length,
    highRoceCount,
    lowPeCount,
    largeCapCount,
    withGuidanceCount,
    inNotesCount,
  };
}

export interface FundamentalCustomFilters {
  industry?: string;
  minRoce?: number | null;
  minRoe?: number | null;
  maxPe?: number | null;
  minMcapCr?: number | null;
  minOpm?: number | null;
  maxEvEbitda?: number | null;
  minDivYield?: number | null;
  minSalesCagr3Y?: number | null;
}

export interface FundamentalIndustryOption {
  industry: string;
  count: number;
}

export function buildFundamentalIndustryOptions(
  rows: FundamentalScreenerRow[],
): FundamentalIndustryOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.industry) continue;
    counts.set(row.industry, (counts.get(row.industry) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([industry, count]) => ({ industry, count }))
    .sort((a, b) => a.industry.localeCompare(b.industry));
}

export function parseOptionalFilterNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function countActiveCustomFilters(custom?: FundamentalCustomFilters): number {
  return countFilterThresholds(normalizeFilterThresholds(custom));
}

function compareNullableNumber(
  a: number | null,
  b: number | null,
  direction: 'asc' | 'desc',
): number {
  const aValid = a !== null && Number.isFinite(a);
  const bValid = b !== null && Number.isFinite(b);
  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return direction === 'asc' ? a - b : b - a;
}

export function filterAndSortFundamentalScreenerRows(
  rows: FundamentalScreenerRow[],
  options: {
    filter: FundamentalScreenerFilter;
    sort: FundamentalScreenerSort;
    search?: string;
    custom?: FundamentalCustomFilters;
  },
): FundamentalScreenerRow[] {
  const query = (options.search ?? '').trim().toLowerCase();
  const thresholds = normalizeFilterThresholds(options.custom);

  const filtered = rows.filter((row) => {
    switch (options.filter) {
      case 'has_guidance':
        if (!row.hasGuidance) return false;
        break;
      case 'high_roce':
        if (row.rocePct === null || row.rocePct < HIGH_ROCE_THRESHOLD) return false;
        break;
      case 'low_pe':
        if (row.stockPE === null || row.stockPE <= 0 || row.stockPE > LOW_PE_THRESHOLD) return false;
        break;
      case 'large_cap':
        if (row.marketCapCr === null || row.marketCapCr < LARGE_CAP_THRESHOLD_CR) return false;
        break;
      case 'in_notes':
        if (!row.hasNote) return false;
        break;
      case 'all':
      default:
        break;
    }

    if (!matchesScreenerThresholds(row, thresholds)) return false;

    if (!query) return true;
    return (
      row.ticker.toLowerCase().includes(query) ||
      row.companyName.toLowerCase().includes(query) ||
      (row.industry ? row.industry.toLowerCase().includes(query) : false)
    );
  });

  return [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (options.sort) {
      case 'mcap':
        cmp = compareNullableNumber(a.marketCapCr, b.marketCapCr, 'desc');
        break;
      case 'roce':
        cmp = compareNullableNumber(a.rocePct, b.rocePct, 'desc');
        break;
      case 'roe':
        cmp = compareNullableNumber(a.roePct, b.roePct, 'desc');
        break;
      case 'opm':
        cmp = compareNullableNumber(a.opmPct, b.opmPct, 'desc');
        break;
      case 'sales_cagr_3y':
        cmp = compareNullableNumber(a.salesCagr3Y, b.salesCagr3Y, 'desc');
        break;
      case 'pat_cagr_3y':
        cmp = compareNullableNumber(a.patCagr3Y, b.patCagr3Y, 'desc');
        break;
      case 'pe_asc': {
        const aPos = a.stockPE !== null && a.stockPE > 0 ? a.stockPE : null;
        const bPos = b.stockPE !== null && b.stockPE > 0 ? b.stockPE : null;
        cmp = compareNullableNumber(aPos, bPos, 'asc');
        break;
      }
      case 'ev_ebitda_asc': {
        const aPos = a.evToEbitda !== null && a.evToEbitda > 0 ? a.evToEbitda : null;
        const bPos = b.evToEbitda !== null && b.evToEbitda > 0 ? b.evToEbitda : null;
        cmp = compareNullableNumber(aPos, bPos, 'asc');
        break;
      }
      case 'div_yield':
        cmp = compareNullableNumber(a.dividendYieldPct, b.dividendYieldPct, 'desc');
        break;
      case 'day_change':
        cmp = compareNullableNumber(a.dayChangePct, b.dayChangePct, 'desc');
        break;
      case 'ticker':
      default:
        cmp = a.ticker.localeCompare(b.ticker);
        break;
    }
    return cmp !== 0 ? cmp : a.ticker.localeCompare(b.ticker);
  });
}
