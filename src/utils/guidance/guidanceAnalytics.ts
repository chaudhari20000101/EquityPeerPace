import type {
  CompanyPeerData,
  GuidanceHeatmapCell,
  GuidanceHeatmapMetricRow,
  GuidanceHeatmapQuarterSummary,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceReliabilityHeatmapData,
  HeatmapQuarterStatus,
  ManagementGuidance,
  ReliabilityTier,
} from '../../types/financial.ts';
import { parsePeriodEndMs } from '../valuation.ts';
import {
  ALL_GUIDANCE_METRICS,
  CORE_GUIDANCE_METRICS,
  GUIDANCE_METRIC_META,
} from './guidanceMeta.ts';
import { evaluateEntryPromiseVsDelivery } from './guidanceEvaluation.ts';

function formatShortQuarterLabel(quarterLabel: string): string {
  const m = quarterLabel.trim().match(/^([A-Za-z]{3})\s+(\d{4})/);
  if (m) return `${m[1]} '${m[2].slice(-2)}`;
  return quarterLabel.trim();
}

export function computeGuidanceReliabilityHeatmap(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): GuidanceReliabilityHeatmapData {
  const datedQuarters: { label: string; endMs: number; endDate: string }[] = [];
  for (const col of peer.screener.quarters.columns) {
    const ms = parsePeriodEndMs(col);
    if (ms === null) continue;
    datedQuarters.push({
      label: col.trim(),
      endMs: ms,
      endDate: new Date(ms).toISOString().slice(0, 10),
    });
  }
  const last4 = datedQuarters.slice(-4);

  const allEntries = Array.isArray(guidance?.entries) ? guidance.entries : [];
  const quarterlyEntries = allEntries.filter((e) => e.frequency === 'quarterly');
  const maxMatchDiffMs = 20 * 24 * 60 * 60 * 1000;

  const activeHeatmapMetrics: GuidanceMetric[] = [...CORE_GUIDANCE_METRICS];
  for (const metric of ALL_GUIDANCE_METRICS) {
    if (activeHeatmapMetrics.includes(metric)) continue;
    if (quarterlyEntries.some((e) => e.metric === metric)) {
      activeHeatmapMetrics.push(metric);
    }
  }

  let totalEvaluated = 0;
  let totalInRange = 0;
  let totalBeat = 0;
  let totalMissed = 0;

  const quarterBuckets = last4.map((q) => ({
    quarterLabel: q.label,
    shortLabel: formatShortQuarterLabel(q.label),
    quarterEndDate: q.endDate,
    evaluatedCount: 0,
    inRangeCount: 0,
    beatCount: 0,
    missedCount: 0,
    pendingCount: 0,
  }));

  const rows: GuidanceHeatmapMetricRow[] = activeHeatmapMetrics.map((metric) => {
    const label = GUIDANCE_METRIC_META[metric].label;
    let rowEvaluated = 0;
    let rowInRange = 0;
    let rowBeat = 0;
    let rowMissed = 0;

    const cells: GuidanceHeatmapCell[] = last4.map((q, qIdx) => {
      let matchedEntry: GuidancePeriodEntry | null = null;
      let bestDiff = Infinity;
      for (const entry of quarterlyEntries) {
        if (entry.metric !== metric) continue;
        const entryMs = Date.parse(`${entry.periodEndDate}T00:00:00Z`);
        if (!Number.isFinite(entryMs)) continue;
        const diff = Math.abs(entryMs - q.endMs);
        if (diff <= maxMatchDiffMs && diff <= bestDiff) {
          bestDiff = diff;
          matchedEntry = entry;
        }
      }

      if (!matchedEntry) {
        return {
          metric,
          quarterLabel: q.label,
          quarterEndDate: q.endDate,
          status: 'untracked',
          entryId: null,
          valueType: null,
          guidedRange: null,
          resolvedRange: null,
          actual: null,
          variancePct: null,
        };
      }

      const evalRes = evaluateEntryPromiseVsDelivery(peer, matchedEntry, allEntries);
      const bucket = quarterBuckets[qIdx];

      if (evalRes.verdict === 'in_range') {
        rowEvaluated++;
        rowInRange++;
        totalEvaluated++;
        totalInRange++;
        bucket.evaluatedCount++;
        bucket.inRangeCount++;
      } else if (evalRes.verdict === 'beat') {
        rowEvaluated++;
        rowBeat++;
        totalEvaluated++;
        totalBeat++;
        bucket.evaluatedCount++;
        bucket.beatCount++;
      } else if (evalRes.verdict === 'missed') {
        rowEvaluated++;
        rowMissed++;
        totalEvaluated++;
        totalMissed++;
        bucket.evaluatedCount++;
        bucket.missedCount++;
      } else {
        bucket.pendingCount++;
      }

      return {
        metric,
        quarterLabel: q.label,
        quarterEndDate: q.endDate,
        status: evalRes.verdict,
        entryId: matchedEntry.id,
        valueType: matchedEntry.valueType,
        guidanceBasis: matchedEntry.guidanceBasis ?? 'direct',
        ...(matchedEntry.currentRange.rawPhrase
          ? { rawPhrase: matchedEntry.currentRange.rawPhrase }
          : {}),
        guidedRange: matchedEntry.currentRange,
        resolvedRange: evalRes.resolvedRange,
        actual: evalRes.actual,
        variancePct: evalRes.variancePct,
      };
    });

    return {
      metric,
      label,
      cells,
      evaluatedCount: rowEvaluated,
      inRangeCount: rowInRange,
      beatCount: rowBeat,
      missedCount: rowMissed,
    };
  });

  const quarters: GuidanceHeatmapQuarterSummary[] = quarterBuckets.map((b) => {
    let status: HeatmapQuarterStatus = 'untracked';
    if (b.evaluatedCount > 0) {
      if (b.missedCount === b.evaluatedCount) {
        status = 'missed';
      } else if (b.missedCount > 0) {
        status = 'mixed';
      } else if (b.beatCount > b.inRangeCount) {
        status = 'beat';
      } else {
        status = 'in_range';
      }
    } else if (b.pendingCount > 0) {
      status = 'pending';
    }

    return {
      quarterLabel: b.quarterLabel,
      shortLabel: b.shortLabel,
      quarterEndDate: b.quarterEndDate,
      status,
      evaluatedCount: b.evaluatedCount,
      inRangeCount: b.inRangeCount,
      beatCount: b.beatCount,
      missedCount: b.missedCount,
    };
  });

  const strictInRangePct =
    totalEvaluated > 0 ? Math.round((totalInRange / totalEvaluated) * 100) : null;
  const withinOrBeatPct =
    totalEvaluated > 0 ? Math.round(((totalInRange + totalBeat) / totalEvaluated) * 100) : null;

  let reliabilityTier: ReliabilityTier = 'Unrated';
  if (withinOrBeatPct !== null) {
    if (withinOrBeatPct >= 75) reliabilityTier = 'High';
    else if (withinOrBeatPct >= 50) reliabilityTier = 'Moderate';
    else reliabilityTier = 'Low';
  }

  return {
    quarters,
    rows,
    evaluatedCount: totalEvaluated,
    inRangeCount: totalInRange,
    beatCount: totalBeat,
    missedCount: totalMissed,
    strictInRangePct,
    withinOrBeatPct,
    reliabilityTier,
  };
}

export {
  computeGuidanceDriftSeries,
  buildCrossPeerGuidanceScorecard,
} from './guidanceScorecard.ts';
