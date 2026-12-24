import type { FundamentalScreenerFilter, FundamentalScreenerRow } from './fundamentalScreener.ts';

export const HIGH_ROCE_THRESHOLD = 15;
export const LOW_PE_THRESHOLD = 25;
export const LARGE_CAP_THRESHOLD_CR = 10000;
export const FUNDAMENTAL_PAGE_SIZE = 50;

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
