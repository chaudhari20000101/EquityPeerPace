import type {
  FundamentalCustomFilters,
  FundamentalScreenerFilter,
  FundamentalScreenerRow,
  FundamentalScreenerSort,
} from './fundamentalScreener.ts';
import {
  HIGH_ROCE_THRESHOLD,
  LARGE_CAP_THRESHOLD_CR,
  LOW_PE_THRESHOLD,
} from './fundamentalScreenerSelection.ts';
import {
  matchesScreenerThresholds,
  normalizeFilterThresholds,
} from './fundamentalScreenerMetrics.ts';

export interface FundamentalScreenerRangeInputs {
  minRoce: string;
  minRoe: string;
  maxPe: string;
  minMcap: string;
  minOpm: string;
  maxEvEbitda: string;
  minDivYield: string;
  minSalesCagr: string;
}

export type ScreenerRangeKey = keyof FundamentalScreenerRangeInputs;

export const EMPTY_SCREENER_RANGE_INPUTS: FundamentalScreenerRangeInputs = {
  minRoce: '',
  minRoe: '',
  maxPe: '',
  minMcap: '',
  minOpm: '',
  maxEvEbitda: '',
  minDivYield: '',
  minSalesCagr: '',
};

export interface ScreenerStrategyPreset {
  id: 'value' | 'quality' | 'growth' | 'dividend';
  label: string;
  description: string;
  sort: FundamentalScreenerSort;
  ranges: Partial<FundamentalScreenerRangeInputs>;
}

export const SCREENER_STRATEGY_PRESETS: ScreenerStrategyPreset[] = [
  {
    id: 'value',
    label: 'Value',
    description: 'P/E ≤ 20x, RoCE ≥ 12%, Div Yield ≥ 0.5%',
    sort: 'pe_asc',
    ranges: { maxPe: '20', minRoce: '12', minDivYield: '0.5' },
  },
  {
    id: 'quality',
    label: 'Quality',
    description: 'RoCE ≥ 20%, ROE ≥ 18%, MCap ≥ ₹5,000 Cr',
    sort: 'roce',
    ranges: { minRoce: '20', minRoe: '18', minMcap: '5000' },
  },
  {
    id: 'growth',
    label: 'Growth',
    description: 'RoCE ≥ 15%, 3Y Rev CAGR ≥ 15%, OPM ≥ 12%',
    sort: 'sales_cagr_3y',
    ranges: { minRoce: '15', minSalesCagr: '15', minOpm: '12' },
  },
  {
    id: 'dividend',
    label: 'Dividend',
    description: 'Div Yield ≥ 2%, P/E ≤ 25x, MCap ≥ ₹1,000 Cr',
    sort: 'div_yield',
    ranges: { minDivYield: '2', maxPe: '25', minMcap: '1000' },
  },
];

const RANGE_KEYS: ScreenerRangeKey[] = [
  'minRoce',
  'minRoe',
  'maxPe',
  'minMcap',
  'minOpm',
  'maxEvEbitda',
  'minDivYield',
  'minSalesCagr',
];

export function matchesStrategyPreset(
  inputs: FundamentalScreenerRangeInputs,
  preset: ScreenerStrategyPreset,
): boolean {
  return RANGE_KEYS.every((key) => {
    const expected = preset.ranges[key] ?? '';
    return inputs[key].trim() === expected;
  });
}

export interface ZeroMatchFilterTip {
  id: string;
  label: string;
  reason: string;
  kind: 'summary_gap' | 'range' | 'industry' | 'filter' | 'search';
  rangeKey?: ScreenerRangeKey;
  matchCountIfRemoved: number;
}

const RANGE_META: Array<{
  key: ScreenerRangeKey;
  customKey: keyof FundamentalCustomFilters;
  label: (v: number) => string;
  rowValue: (r: FundamentalScreenerRow) => number | null;
  statementDerived?: boolean;
}> = [
  { key: 'minRoce', customKey: 'minRoce', label: (v) => `RoCE ≥ ${v}%`, rowValue: (r) => r.rocePct },
  { key: 'minRoe', customKey: 'minRoe', label: (v) => `ROE ≥ ${v}%`, rowValue: (r) => r.roePct },
  { key: 'maxPe', customKey: 'maxPe', label: (v) => `P/E ≤ ${v}x`, rowValue: (r) => r.stockPE },
  { key: 'minMcap', customKey: 'minMcapCr', label: (v) => `MCap ≥ ₹${v.toLocaleString('en-IN')} Cr`, rowValue: (r) => r.marketCapCr },
  { key: 'minOpm', customKey: 'minOpm', label: (v) => `OPM ≥ ${v}%`, rowValue: (r) => r.opmPct, statementDerived: true },
  { key: 'maxEvEbitda', customKey: 'maxEvEbitda', label: (v) => `EV/EBITDA ≤ ${v}x`, rowValue: (r) => r.evToEbitda, statementDerived: true },
  { key: 'minDivYield', customKey: 'minDivYield', label: (v) => `Div Yield ≥ ${v}%`, rowValue: (r) => r.dividendYieldPct },
  { key: 'minSalesCagr', customKey: 'minSalesCagr3Y', label: (v) => `3Y Rev CAGR ≥ ${v}%`, rowValue: (r) => r.salesCagr3Y, statementDerived: true },
];

function countMatches(
  rows: readonly FundamentalScreenerRow[],
  filter: FundamentalScreenerFilter,
  search: string,
  custom: FundamentalCustomFilters,
): number {
  const query = search.trim().toLowerCase();
  const thresholds = normalizeFilterThresholds(custom);
  let count = 0;
  for (const row of rows) {
    if (filter === 'has_guidance' && !row.hasGuidance) continue;
    if (filter === 'high_roce' && (row.rocePct === null || row.rocePct < HIGH_ROCE_THRESHOLD)) continue;
    if (filter === 'low_pe' && (row.stockPE === null || row.stockPE <= 0 || row.stockPE > LOW_PE_THRESHOLD)) continue;
    if (filter === 'large_cap' && (row.marketCapCr === null || row.marketCapCr < LARGE_CAP_THRESHOLD_CR)) continue;
    if (filter === 'in_notes' && !row.hasNote) continue;
    if (!matchesScreenerThresholds(row, thresholds)) continue;
    if (query) {
      const ok =
        row.ticker.toLowerCase().includes(query) ||
        row.companyName.toLowerCase().includes(query) ||
        (row.industry ? row.industry.toLowerCase().includes(query) : false);
      if (!ok) continue;
    }
    count += 1;
  }
  return count;
}

export function diagnoseZeroMatchFilters(
  allRows: readonly FundamentalScreenerRow[],
  options: {
    filter: FundamentalScreenerFilter;
    search: string;
    custom: FundamentalCustomFilters;
  },
): ZeroMatchFilterTip[] {
  if (allRows.length === 0) return [];
  const tips: ZeroMatchFilterTip[] = [];
  const { filter, search, custom } = options;

  for (const meta of RANGE_META) {
    const val = custom[meta.customKey];
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;
    const withoutThis: FundamentalCustomFilters = { ...custom, [meta.customKey]: null };
    const matchCountIfRemoved = countMatches(allRows, filter, search, withoutThis);
    const populatedCount = allRows.reduce((acc, r) => (meta.rowValue(r) !== null ? acc + 1 : acc), 0);

    if (meta.statementDerived && populatedCount === 0) {
      tips.push({
        id: `range-${meta.key}`,
        label: meta.label(val),
        reason: 'Needs full financial statements (open stocks in Peer Study or import Screener HTML to populate).',
        kind: 'summary_gap',
        rangeKey: meta.key,
        matchCountIfRemoved,
      });
    } else if (meta.statementDerived && populatedCount < allRows.length) {
      tips.push({
        id: `range-${meta.key}`,
        label: meta.label(val),
        reason: `Only ${populatedCount} of ${allRows.length.toLocaleString('en-IN')} loaded stocks include full statements for this metric.`,
        kind: 'summary_gap',
        rangeKey: meta.key,
        matchCountIfRemoved,
      });
    } else {
      tips.push({
        id: `range-${meta.key}`,
        label: meta.label(val),
        reason:
          matchCountIfRemoved > 0
            ? `Removing this unlocks ${matchCountIfRemoved.toLocaleString('en-IN')} match${matchCountIfRemoved === 1 ? '' : 'es'}.`
            : 'Tight threshold combined with other active filters.',
        kind: 'range',
        rangeKey: meta.key,
        matchCountIfRemoved,
      });
    }
  }

  if (custom.industry) {
    const matchCountIfRemoved = countMatches(allRows, filter, search, {
      ...custom,
      industry: undefined,
    });
    tips.push({
      id: 'industry',
      label: `Sector: ${custom.industry}`,
      reason:
        matchCountIfRemoved > 0
          ? `Broadening to all sectors unlocks ${matchCountIfRemoved.toLocaleString('en-IN')} match${matchCountIfRemoved === 1 ? '' : 'es'}.`
          : 'Try broadening sector alongside range filters.',
      kind: 'industry',
      matchCountIfRemoved,
    });
  }

  if (filter !== 'all') {
    const matchCountIfRemoved = countMatches(allRows, 'all', search, custom);
    const labelMap: Record<FundamentalScreenerFilter, string> = {
      all: 'All stocks',
      has_guidance: 'Has guidance',
      high_roce: `RoCE ≥ ${HIGH_ROCE_THRESHOLD}%`,
      low_pe: `P/E ≤ ${LOW_PE_THRESHOLD}x`,
      large_cap: `MCap ≥ ₹${(LARGE_CAP_THRESHOLD_CR / 1000).toFixed(0)}k Cr`,
      in_notes: 'In Notes',
    };
    tips.push({
      id: 'quick-filter',
      label: labelMap[filter],
      reason:
        matchCountIfRemoved > 0
          ? `Switching to All stocks unlocks ${matchCountIfRemoved.toLocaleString('en-IN')} match${matchCountIfRemoved === 1 ? '' : 'es'}.`
          : 'Quick filter combined with active ranges excludes all rows.',
      kind: 'filter',
      matchCountIfRemoved,
    });
  }

  if (search.trim()) {
    const matchCountIfRemoved = countMatches(allRows, filter, '', custom);
    tips.push({
      id: 'search',
      label: `Search: "${search.trim()}"`,
      reason:
        matchCountIfRemoved > 0
          ? `Clearing search unlocks ${matchCountIfRemoved.toLocaleString('en-IN')} match${matchCountIfRemoved === 1 ? '' : 'es'}.`
          : 'No matching ticker, company, or industry with current filters.',
      kind: 'search',
      matchCountIfRemoved,
    });
  }

  return tips.sort((a, b) => {
    if (a.kind === 'summary_gap' && b.kind !== 'summary_gap') return -1;
    if (b.kind === 'summary_gap' && a.kind !== 'summary_gap') return 1;
    return b.matchCountIfRemoved - a.matchCountIfRemoved;
  });
}
