import type {
  CompanyPeerData,
  CrossPeerScorecardMetricCell,
  CrossPeerScorecardRow,
  GuidanceCredibilitySummary,
  GuidanceDriftMetricDetail,
  GuidanceDriftMetricSummary,
  GuidanceDriftQuarterPoint,
  GuidanceDriftSeriesData,
  GuidanceFrequency,
  GuidanceHeatmapCell,
  GuidanceHeatmapMetricRow,
  GuidanceHeatmapQuarterSummary,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceRange,
  GuidanceReliabilityHeatmapData,
  GuidanceVerdict,
  HeatmapQuarterStatus,
  ManagementGuidance,
  ManagementStyle,
  ReliabilityTier,
} from '../../types/financial.ts';
import {
  findRowByKeywords,
  getLatestTtmBaseline,
  parsePeriodEndMs,
} from '../valuation.ts';
import {
  ALL_GUIDANCE_METRICS,
  CORE_GUIDANCE_METRICS,
  GUIDANCE_METRIC_META,
  ROUND1,
  isLowerBetterMetric,
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  recomputeRevisionDirections,
} from './guidanceMeta.ts';

/**
 * Resolves Indian fiscal labels ("FY27E", "Q2 FY26", "Sep 2025", "Mar 2027") into canonical
 * ISO period-end dates (YYYY-MM-DD). Indian FY ends March 31 (e.g. FY27 = Apr 2026–Mar 2027).
 */
export function resolveGuidancePeriodDate(
  periodLabel: string,
  frequency: GuidanceFrequency,
): string {
  const clean = periodLabel.trim();

  // Direct ISO date
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  // Quarter of Indian FY: "Q1 FY27" -> Jun 2026, "Q2 FY27" -> Sep 2026, "Q3 FY27" -> Dec 2026, "Q4 FY27" -> Mar 2027
  const qFyMatch = clean.match(/^Q([1-4])\s*FY\s*'?(\d{2,4})E?$/i);
  if (qFyMatch) {
    const q = Number.parseInt(qFyMatch[1], 10);
    const rawYear = Number.parseInt(qFyMatch[2], 10);
    const fyYear = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (q === 1) return `${fyYear - 1}-06-30`;
    if (q === 2) return `${fyYear - 1}-09-30`;
    if (q === 3) return `${fyYear - 1}-12-31`;
    return `${fyYear}-03-31`;
  }

  // Half-year of Indian FY: "H1 FY26" -> Sep 2025 (2025-09-30), "H2 FY26" -> Mar 2026 (2026-03-31)
  const halfYear = normalizeHalfYearPeriodLabel(clean);
  if (halfYear) {
    return halfYear.periodEndDate;
  }

  // Annual Indian FY: "FY27E", "FY27", "FY 2027E"
  const fyMatch = clean.match(/^FY\s*'?(\d{2,4})E?$/i);
  if (fyMatch) {
    const rawYear = Number.parseInt(fyMatch[1], 10);
    const fyYear = rawYear < 100 ? 2000 + rawYear : rawYear;
    return `${fyYear}-03-31`;
  }

  // Screener month-year label: "Sep 2025", "Mar 2026", "Dec 2026"
  const parsedMs = parsePeriodEndMs(clean);
  if (parsedMs !== null) {
    return new Date(parsedMs).toISOString().slice(0, 10);
  }

  // Fallback: 1 year ahead for yearly, 1 quarter ahead for quarterly
  const now = new Date();
  const targetYear =
    frequency === 'yearly' ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  return `${targetYear}-03-31`;
}

/**
 * Formats an ISO period-end date as a clean Indian FY or Month-Year label if needed.
 */
export function toScreenerMonthYear(isoDate: string): string {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ms)) return isoDate;
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function getLatestHistoricalPriceDateMs(peer: CompanyPeerData): number {
  if (peer.weeklyPrices.length > 0) {
    return peer.weeklyPrices[peer.weeklyPrices.length - 1].timestamp;
  }
  return Date.now();
}

function getLatestReportedPeriodMs(
  peer: CompanyPeerData,
  frequency: GuidanceFrequency,
): number {
  const table =
    frequency === 'quarterly' ? peer.screener.quarters : peer.screener.profitLoss;
  let latest = 0;
  for (const col of table.columns) {
    const ms = parsePeriodEndMs(col);
    if (ms !== null && ms > latest) latest = ms;
  }
  return latest > 0 ? latest : getLatestHistoricalPriceDateMs(peer);
}

/**
 * Returns the Screener row keywords for each supported fundamental guidance metric.
 */
function getKeywordsForGuidanceMetric(metric: GuidanceMetric): string[] {
  switch (metric) {
    case 'sales':
      return ['sales', 'revenue'];
    case 'opm':
      return ['opm %', 'financing margin %'];
    case 'ebitda':
      return ['operating profit', 'financing profit'];
    case 'net_profit':
      return ['net profit'];
    case 'eps':
      return ['eps in rs', 'eps'];
    case 'capex':
      return ['cwip'];
    case 'gross_npa':
      return ['gross npa %'];
    case 'net_npa':
      return ['net npa %'];
    case 'inventory_days':
      return ['inventory days'];
    case 'borrowings':
      return ['borrowings'];
  }
}

/**
 * Selects the appropriate Screener table for a guidance metric & frequency.
 */
export function getScreenerTableForGuidanceMetric(
  peer: CompanyPeerData,
  metric: GuidanceMetric,
  frequency: GuidanceFrequency,
) {
  switch (metric) {
    case 'gross_npa':
    case 'net_npa':
      // Screener publishes Gross/Net NPA % in the quarterly results table (including Mar FY-end quarters)
      return peer.screener.quarters;
    case 'capex':
    case 'borrowings':
      return peer.screener.balanceSheet;
    case 'inventory_days':
      return peer.screener.ratios;
    default:
      return frequency === 'quarterly' ? peer.screener.quarters : peer.screener.profitLoss;
  }
}

/**
 * Looks up an exact reported Screener value for a given periodEndDate & frequency.
 */
export function lookupActualValueForPeriod(
  peer: CompanyPeerData,
  metric: GuidanceMetric,
  frequency: GuidanceFrequency,
  periodEndDate: string,
): number | null {
  const targetMs = Date.parse(`${periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return null;

  const table = getScreenerTableForGuidanceMetric(peer, metric, frequency);
  const row = findRowByKeywords(table, getKeywordsForGuidanceMetric(metric));
  if (!row) return null;

  let bestIdx = -1;
  let bestDiff = Infinity;
  const maxToleranceMs = 20 * 24 * 60 * 60 * 1000;

  for (let i = 0; i < table.columns.length; i++) {
    const colMs = parsePeriodEndMs(table.columns[i]);
    if (colMs === null) continue;
    const diff = Math.abs(colMs - targetMs);
    if (diff <= maxToleranceMs && diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }

  if (bestIdx < 0) return null;
  const val = row.values[bestIdx];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

/**
 * Converts a GuidancePeriodEntry into chart-native absolute units (₹ Cr for Sales/PAT,
 * % for OPM, ₹ for EPS). Supports YoY growth_pct chaining across multi-year horizons
 * (e.g. FY26E -> FY27E -> FY28E) and YoY same-quarter comparison for quarterly growth guidance.
 */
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

  // entry.valueType === 'growth_pct' -> anchor to prior year's same period (actual or chained prior guided year)
  const targetMs = Date.parse(`${entry.periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return null;

  const targetDate = new Date(targetMs);
  const priorYearIso = `${targetDate.getUTCFullYear() - 1}-${String(
    targetDate.getUTCMonth() + 1,
  ).padStart(2, '0')}-${String(targetDate.getUTCDate()).padStart(2, '0')}`;

  // 1) Try exact Screener actual from 1 year earlier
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

  // 2) For multi-year forward guidance (e.g. FY28E after FY27E), chain from prior guided year's resolved range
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

  // 3) Fallback to TTM / latest annual baseline (for nearest forward fiscal year when TTM is latest)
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
    // Quarterly fallback: latest reported period from appropriate table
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

  // If target is >1.5 years ahead of latest reported FY and no intermediate year was guided, compound cleanly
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

/**
 * Evaluates a single guidance entry against reported Screener actuals (Promise vs. Delivery).
 */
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

/**
 * Computes management guidance credibility, Promise-vs-Delivery style (Conservative / Accurate /
 * Aggressive / Mixed / Unrated), and forward revision momentum for a company.
 */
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

  // Evaluate historical entries (preferring up to most recent 4 quarterly + any past annual)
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

  // Forward revision momentum across future entries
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

  // Nearest forward Sales growth range for Peer Matrix display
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

function formatShortQuarterLabel(quarterLabel: string): string {
  const m = quarterLabel.trim().match(/^([A-Za-z]{3})\s+(\d{4})/);
  if (m) return `${m[1]} '${m[2].slice(-2)}`;
  return quarterLabel.trim();
}

/**
 * Builds the 4-Quarter Guidance Reliability Heatmap for a company by aligning its last 4
 * reported Screener.in quarters against recorded quarterly guidance entries. Always shows
 * the 4 core P&L metrics (Sales, OPM %, Net Profit, EPS) and dynamically appends any of
 * the 6 expanded metrics (EBITDA, Capex, Borrowings, Gross NPA, Net NPA, Inventory Days)
 * when entries exist for the company.
 */
export function computeGuidanceReliabilityHeatmap(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): GuidanceReliabilityHeatmapData {
  // Extract the last 4 valid reported quarterly columns in chronological order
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

  // Always show the 4 core P&L metrics; dynamically append expanded metrics that have quarterly entries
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
      // Find the matching quarterly entry for this (metric, quarter)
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

/**
 * Computes the 4-quarter Guidance Drift series for a company:
 *   Drift (%) = ((Actual - GuidanceMidpoint) / |GuidanceMidpoint|) * 100
 * For standard higher-is-better metrics, positive drift = Conservative (beat midpoint).
 * For lower-is-better metrics (GNPA, NNPA, Inventory Days, Borrowings), negative drift = Conservative.
 */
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

/**
 * Builds an interactive cross-peer Promise-vs-Delivery scorecard summarizing each peer's
 * overall credibility, beat/in-range/miss breakdown across core metrics, average drift %,
 * revision momentum, and last-4-quarter delivery trail.
 */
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
