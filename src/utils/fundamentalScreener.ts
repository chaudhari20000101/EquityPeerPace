import type { CompanyPeerData } from '../types/financial.ts';
import { hasThesisContent, type ThesisNotesMap } from './researchThesis.ts';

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
  | 'pe_asc'
  | 'day_change'
  | 'ticker';

export const HIGH_ROCE_THRESHOLD = 15;
export const LOW_PE_THRESHOLD = 25;
export const LARGE_CAP_THRESHOLD_CR = 10000;
export const FUNDAMENTAL_PAGE_SIZE = 50;

export interface FundamentalScreenerRow {
  ticker: string;
  companyName: string;
  industry: string | null;
  cmp: number | null;
  dayChangePct: number | null;
  marketCapCr: number | null;
  stockPE: number | null;
  rocePct: number | null;
  roePct: number | null;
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
    rows.push({
      ticker: peer.ticker,
      companyName: peer.companyName || peer.ticker,
      industry: peer.screener?.basicIndustry?.trim() || null,
      cmp,
      dayChangePct: toFiniteOrNull(peer.dayChangePct),
      marketCapCr: toFiniteOrNull(ratios?.marketCapCr),
      stockPE: toFiniteOrNull(ratios?.stockPE),
      rocePct: toFiniteOrNull(ratios?.rocePct),
      roePct: toFiniteOrNull(ratios?.roePct),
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
  if (!custom) return 0;
  let count = 0;
  if (custom.industry && custom.industry.trim()) count += 1;
  if (custom.minRoce !== null && custom.minRoce !== undefined && Number.isFinite(custom.minRoce)) {
    count += 1;
  }
  if (custom.minRoe !== null && custom.minRoe !== undefined && Number.isFinite(custom.minRoe)) {
    count += 1;
  }
  if (custom.maxPe !== null && custom.maxPe !== undefined && Number.isFinite(custom.maxPe)) {
    count += 1;
  }
  if (
    custom.minMcapCr !== null &&
    custom.minMcapCr !== undefined &&
    Number.isFinite(custom.minMcapCr)
  ) {
    count += 1;
  }
  return count;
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
  const custom = options.custom;
  const industryFilter = custom?.industry?.trim() || '';
  const minRoce =
    custom?.minRoce !== null && custom?.minRoce !== undefined && Number.isFinite(custom.minRoce)
      ? custom.minRoce
      : null;
  const minRoe =
    custom?.minRoe !== null && custom?.minRoe !== undefined && Number.isFinite(custom.minRoe)
      ? custom.minRoe
      : null;
  const maxPe =
    custom?.maxPe !== null && custom?.maxPe !== undefined && Number.isFinite(custom.maxPe)
      ? custom.maxPe
      : null;
  const minMcapCr =
    custom?.minMcapCr !== null &&
    custom?.minMcapCr !== undefined &&
    Number.isFinite(custom.minMcapCr)
      ? custom.minMcapCr
      : null;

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

    if (industryFilter && row.industry !== industryFilter) return false;
    if (minRoce !== null && (row.rocePct === null || row.rocePct < minRoce)) return false;
    if (minRoe !== null && (row.roePct === null || row.roePct < minRoe)) return false;
    if (maxPe !== null && (row.stockPE === null || row.stockPE <= 0 || row.stockPE > maxPe)) {
      return false;
    }
    if (minMcapCr !== null && (row.marketCapCr === null || row.marketCapCr < minMcapCr)) {
      return false;
    }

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
      case 'pe_asc': {
        const aPos = a.stockPE !== null && a.stockPE > 0 ? a.stockPE : null;
        const bPos = b.stockPE !== null && b.stockPE > 0 ? b.stockPE : null;
        cmp = compareNullableNumber(aPos, bPos, 'asc');
        break;
      }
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

export function paginateFundamentalRows(
  rows: FundamentalScreenerRow[],
  page: number,
  pageSize = FUNDAMENTAL_PAGE_SIZE,
): {
  items: FundamentalScreenerRow[];
  currentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(rows.length / safeSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (currentPage - 1) * safeSize;
  const endIndex = Math.min(rows.length, startIndex + safeSize);
  return {
    items: rows.slice(startIndex, endIndex),
    currentPage,
    totalPages,
    startIndex,
    endIndex,
  };
}

export function toggleSelectedTicker(selected: Set<string>, ticker: string): Set<string> {
  const next = new Set(selected);
  if (next.has(ticker)) {
    next.delete(ticker);
  } else {
    next.add(ticker);
  }
  return next;
}

export function areAllPageRowsSelected(
  selected: Set<string>,
  pageRows: Pick<FundamentalScreenerRow, 'ticker'>[],
): boolean {
  if (pageRows.length === 0) return false;
  return pageRows.every((row) => selected.has(row.ticker));
}

export function togglePageSelection(
  selected: Set<string>,
  pageRows: Pick<FundamentalScreenerRow, 'ticker'>[],
): Set<string> {
  if (pageRows.length === 0) return new Set(selected);
  const next = new Set(selected);
  const allSelected = areAllPageRowsSelected(selected, pageRows);
  for (const row of pageRows) {
    if (allSelected) {
      next.delete(row.ticker);
    } else {
      next.add(row.ticker);
    }
  }
  return next;
}

export function buildDefaultBasketName(
  filter: FundamentalScreenerFilter,
  count: number,
  search?: string,
  industry?: string,
): string {
  const trimmed = (search ?? '').trim();
  if (trimmed) {
    return `${trimmed.slice(0, 32)} Screen (${count})`;
  }
  const cleanIndustry = (industry ?? '').trim();
  if (cleanIndustry) {
    return `${cleanIndustry.slice(0, 32)} (${count})`;
  }
  switch (filter) {
    case 'has_guidance':
      return `Guided Stocks (${count})`;
    case 'high_roce':
      return `High RoCE ≥${HIGH_ROCE_THRESHOLD}% (${count})`;
    case 'low_pe':
      return `Value P/E ≤${LOW_PE_THRESHOLD}x (${count})`;
    case 'large_cap':
      return `Large Cap (${count})`;
    case 'in_notes':
      return `Research Notes (${count})`;
    case 'all':
    default:
      return `Custom Screen (${count})`;
  }
}
