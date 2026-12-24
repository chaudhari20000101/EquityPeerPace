import type {
  GuidanceCredibilitySummary,
  GuidanceRevisionDirection,
} from '../../types/financial.ts';
import { formatMultiple, formatPercent } from '../../utils/formatters.ts';
import {
  formatHeatmapTooltip,
  formatOrdinalPercentile,
  type PeerHeatmapScores,
} from '../../utils/peerMatrixHeatmap.ts';

export function renderDirectionSymbol(dir: GuidanceRevisionDirection | null): {
  symbol: string;
  className: string;
} | null {
  if (dir === 'raised') return { symbol: '↑', className: 'text-emerald-700 dark:text-emerald-400' };
  if (dir === 'lowered') return { symbol: '↓', className: 'text-red-700 dark:text-red-400' };
  if (dir === 'reiterated') return { symbol: '→', className: 'text-slate-500 dark:text-slate-400' };
  if (dir === 'narrowed' || dir === 'widened') {
    return { symbol: '↔', className: 'text-blue-700 dark:text-blue-400' };
  }
  return null;
}

export function formatGuidedSalesText(
  salesRange: GuidanceCredibilitySummary['latestSalesGrowthRange'] | null | undefined,
): string {
  if (!salesRange) return '—';
  return Math.abs(salesRange.high - salesRange.low) > 0.05
    ? `${formatPercent(salesRange.low, 1, true)} – ${formatPercent(salesRange.high, 1, true)}`
    : formatPercent(salesRange.mid, 1, true);
}

export function getManagementStyleColor(
  style: GuidanceCredibilitySummary['managementStyle'] | undefined,
): string {
  if (style === 'Conservative') return 'text-emerald-700 dark:text-emerald-400';
  if (style === 'Accurate') return 'text-blue-700 dark:text-blue-400';
  if (style === 'Aggressive') return 'text-red-700 dark:text-red-400';
  return 'text-slate-600 dark:text-slate-400';
}

export function buildRoceRoeTitle(hm: PeerHeatmapScores | null): string | undefined {
  if (!hm || hm.roceRoeCombined == null) return undefined;
  const parts: string[] = [];
  if (hm.rocePct != null) parts.push(`ROCE: ${formatOrdinalPercentile(hm.rocePct)} pct`);
  if (hm.roePct != null) parts.push(`ROE: ${formatOrdinalPercentile(hm.roePct)} pct`);
  return parts.join(' · ');
}

export function buildForwardMultipleTooltip(params: {
  label: string;
  percentile: number | null | undefined;
  range: { low: number; high: number } | null | undefined;
  horizonLabel: string | null | undefined;
}): string | undefined {
  const { label, percentile, range, horizonLabel } = params;
  const rangeText = range
    ? `${horizonLabel ?? 'Fwd'}: ${formatMultiple(range.low, 1)}–${formatMultiple(range.high, 1)}`
    : undefined;
  if (percentile != null) {
    return [formatHeatmapTooltip(label, percentile, 'lower'), rangeText]
      .filter(Boolean)
      .join(' · ');
  }
  return rangeText;
}
