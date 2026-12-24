import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { computePeerForwardValuation } from './guidance.ts';
import { computeTrailingEvEbitda, getLatestTtmBaseline } from './valuation.ts';

import {
  HEATMAP_METRICS,
  type HeatmapCellStyle,
  type HeatmapDirection,
  type HeatmapMetricKey,
  type PeerHeatmapScores,
} from './peerMatrixHeatmapConfig.ts';

export {
  HEATMAP_LEGEND_STEPS,
  HEATMAP_METRICS,
  type HeatmapCellStyle,
  type HeatmapDirection,
  type HeatmapMetricKey,
  type HeatmapMetricMeta,
  type HeatmapTier,
  type PeerHeatmapScores,
} from './peerMatrixHeatmapConfig.ts';

/**
 * Computes mid-rank percentile scores (0..100) for a single metric across a basket.
 * - Fewer than 2 valid values -> all null (no comparative ranking).
 * - All valid values equal -> 50 for every valid entry (neutral midpoint).
 * - Ties receive the exact same mid-rank percentile.
 */
export function computeMetricPercentiles(
  entries: ReadonlyArray<{ ticker: string; value: number | null }>,
  direction: HeatmapDirection,
  positiveOnly = false
): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  const valid: Array<{ ticker: string; value: number }> = [];

  for (const entry of entries) {
    result[entry.ticker] = null;
    if (
      entry.value != null &&
      Number.isFinite(entry.value) &&
      (!positiveOnly || entry.value > 0)
    ) {
      valid.push({ ticker: entry.ticker, value: entry.value });
    }
  }

  const n = valid.length;
  if (n < 2) {
    return result;
  }

  let minVal = valid[0].value;
  let maxVal = valid[0].value;
  for (let i = 1; i < n; i++) {
    if (valid[i].value < minVal) minVal = valid[i].value;
    if (valid[i].value > maxVal) maxVal = valid[i].value;
  }

  if (Math.abs(maxVal - minVal) < 1e-12) {
    for (const item of valid) {
      result[item.ticker] = 50;
    }
    return result;
  }

  for (const item of valid) {
    let worseCount = 0;
    let equalCount = 0;
    for (const other of valid) {
      if (Math.abs(other.value - item.value) < 1e-12) {
        equalCount++;
      } else if (direction === 'higher' ? other.value < item.value : other.value > item.value) {
        worseCount++;
      }
    }
    const rawPct = ((worseCount + 0.5 * (equalCount - 1)) / (n - 1)) * 100;
    result[item.ticker] = Math.round(Math.max(0, Math.min(100, rawPct)) * 10) / 10;
  }

  return result;
}

/**
 * Computes basket-wide percentile ranks for every heatmap-enabled column
 * in the Side-by-Side Peer Matrix.
 */
export function computePeerMatrixHeatmap(
  peers: ReadonlyArray<CompanyPeerData>,
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>,
  guidanceByTicker: Record<string, ManagementGuidance> = {}
): Record<string, PeerHeatmapScores> {
  const extracted = peers.map((peer) => {
    const baseline = getLatestTtmBaseline(peer);
    const cred = credibilityByTicker[peer.ticker];
    const guid = guidanceByTicker[peer.ticker] ?? null;
    const fwd = guid
      ? computePeerForwardValuation(peer, guid)
      : {
          trailingEvEbitda: computeTrailingEvEbitda(peer),
          forwardPe: null,
          forwardEvEbitda: null,
        };
    const r = peer.screener.topRatios;
    const metCount = (cred?.beatCount ?? 0) + (cred?.inRangeCount ?? 0);
    const credibilityHitRate =
      cred && cred.evaluatedCount > 0 ? (metCount / cred.evaluatedCount) * 100 : null;

    return {
      ticker: peer.ticker,
      marketCapCr: r.marketCapCr,
      stockPE: r.stockPE,
      trailingEvEbitda: fwd.trailingEvEbitda,
      forwardPE: fwd.forwardPe?.mid ?? null,
      forwardEvEbitda: fwd.forwardEvEbitda?.mid ?? null,
      ttmSales: baseline.sales,
      ttmOpmPct: baseline.opmPct,
      ttmPat: baseline.netProfit,
      rocePct: r.rocePct,
      roePct: r.roePct,
      guidedSalesMid: cred?.latestSalesGrowthRange?.mid ?? null,
      credibilityHitRate,
    };
  });

  const metricKeys = Object.keys(HEATMAP_METRICS) as HeatmapMetricKey[];
  const byMetric = {} as Record<HeatmapMetricKey, Record<string, number | null>>;

  for (const key of metricKeys) {
    const meta = HEATMAP_METRICS[key];
    byMetric[key] = computeMetricPercentiles(
      extracted.map((row) => ({ ticker: row.ticker, value: row[key] })),
      meta.direction,
      Boolean(meta.positiveOnly)
    );
  }

  const scoresByTicker: Record<string, PeerHeatmapScores> = {};
  for (const peer of peers) {
    const t = peer.ticker;
    const roceScore = byMetric.rocePct[t] ?? null;
    const roeScore = byMetric.roePct[t] ?? null;
    let roceRoeCombined: number | null = null;
    if (roceScore != null && roeScore != null) {
      roceRoeCombined = Math.round(((roceScore + roeScore) / 2) * 10) / 10;
    } else if (roceScore != null) {
      roceRoeCombined = roceScore;
    } else if (roeScore != null) {
      roceRoeCombined = roeScore;
    }

    scoresByTicker[t] = {
      marketCapCr: byMetric.marketCapCr[t] ?? null,
      stockPE: byMetric.stockPE[t] ?? null,
      trailingEvEbitda: byMetric.trailingEvEbitda[t] ?? null,
      forwardPE: byMetric.forwardPE[t] ?? null,
      forwardEvEbitda: byMetric.forwardEvEbitda[t] ?? null,
      ttmSales: byMetric.ttmSales[t] ?? null,
      ttmOpmPct: byMetric.ttmOpmPct[t] ?? null,
      ttmPat: byMetric.ttmPat[t] ?? null,
      rocePct: roceScore,
      roePct: roeScore,
      roceRoeCombined,
      guidedSalesMid: byMetric.guidedSalesMid[t] ?? null,
      credibilityHitRate: byMetric.credibilityHitRate[t] ?? null,
    };
  }

  return scoresByTicker;
}

/**
 * Maps a 0..100 percentile rank to one of 5 accessible light/dark Tailwind tiers.
 */
export function getHeatmapCellStyle(percentile: number | null): HeatmapCellStyle | null {
  if (percentile == null || !Number.isFinite(percentile)) {
    return null;
  }

  if (percentile >= 80) {
    return {
      tier: 5,
      label: 'Top quintile',
      className:
        'bg-emerald-100/90 dark:bg-emerald-900/45 text-emerald-950 dark:text-emerald-100 font-semibold',
    };
  }
  if (percentile >= 60) {
    return {
      tier: 4,
      label: 'Above median',
      className:
        'bg-emerald-50/90 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200',
    };
  }
  if (percentile >= 40) {
    return {
      tier: 3,
      label: 'Middle',
      className:
        'bg-amber-50/85 dark:bg-amber-950/35 text-amber-950 dark:text-amber-200',
    };
  }
  if (percentile >= 20) {
    return {
      tier: 2,
      label: 'Below median',
      className:
        'bg-rose-50/90 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200',
    };
  }
  return {
    tier: 1,
    label: 'Bottom quintile',
    className:
      'bg-rose-100/90 dark:bg-rose-900/45 text-rose-950 dark:text-rose-100 font-semibold',
  };
}

export function formatOrdinalPercentile(percentile: number): string {
  const rounded = Math.round(percentile);
  const mod100 = rounded % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rounded}th`;
  const mod10 = rounded % 10;
  if (mod10 === 1) return `${rounded}st`;
  if (mod10 === 2) return `${rounded}nd`;
  if (mod10 === 3) return `${rounded}rd`;
  return `${rounded}th`;
}

export function formatHeatmapTooltip(
  metricLabel: string,
  percentile: number | null,
  direction: HeatmapDirection = 'higher'
): string | undefined {
  if (percentile == null) return undefined;
  const suffix =
    direction === 'lower'
      ? ' (lower is cheaper)'
      : '';
  return `${metricLabel}: ${formatOrdinalPercentile(percentile)} percentile in basket${suffix}`;
}
