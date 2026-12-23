import type {
  CompanyPeerData,
  CrossPeerScorecardMetricCell,
  CrossPeerScorecardRow,
  GuidanceDriftMetricDetail,
  GuidanceDriftMetricSummary,
  GuidanceDriftQuarterPoint,
  GuidanceDriftSeriesData,
  GuidanceMetric,
  GuidanceVerdict,
  ManagementGuidance,
} from '../../types/financial.ts';
import {
  ALL_GUIDANCE_METRICS,
  GUIDANCE_METRIC_META,
  ROUND1,
} from './guidanceMeta.ts';
import {
  computeGuidanceCredibility,
  evaluateEntryPromiseVsDelivery,
} from './guidanceEvaluation.ts';
import { computeGuidanceReliabilityHeatmap } from './guidanceAnalytics.ts';

export function computeGuidanceDriftSeries(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): GuidanceDriftSeriesData {
  const heatmap = computeGuidanceReliabilityHeatmap(peer, guidance);
  const activeMetrics: GuidanceMetric[] = heatmap.rows.map((r) => r.metric);

  const points: GuidanceDriftQuarterPoint[] = heatmap.quarters.map((q, qIdx) => {
    const point: GuidanceDriftQuarterPoint = {
      quarterLabel: q.quarterLabel,
      shortLabel: q.shortLabel,
      quarterEndDate: q.quarterEndDate,
      sales: null,
      opm: null,
      ebitda: null,
      net_profit: null,
      eps: null,
      capex: null,
      gross_npa: null,
      net_npa: null,
      inventory_days: null,
      borrowings: null,
      details: {},
    };

    for (const row of heatmap.rows) {
      const cell = row.cells[qIdx];
      if (!cell || cell.entryId === null || cell.actual === null || !cell.resolvedRange) {
        continue;
      }
      const mid = cell.resolvedRange.mid;
      const driftPct =
        mid !== 0 ? ROUND1(((cell.actual - mid) / Math.abs(mid)) * 100) : null;

      point[row.metric] = driftPct;
      const detail: GuidanceDriftMetricDetail = {
        metric: row.metric,
        entryId: cell.entryId,
        valueType: cell.valueType ?? 'absolute_cr',
        ...(cell.guidanceBasis ? { guidanceBasis: cell.guidanceBasis } : {}),
        ...(cell.rawPhrase ? { rawPhrase: cell.rawPhrase } : {}),
        guidedLow: cell.resolvedRange.low,
        guidedMid: mid,
        guidedHigh: cell.resolvedRange.high,
        actual: cell.actual,
        driftPct,
        verdict: cell.status === 'untracked' ? 'pending' : cell.status,
      };
      point.details[row.metric] = detail;
    }

    return point;
  });

  const allDrifts: number[] = [];
  const summaries = {} as Record<GuidanceMetric, GuidanceDriftMetricSummary>;

  for (const metric of ALL_GUIDANCE_METRICS) {
    const cfg = GUIDANCE_METRIC_META[metric];
    const metricDrifts = points
      .map((pt) => pt[metric])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    allDrifts.push(...metricDrifts);

    const avgDriftPct =
      metricDrifts.length > 0
        ? ROUND1(metricDrifts.reduce((sum, v) => sum + v, 0) / metricDrifts.length)
        : null;

    let bias: GuidanceDriftMetricSummary['bias'] = 'Unrated';
    if (avgDriftPct !== null) {
      if (cfg.lowerIsBetter) {
        if (avgDriftPct < -1.0) bias = 'Conservative';
        else if (avgDriftPct > 1.0) bias = 'Aggressive';
        else bias = 'Aligned';
      } else {
        if (avgDriftPct > 1.0) bias = 'Conservative';
        else if (avgDriftPct < -1.0) bias = 'Aggressive';
        else bias = 'Aligned';
      }
    }

    summaries[metric] = {
      metric,
      label: cfg.label,
      shortLabel: cfg.shortLabel,
      color: cfg.color,
      evaluatedQuarters: metricDrifts.length,
      avgDriftPct,
      bias,
    };
  }

  const overallAvgDriftPct =
    allDrifts.length > 0
      ? ROUND1(allDrifts.reduce((sum, v) => sum + v, 0) / allDrifts.length)
      : null;

  return {
    points,
    summaries,
    activeMetrics,
    totalEvaluatedPoints: allDrifts.length,
    overallAvgDriftPct,
  };
}

const SCORECARD_CORE_METRICS = ['sales', 'opm', 'ebitda', 'net_profit', 'eps'] as const;

export function buildCrossPeerGuidanceScorecard(
  peers: CompanyPeerData[],
  guidanceByTicker: Record<string, ManagementGuidance>,
): CrossPeerScorecardRow[] {
  return peers.map((peer) => {
    const guidance = guidanceByTicker[peer.ticker] ?? null;
    const cred = computeGuidanceCredibility(peer, guidance);
    const heatmap = computeGuidanceReliabilityHeatmap(peer, guidance);
    const drift = computeGuidanceDriftSeries(peer, guidance);

    const allEntries = Array.isArray(guidance?.entries)
      ? [...guidance.entries].sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))
      : [];

    const metricVerdicts: CrossPeerScorecardRow['metricVerdicts'] = {};

    for (const metric of SCORECARD_CORE_METRICS) {
      const metricEntries = allEntries.filter((e) => e.metric === metric);
      if (metricEntries.length === 0) continue;

      let evaluated = 0;
      let hits = 0;
      let missed = 0;
      let latestVerdict: GuidanceVerdict = 'pending';
      let latestEntryId: string | null = null;
      let latestPeriodLabel: string | null = null;

      for (const entry of metricEntries) {
        const res = evaluateEntryPromiseVsDelivery(peer, entry, allEntries);
        if (res.verdict === 'beat' || res.verdict === 'in_range') {
          evaluated++;
          hits++;
          latestVerdict = res.verdict;
          latestEntryId = entry.id;
          latestPeriodLabel = entry.periodLabel;
        } else if (res.verdict === 'missed') {
          evaluated++;
          missed++;
          latestVerdict = 'missed';
          latestEntryId = entry.id;
          latestPeriodLabel = entry.periodLabel;
        } else if (latestEntryId === null) {
          latestEntryId = entry.id;
          latestPeriodLabel = entry.periodLabel;
        }
      }

      const cell: CrossPeerScorecardMetricCell = {
        evaluated,
        hits,
        missed,
        latestVerdict,
        latestEntryId,
        latestPeriodLabel,
      };
      metricVerdicts[metric] = cell;
    }

    const quarterVerdicts: CrossPeerScorecardRow['quarterVerdicts'] = heatmap.quarters.map(
      (q, qIdx) => {
        let primaryEntryId: string | null = null;
        for (const row of heatmap.rows) {
          const cell = row.cells[qIdx];
          if (cell?.entryId) {
            primaryEntryId = cell.entryId;
            if (row.metric === 'sales' || row.metric === 'net_profit') break;
          }
        }
        return {
          quarterLabel: q.quarterLabel,
          shortLabel: q.shortLabel,
          quarterEndDate: q.quarterEndDate,
          status: q.status,
          hits: q.inRangeCount + q.beatCount,
          evaluated: q.evaluatedCount,
          primaryEntryId,
        };
      },
    );

    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      horizonLabel: guidance?.horizonLabel ?? null,
      evaluatedCount: cred.evaluatedCount,
      beatCount: cred.beatCount,
      inRangeCount: cred.inRangeCount,
      missedCount: cred.missedCount,
      hitRatePct: cred.hitRatePct,
      strictInRangePct: heatmap.strictInRangePct,
      avgDriftPct: drift.overallAvgDriftPct,
      managementStyle: cred.managementStyle,
      reliabilityTier: heatmap.reliabilityTier,
      netRevisionTrend: cred.netRevisionTrend,
      latestSalesRange: cred.latestSalesGrowthRange,
      metricVerdicts,
      quarterVerdicts,
    };
  });
}
