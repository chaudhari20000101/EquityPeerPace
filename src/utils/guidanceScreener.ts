import type {
  GuidanceRevisionDirection,
  ManagementStyle,
} from '../types/financial.ts';

export type GuidanceScreenerFilter =
  | 'all'
  | 'raised'
  | 'high_hit'
  | 'raised_and_high'
  | 'conservative'
  | 'lowered';

export type GuidanceScreenerSort =
  | 'raised_first'
  | 'hit_rate'
  | 'evaluated'
  | 'mcap'
  | 'updated'
  | 'ticker';

export interface GuidanceScreenerRow {
  ticker: string;
  companyName: string;
  cmp: number | null;
  marketCapCr: number | null;
  evaluatedCount: number;
  beatCount: number;
  inRangeCount: number;
  missedCount: number;
  hitRatePct: number | null;
  managementStyle: ManagementStyle;
  netRevisionTrend: 'raised' | 'lowered' | 'steady' | 'none';
  latestSalesDirection: GuidanceRevisionDirection | null;
  latestSalesGrowthLow: number | null;
  latestSalesGrowthHigh: number | null;
  aiFetchedAt: string | null;
  entryCount: number;
}

export interface GuidanceScreenerSummary {
  totalGuided: number;
  raisedCount: number;
  highHitCount: number;
  raisedAndHighCount: number;
}

export const HIGH_HIT_RATE_THRESHOLD = 75;
export const HIGH_HIT_MIN_EVALUATED = 2;

export function isGuidanceRaised(row: GuidanceScreenerRow): boolean {
  return row.netRevisionTrend === 'raised' || row.latestSalesDirection === 'raised';
}

export function isHighHitRate(row: GuidanceScreenerRow): boolean {
  return (
    row.hitRatePct !== null &&
    row.hitRatePct >= HIGH_HIT_RATE_THRESHOLD &&
    row.evaluatedCount >= HIGH_HIT_MIN_EVALUATED
  );
}

export function computeGuidanceScreenerSummary(
  rows: GuidanceScreenerRow[],
): GuidanceScreenerSummary {
  let raisedCount = 0;
  let highHitCount = 0;
  let raisedAndHighCount = 0;

  for (const row of rows) {
    const raised = isGuidanceRaised(row);
    const high = isHighHitRate(row);
    if (raised) raisedCount++;
    if (high) highHitCount++;
    if (raised && high) raisedAndHighCount++;
  }

  return {
    totalGuided: rows.length,
    raisedCount,
    highHitCount,
    raisedAndHighCount,
  };
}

export function filterAndSortGuidanceScreenerRows(
  rows: GuidanceScreenerRow[],
  options: {
    filter: GuidanceScreenerFilter;
    sort: GuidanceScreenerSort;
    search: string;
  },
): GuidanceScreenerRow[] {
  const q = options.search.trim().toLowerCase();

  const filtered = rows.filter((row) => {
    if (options.filter === 'raised' && !isGuidanceRaised(row)) return false;
    if (options.filter === 'high_hit' && !isHighHitRate(row)) return false;
    if (options.filter === 'raised_and_high' && !(isGuidanceRaised(row) && isHighHitRate(row))) {
      return false;
    }
    if (options.filter === 'conservative' && row.managementStyle !== 'Conservative') return false;
    if (
      options.filter === 'lowered' &&
      row.netRevisionTrend !== 'lowered' &&
      row.latestSalesDirection !== 'lowered'
    ) {
      return false;
    }

    if (q) {
      const hay = `${row.ticker} ${row.companyName} ${row.managementStyle}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sort) {
      case 'raised_first': {
        const ra = isGuidanceRaised(a) ? 1 : 0;
        const rb = isGuidanceRaised(b) ? 1 : 0;
        if (rb !== ra) return rb - ra;
        const ha = a.hitRatePct ?? -1;
        const hb = b.hitRatePct ?? -1;
        if (hb !== ha) return hb - ha;
        return a.ticker.localeCompare(b.ticker);
      }
      case 'hit_rate': {
        const ha = a.hitRatePct ?? -1;
        const hb = b.hitRatePct ?? -1;
        if (hb !== ha) return hb - ha;
        if (b.evaluatedCount !== a.evaluatedCount) return b.evaluatedCount - a.evaluatedCount;
        return a.ticker.localeCompare(b.ticker);
      }
      case 'evaluated':
        if (b.evaluatedCount !== a.evaluatedCount) return b.evaluatedCount - a.evaluatedCount;
        return a.ticker.localeCompare(b.ticker);
      case 'mcap': {
        const ma = a.marketCapCr ?? -1;
        const mb = b.marketCapCr ?? -1;
        if (mb !== ma) return mb - ma;
        return a.ticker.localeCompare(b.ticker);
      }
      case 'updated': {
        const ta = a.aiFetchedAt ?? '';
        const tb = b.aiFetchedAt ?? '';
        if (tb !== ta) return tb.localeCompare(ta);
        return a.ticker.localeCompare(b.ticker);
      }
      case 'ticker':
      default:
        return a.ticker.localeCompare(b.ticker);
    }
  });

  return sorted;
}
