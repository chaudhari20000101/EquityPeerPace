import type { MarketIndustrySortKey, SortDirection } from '../../utils/screenerMarketFilter.ts';

export type MinMarketCapFilter = 0 | 500 | 1000 | 5000;

export interface SelectedPeerChip {
  ticker: string;
  name: string;
  industryName?: string;
}

export interface SaveMarketPeerListPayload {
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  openStudyAfterSave: boolean;
}

export const INDUSTRY_SORT_OPTIONS: {
  id: string;
  label: string;
  key: MarketIndustrySortKey;
  dir: SortDirection;
}[] = [
  { id: 'name-asc', label: 'Name (A–Z)', key: 'name', dir: 'asc' },
  { id: 'mcap-desc', label: 'Total MCap ↓', key: 'totalMarketCapCr', dir: 'desc' },
  { id: 'count-desc', label: 'Companies ↓', key: 'companyCount', dir: 'desc' },
  { id: 'roce-desc', label: 'ROCE % ↓', key: 'rocePct', dir: 'desc' },
  { id: 'sales-desc', label: 'Sales Gr % ↓', key: 'salesGrowthPct', dir: 'desc' },
  { id: 'pe-asc', label: 'Median P/E ↑', key: 'medianPe', dir: 'asc' },
  { id: 'ret1y-desc', label: '1Y Return ↓', key: 'return1yPct', dir: 'desc' },
];

export function formatCrCompact(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

export function formatNum(val: number | null, decimals = 1): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)}%`;
}
