import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  GuidancePeriodEntry,
  GuidanceRange,
  GuidanceVerdict,
  ManagementGuidance,
  ManagementStyle,
} from '../../types/financial.ts';
import { findRowByKeywords, getLatestTtmBaseline } from '../valuation.ts';
import {
  ROUND1,
  isLowerBetterMetric,
  normalizeGuidanceRange,
  recomputeRevisionDirections,
} from './guidanceMeta.ts';
import {
  getKeywordsForGuidanceMetric,
  getLatestReportedPeriodMs,
  getScreenerTableForGuidanceMetric,
  lookupActualValueForPeriod,
} from './guidanceActualLookup.ts';

export {
  getLatestHistoricalPriceDateMs,
  getScreenerTableForGuidanceMetric,
  lookupActualValueForPeriod,
  resolveGuidancePeriodDate,
  toScreenerMonthYear,
} from './guidanceActualLookup.ts';

export function resolveEntryToAbsoluteRange(
  peer: CompanyPeerData,
  entry: GuidancePeriodEntry,
  allEntries: GuidancePeriodEntry[] = [],
): GuidanceRange | null {
  const { low, mid, high, rawPhrase } = entry.currentRange;

  if (
    entry.valueType === 'absolute_cr' ||
    entry.valueType === 'margin_pct' ||
    entry.valueType === 'eps_inr' ||
    entry.valueType === 'days'
  ) {
    return normalizeGuidanceRange(low, high, mid, rawPhrase);
  }

  const targetMs = Date.parse(`${entry.periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return null;

  const targetDate = new Date(targetMs);
  const priorYearIso = `${targetDate.getUTCFullYear() - 1}-${String(
    targetDate.getUTCMonth() + 1,
  ).padStart(2, '0')}-${String(targetDate.getUTCDate()).padStart(2, '0')}`;

  const priorActual = lookupActualValueForPeriod(
    peer,
    entry.metric,
    entry.frequency,
    priorYearIso,
  );
  if (priorActual !== null && priorActual > 0) {
    return normalizeGuidanceRange(
      priorActual * (1 + low / 100),
      priorActual * (1 + high / 100),
      priorActual * (1 + mid / 100),
      rawPhrase,
    );
  }

  const priorEntry = allEntries.find(
    (e) =>
      e.id !== entry.id &&
      e.metric === entry.metric &&
      e.frequency === entry.frequency &&
      Math.abs(
        Date.parse(`${e.periodEndDate}T00:00:00Z`) - Date.parse(`${priorYearIso}T00:00:00Z`),
      ) <=
        25 * 24 * 60 * 60 * 1000,
  );

  if (priorEntry) {
    const priorResolved = resolveEntryToAbsoluteRange(
      peer,
      priorEntry,
      allEntries.filter((e) => e.id !== entry.id),
    );
    if (priorResolved && priorResolved.mid > 0) {
      return normalizeGuidanceRange(
        priorResolved.low * (1 + low / 100),
        priorResolved.high * (1 + high / 100),
        priorResolved.mid * (1 + mid / 100),
        rawPhrase,
      );
    }
  }

  const baseline = getLatestTtmBaseline(peer);
  let anchor: number | null = null;
  if (entry.frequency === 'yearly') {
    if (entry.metric === 'sales') anchor = baseline.sales;
    else if (entry.metric === 'ebitda') anchor = baseline.operatingProfit;
    else if (entry.metric === 'net_profit') anchor = baseline.netProfit;
    else if (entry.metric === 'eps') anchor = baseline.eps;
    else {
      const table = getScreenerTableForGuidanceMetric(peer, entry.metric, 'yearly');
      const row = findRowByKeywords(table, getKeywordsForGuidanceMetric(entry.metric));
      if (row) {
        for (let i = row.values.length - 1; i >= 0; i--) {
          const v = row.values[i];
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            anchor = v;
            break;
          }
        }
      }
    }
  } else {
    const table = getScreenerTableForGuidanceMetric(peer, entry.metric, 'quarterly');
    const qRow = findRowByKeywords(table, getKeywordsForGuidanceMetric(entry.metric));
    if (qRow) {
      for (let i = qRow.values.length - 1; i >= 0; i--) {
        const v = qRow.values[i];
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          anchor = v;
          break;
        }
      }
    }
  }

  if (anchor === null || anchor <= 0) return null;

  const latestReportedMs = getLatestReportedPeriodMs(peer, entry.frequency);
  const yearsAhead = Math.max(
    1,
    Math.min(3, Math.round((targetMs - latestReportedMs) / (365.25 * 24 * 60 * 60 * 1000))),
  );
  const exp = entry.frequency === 'yearly' ? yearsAhead : 1;

  return normalizeGuidanceRange(
    anchor * Math.pow(1 + low / 100, exp),
    anchor * Math.pow(1 + high / 100, exp),
    anchor * Math.pow(1 + mid / 100, exp),
    rawPhrase,
  );
}

export function evaluateEntryPromiseVsDelivery(
  peer: CompanyPeerData,
  entry: GuidancePeriodEntry,
  allEntries: GuidancePeriodEntry[] = [],
): {
  actual: number | null;
  resolvedRange: GuidanceRange | null;
  verdict: GuidanceVerdict;
  variancePct: number | null;
} {
  const resolvedRange = resolveEntryToAbsoluteRange(peer, entry, allEntries);
  const actual = lookupActualValueForPeriod(
    peer,
    entry.metric,
    entry.frequency,
    entry.periodEndDate,
  );

  if (actual === null || !resolvedRange) {
    return { actual, resolvedRange, verdict: 'pending', variancePct: null };
  }

  const isPctMetric =
    entry.metric === 'opm' || entry.metric === 'gross_npa' || entry.metric === 'net_npa';
  const tol = isPctMetric
    ? 0.05
    : entry.metric === 'inventory_days'
      ? 0.5
      : Math.max(0.05, Math.abs(resolvedRange.mid) * 0.002);

  const lowerBetter = isLowerBetterMetric(entry.metric);
  let verdict: GuidanceVerdict = 'in_range';
  if (lowerBetter) {
    if (actual < resolvedRange.low - tol) verdict = 'beat';
    else if (actual > resolvedRange.high + tol) verdict = 'missed';
  } else {
    if (actual > resolvedRange.high + tol) verdict = 'beat';
    else if (actual < resolvedRange.low - tol) verdict = 'missed';
  }

  const variancePct =
    resolvedRange.mid !== 0
      ? ROUND1(((actual - resolvedRange.mid) / Math.abs(resolvedRange.mid)) * 100)
      : null;

  return { actual, resolvedRange, verdict, variancePct };
}

export function computeGuidanceCredibility(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): GuidanceCredibilitySummary {
  if (!guidance || !Array.isArray(guidance.entries) || guidance.entries.length === 0) {
    return {
      evaluatedCount: 0,
      beatCount: 0,
      inRangeCount: 0,
      missedCount: 0,
      hitRatePct: null,
      managementStyle: 'Unrated',
      netRevisionTrend: 'none',
      latestSalesGrowthRange:
        guidance?.targets.salesGrowthPct != null
          ? normalizeGuidanceRange(
              guidance.targets.salesGrowthPct,
              guidance.targets.salesGrowthPct,
            )
          : null,
      latestSalesDirection: null,
    };
  }

  let beatCount = 0;
  let inRangeCount = 0;
  let missedCount = 0;

  const sortedEntries = [...guidance.entries].sort((a, b) =>
    a.periodEndDate.localeCompare(b.periodEndDate),
  );

  for (const entry of sortedEntries) {
    const evalResult = evaluateEntryPromiseVsDelivery(peer, entry, sortedEntries);
    if (evalResult.verdict === 'beat') beatCount++;
    else if (evalResult.verdict === 'in_range') inRangeCount++;
    else if (evalResult.verdict === 'missed') missedCount++;
  }

  const evaluatedCount = beatCount + inRangeCount + missedCount;
  const hitRatePct =
    evaluatedCount > 0 ? Math.round(((beatCount + inRangeCount) / evaluatedCount) * 100) : null;

  let managementStyle: ManagementStyle = 'Unrated';
  if (evaluatedCount > 0) {
    const beatShare = beatCount / evaluatedCount;
    const missShare = missedCount / evaluatedCount;
    const hitShare = (beatCount + inRangeCount) / evaluatedCount;

    if (beatShare >= 0.5 && missShare === 0) {
      managementStyle = 'Conservative';
    } else if (hitShare >= 0.75 && missShare <= 0.25) {
      managementStyle = 'Accurate';
    } else if (missShare >= 0.5) {
      managementStyle = 'Aggressive';
    } else {
      managementStyle = 'Mixed';
    }
  }

  const forwardEntries = sortedEntries.filter((e) => !e.isHistorical);
  let raisedScore = 0;
  let loweredScore = 0;
  let hasRevisions = false;

  for (const entry of forwardEntries) {
    const orderedRevs = recomputeRevisionDirections(entry.revisions);
    const latestRev = orderedRevs[orderedRevs.length - 1];
    if (!latestRev) continue;
    if (orderedRevs.length > 1) hasRevisions = true;
    if (latestRev.direction === 'raised') raisedScore++;
    else if (latestRev.direction === 'lowered') loweredScore++;
  }

  let netRevisionTrend: GuidanceCredibilitySummary['netRevisionTrend'] = 'none';
  if (raisedScore > loweredScore) netRevisionTrend = 'raised';
  else if (loweredScore > raisedScore) netRevisionTrend = 'lowered';
  else if (hasRevisions || forwardEntries.length > 0) netRevisionTrend = 'steady';

  const forwardSalesGrowth = forwardEntries.find(
    (e) => e.metric === 'sales' && e.valueType === 'growth_pct',
  );
  const latestSalesRev = forwardSalesGrowth
    ? recomputeRevisionDirections(forwardSalesGrowth.revisions).slice(-1)[0] ?? null
    : null;

  const latestSalesGrowthRange = forwardSalesGrowth
    ? forwardSalesGrowth.currentRange
    : guidance.targets.salesGrowthPct != null
      ? normalizeGuidanceRange(guidance.targets.salesGrowthPct, guidance.targets.salesGrowthPct)
      : null;

  return {
    evaluatedCount,
    beatCount,
    inRangeCount,
    missedCount,
    hitRatePct,
    managementStyle,
    netRevisionTrend,
    latestSalesGrowthRange,
    latestSalesDirection: latestSalesRev?.direction ?? null,
  };
}
