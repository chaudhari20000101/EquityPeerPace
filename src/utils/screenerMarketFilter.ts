import type {
  ScreenerMarketCompany,
  ScreenerMarketIndustry,
} from '../types/financial.ts';

export type MarketCompanyColumnKey =
  | 'name'
  | 'cmp'
  | 'pe'
  | 'marketCapCr'
  | 'salesQtrCr'
  | 'qtrSalesVarPct'
  | 'npQtrCr'
  | 'qtrProfitVarPct'
  | 'rocePct';

export type MarketNumericColumnKey = Exclude<MarketCompanyColumnKey, 'name'>;

export type SortDirection = 'asc' | 'desc';

export interface MarketCompanySort {
  column: MarketCompanyColumnKey;
  direction: SortDirection;
}

export interface NumericRangeInput {
  min?: string;
  max?: string;
}

export interface MarketCompanyFilters {
  query: string;
  nseOnly: boolean;
  minMcapPreset: 0 | 500 | 1000 | 5000;
  ranges: Partial<Record<MarketNumericColumnKey, NumericRangeInput>>;
}

export type MarketIndustrySortKey =
  | 'name'
  | 'totalMarketCapCr'
  | 'companyCount'
  | 'medianPe'
  | 'rocePct'
  | 'salesGrowthPct'
  | 'return1yPct';

export const MARKET_NUMERIC_COLUMNS: {
  key: MarketNumericColumnKey;
  label: string;
  shortLabel: string;
  unitSuffix?: string;
}[] = [
  { key: 'cmp', label: 'CMP (₹)', shortLabel: 'CMP', unitSuffix: '' },
  { key: 'pe', label: 'P/E', shortLabel: 'P/E', unitSuffix: '' },
  { key: 'marketCapCr', label: 'MCap (Cr)', shortLabel: 'MCap', unitSuffix: ' Cr' },
  { key: 'salesQtrCr', label: 'Sales Qtr', shortLabel: 'Sales Qtr', unitSuffix: ' Cr' },
  { key: 'qtrSalesVarPct', label: 'Sales %', shortLabel: 'Sales %', unitSuffix: '%' },
  { key: 'npQtrCr', label: 'NP Qtr', shortLabel: 'NP Qtr', unitSuffix: ' Cr' },
  { key: 'qtrProfitVarPct', label: 'Profit %', shortLabel: 'Profit %', unitSuffix: '%' },
  { key: 'rocePct', label: 'ROCE %', shortLabel: 'ROCE %', unitSuffix: '%' },
];

export function parseFilterBound(raw: string | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function getNextCompanySort(
  current: MarketCompanySort | null,
  column: MarketCompanyColumnKey,
): MarketCompanySort | null {
  if (!current || current.column !== column) {
    // Text column defaults to A-Z; numeric columns default to highest-first
    return {
      column,
      direction: column === 'name' ? 'asc' : 'desc',
    };
  }
  const initialDir: SortDirection = column === 'name' ? 'asc' : 'desc';
  if (current.direction === initialDir) {
    return {
      column,
      direction: initialDir === 'asc' ? 'desc' : 'asc',
    };
  }
  // Third click resets back to default order
  return null;
}

export function hasActiveRangeFilter(range: NumericRangeInput | undefined): boolean {
  if (!range) return false;
  return parseFilterBound(range.min) !== null || parseFilterBound(range.max) !== null;
}

export function getActiveRangeFilterChips(
  ranges: MarketCompanyFilters['ranges'],
): { key: MarketNumericColumnKey; label: string }[] {
  const chips: { key: MarketNumericColumnKey; label: string }[] = [];
  for (const col of MARKET_NUMERIC_COLUMNS) {
    const range = ranges[col.key];
    const min = parseFilterBound(range?.min);
    const max = parseFilterBound(range?.max);
    if (min === null && max === null) continue;
    const suffix = col.unitSuffix ?? '';
    let desc: string;
    if (min !== null && max !== null) {
      desc = `${col.shortLabel}: ${min}–${max}${suffix}`;
    } else if (min !== null) {
      desc = `${col.shortLabel} ≥ ${min}${suffix}`;
    } else {
      desc = `${col.shortLabel} ≤ ${max}${suffix}`;
    }
    chips.push({ key: col.key, label: desc });
  }
  return chips;
}

export function filterAndSortMarketCompanies(
  companies: ScreenerMarketCompany[],
  filters: MarketCompanyFilters,
  sort: MarketCompanySort | null,
): ScreenerMarketCompany[] {
  const q = filters.query.trim().toLowerCase();

  // Pre-parse all active numeric bounds once per pass
  const parsedBounds: {
    key: MarketNumericColumnKey;
    min: number | null;
    max: number | null;
  }[] = [];

  for (const col of MARKET_NUMERIC_COLUMNS) {
    const range = filters.ranges[col.key];
    const min = parseFilterBound(range?.min);
    const max = parseFilterBound(range?.max);
    if (min !== null || max !== null) {
      parsedBounds.push({ key: col.key, min, max });
    }
  }

  const filtered = companies.filter((company) => {
    if (filters.nseOnly && company.isBseNumericCode) return false;

    if (
      filters.minMcapPreset > 0 &&
      (company.marketCapCr === null || company.marketCapCr < filters.minMcapPreset)
    ) {
      return false;
    }

    if (q) {
      const matchesName = company.name.toLowerCase().includes(q);
      const matchesTicker = company.ticker.toLowerCase().includes(q);
      if (!matchesName && !matchesTicker) return false;
    }

    for (const bound of parsedBounds) {
      const val = company[bound.key];
      if (val === null || !Number.isFinite(val)) return false;
      if (bound.min !== null && val < bound.min) return false;
      if (bound.max !== null && val > bound.max) return false;
    }

    return true;
  });

  if (!sort) return filtered;

  const dirMultiplier = sort.direction === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    if (sort.column === 'name') {
      const cmp = a.name.localeCompare(b.name, 'en-IN', { sensitivity: 'base' });
      return cmp * dirMultiplier;
    }

    const va = a[sort.column];
    const vb = b[sort.column];
    const aMissing = va === null || !Number.isFinite(va);
    const bMissing = vb === null || !Number.isFinite(vb);

    // Always push missing / null metrics to the bottom regardless of sort direction
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;

    if (va === vb) {
      return a.name.localeCompare(b.name, 'en-IN', { sensitivity: 'base' });
    }
    return (va - vb) * dirMultiplier;
  });
}

export function filterAndSortMarketIndustries(
  industries: ScreenerMarketIndustry[],
  searchQuery: string,
  sortKey: MarketIndustrySortKey,
  direction: SortDirection,
): ScreenerMarketIndustry[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? industries.filter((ind) => ind.name.toLowerCase().includes(q))
    : industries;

  const mult = direction === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    if (sortKey === 'name') {
      return a.name.localeCompare(b.name, 'en-IN', { sensitivity: 'base' }) * mult;
    }
    const va = a[sortKey];
    const vb = b[sortKey];
    const aMissing = va === null || !Number.isFinite(va);
    const bMissing = vb === null || !Number.isFinite(vb);
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    if (va === vb) return a.name.localeCompare(b.name, 'en-IN', { sensitivity: 'base' });
    return (va - vb) * mult;
  });
}
