import type {
  CompanyPeerData,
  FinancialRow,
  FinancialTable,
  MetricKey,
} from '../../types/financial.ts';
import {
  applyReportingLag,
  parsePeriodEndMs,
  type TimelineSlot,
} from './timelineAndZoom.ts';

export interface DatedPoint {
  effectiveMs: number;
  value: number;
  periodLabel: string;
}

export function normalizeRowLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\s*\+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Finds a 1st-level Screener row by case-insensitive candidate keywords.
 * Matches exact normalized labels first, then safe prefix boundaries (avoiding false
 * matches such as "Tax %" matching "Profit before tax").
 */
export function findRowByKeywords(
  table: FinancialTable,
  keywords: string[],
): FinancialRow | null {
  const normalizedKeywords = keywords.map((k) => normalizeRowLabel(k));
  // Exact match pass first
  for (const row of table.rows) {
    const clean = normalizeRowLabel(row.label);
    if (normalizedKeywords.includes(clean)) {
      return row;
    }
  }
  // Safe prefix boundary fallback pass (e.g. "Sales +" or "Promoters %")
  for (const row of table.rows) {
    const clean = normalizeRowLabel(row.label);
    if (
      normalizedKeywords.some((k) => {
        if (!clean.startsWith(k)) return false;
        const nextChar = clean[k.length];
        return nextChar === undefined || nextChar === ' ' || nextChar === '%' || nextChar === '(';
      })
    ) {
      return row;
    }
  }
  return null;
}

export function buildStepSeriesFromTable(
  table: FinancialTable,
  rowKeywords: string[],
  reportingLagDays: number,
  rollingWindow = 1,
): DatedPoint[] {
  const row = findRowByKeywords(table, rowKeywords);
  if (!row) return [];

  const chronological: { periodMs: number; value: number; periodLabel: string }[] = [];
  for (let i = 0; i < table.columns.length; i++) {
    const rawCol = table.columns[i].trim();
    const periodMs = parsePeriodEndMs(rawCol);
    const val = row.values[i];
    if (periodMs !== null && val !== null && Number.isFinite(val)) {
      chronological.push({
        periodMs,
        value: val,
        periodLabel: rawCol.replace(/\s*\([^)]*\)$/, '').trim(),
      });
    }
  }

  chronological.sort((a, b) => a.periodMs - b.periodMs);

  if (rollingWindow <= 1) {
    return chronological.map((pt) => ({
      effectiveMs: applyReportingLag(pt.periodMs, reportingLagDays),
      value: pt.value,
      periodLabel: pt.periodLabel,
    }));
  }

  const rolled: DatedPoint[] = [];
  for (let i = rollingWindow - 1; i < chronological.length; i++) {
    let sum = 0;
    for (let j = i - rollingWindow + 1; j <= i; j++) {
      sum += chronological[j].value;
    }
    rolled.push({
      effectiveMs: applyReportingLag(chronological[i].periodMs, reportingLagDays),
      value: Math.round(sum * 100) / 100,
      periodLabel: `TTM (${chronological[i].periodLabel})`,
    });
  }
  return rolled;
}

/**
 * Snaps dated quarterly/yearly release points onto their nearest weekly slot on the historical
 * timeline (within <= 4 days) so actual data dots sit on the exact reported value without
 * mid-week interpolation drift, while preserving out-of-window anchor points for edge interpolation.
 */
export function snapSeriesToWeeklyTimeline(
  points: DatedPoint[],
  historicalSlots: TimelineSlot[],
): { snappedPoints: DatedPoint[]; dotLabelByDate: Map<string, string> } {
  const dotLabelByDate = new Map<string, string>();
  if (points.length === 0 || historicalSlots.length === 0) {
    return { snappedPoints: points, dotLabelByDate };
  }

  const maxSnapDistanceMs = 4 * 24 * 60 * 60 * 1000;
  const dedupedByMs = new Map<number, DatedPoint>();

  for (const pt of points) {
    // Binary search for nearest historical weekly slot
    let lo = 0;
    let hi = historicalSlots.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (historicalSlots[mid].timestamp < pt.effectiveMs) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    let bestIdx = lo;
    if (
      lo > 0 &&
      Math.abs(historicalSlots[lo - 1].timestamp - pt.effectiveMs) <=
        Math.abs(historicalSlots[lo].timestamp - pt.effectiveMs)
    ) {
      bestIdx = lo - 1;
    }

    const nearestSlot = historicalSlots[bestIdx];
    const dist = Math.abs(nearestSlot.timestamp - pt.effectiveMs);

    if (dist <= maxSnapDistanceMs) {
      dedupedByMs.set(nearestSlot.timestamp, {
        effectiveMs: nearestSlot.timestamp,
        value: pt.value,
        periodLabel: pt.periodLabel,
      });
      dotLabelByDate.set(nearestSlot.date, pt.periodLabel);
    } else {
      // Keep out-of-range anchor points (e.g., quarter just prior to 5Y start) so line edges interpolate cleanly
      dedupedByMs.set(pt.effectiveMs, pt);
    }
  }

  const snappedPoints = Array.from(dedupedByMs.values()).sort(
    (a, b) => a.effectiveMs - b.effectiveMs,
  );
  return { snappedPoints, dotLabelByDate };
}

export function lookupLatestAtOrBefore(points: DatedPoint[], targetMs: number): number | null {
  if (points.length === 0) return null;
  let lo = 0;
  let hi = points.length - 1;
  let found = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].effectiveMs <= targetMs) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found >= 0 ? points[found].value : null;
}

/**
 * Linearly interpolates between consecutive dated quarterly/annual announcement points so
 * fundamental panes render as true continuous line charts across the weekly timeline
 * (instead of flat horizontal step plateaus).
 */
export function interpolateSeriesAtTimestamp(
  points: DatedPoint[],
  targetMs: number,
): number | null {
  if (points.length === 0) return null;

  const halfWeekToleranceMs = 4 * 24 * 60 * 60 * 1000;
  const first = points[0];
  const last = points[points.length - 1];

  if (targetMs < first.effectiveMs - halfWeekToleranceMs) return null;
  if (targetMs <= first.effectiveMs) return first.value;
  if (targetMs > last.effectiveMs + halfWeekToleranceMs) return null;
  if (targetMs >= last.effectiveMs) return last.value;

  // Binary search for largest index i with points[i].effectiveMs <= targetMs
  let lo = 0;
  let hi = points.length - 1;
  let idx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].effectiveMs <= targetMs) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  const p0 = points[idx];
  const p1 = points[idx + 1];
  if (!p1) return p0.value;

  const span = p1.effectiveMs - p0.effectiveMs;
  if (span <= 0) return p1.value;

  const t = (targetMs - p0.effectiveMs) / span;
  const val = p0.value + (p1.value - p0.value) * t;
  return Math.round(val * 100) / 100;
}

export function isValuationStepMetric(metric: MetricKey): boolean {
  return (
    metric === 'val_q_pe' ||
    metric === 'val_q_ev_ebitda' ||
    metric === 'val_q_pb' ||
    metric === 'val_q_mcap_sales' ||
    metric === 'val_fwd_pe' ||
    metric === 'val_fwd_ev_ebitda'
  );
}

export function lookupWeeklyPriceNearTimestamp(
  weeklyPrices: CompanyPeerData['weeklyPrices'],
  targetMs: number,
  maxGapDays = 14,
): number | null {
  if (weeklyPrices.length === 0) return null;
  let lo = 0;
  let hi = weeklyPrices.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (weeklyPrices[mid].timestamp < targetMs) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  let bestIdx = lo;
  if (
    lo > 0 &&
    Math.abs(weeklyPrices[lo - 1].timestamp - targetMs) <=
      Math.abs(weeklyPrices[lo].timestamp - targetMs)
  ) {
    bestIdx = lo - 1;
  }

  const candidate = weeklyPrices[bestIdx];
  const maxGapMs = maxGapDays * 24 * 60 * 60 * 1000;
  if (
    Math.abs(candidate.timestamp - targetMs) <= maxGapMs &&
    Number.isFinite(candidate.close) &&
    candidate.close > 0
  ) {
    return candidate.close;
  }
  return null;
}

/**
 * Extracts latest TTM (or latest FY) baseline figures from Screener Profit & Loss table.
 */
export function getLatestTtmBaseline(peer: CompanyPeerData): {
  sales: number | null;
  expenses: number | null;
  operatingProfit: number | null;
  opmPct: number | null;
  netProfit: number | null;
  eps: number | null;
  priorSales: number | null;
  priorNetProfit: number | null;
} {
  const pl = peer.screener.profitLoss;
  const cols = pl.columns;
  const ttmIdx = cols.findIndex((c) => c.trim().toUpperCase() === 'TTM');
  const latestIdx = ttmIdx >= 0 ? ttmIdx : cols.length - 1;
  const prevAnnualIdx =
    ttmIdx >= 0 ? Math.max(0, ttmIdx - 1) : Math.max(0, latestIdx - 1);
  const twoYearAgoIdx = Math.max(0, prevAnnualIdx - 1);

  const readVal = (keywords: string[], idx: number): number | null => {
    if (idx < 0 || idx >= cols.length) return null;
    const row = findRowByKeywords(pl, keywords);
    return row?.values[idx] ?? null;
  };

  let sales = readVal(['sales', 'revenue'], latestIdx);
  const expenses = readVal(['expenses'], latestIdx);
  let operatingProfit = readVal(['operating profit', 'financing profit'], latestIdx);
  let opmPct = readVal(['opm %', 'financing margin %'], latestIdx);
  let netProfit = readVal(['net profit'], latestIdx);
  let eps = readVal(['eps in rs', 'eps'], latestIdx);

  // Fallback to sum of last 4 quarters if TTM cell is blank
  if (sales === null && peer.screener.quarters.columns.length >= 4) {
    const qSalesRow = findRowByKeywords(peer.screener.quarters, ['sales', 'revenue']);
    if (qSalesRow) {
      const last4 = qSalesRow.values.slice(-4).filter((v): v is number => v !== null);
      if (last4.length === 4) sales = last4.reduce((a, b) => a + b, 0);
    }
  }
  if (operatingProfit === null && sales !== null && opmPct !== null) {
    operatingProfit = Math.round(((sales * opmPct) / 100) * 100) / 100;
  }
  if (opmPct === null && sales && operatingProfit !== null) {
    opmPct = Math.round((operatingProfit / sales) * 1000) / 10;
  }
  if (netProfit === null && peer.screener.quarters.columns.length >= 4) {
    const qNpRow = findRowByKeywords(peer.screener.quarters, ['net profit']);
    if (qNpRow) {
      const last4 = qNpRow.values.slice(-4).filter((v): v is number => v !== null);
      if (last4.length === 4) netProfit = last4.reduce((a, b) => a + b, 0);
    }
  }
  if (eps === null && peer.latestPrice && peer.screener.topRatios.stockPE) {
    eps = Math.round((peer.latestPrice / peer.screener.topRatios.stockPE) * 100) / 100;
  }

  const priorSales =
    readVal(['sales', 'revenue'], prevAnnualIdx) === sales
      ? readVal(['sales', 'revenue'], twoYearAgoIdx)
      : readVal(['sales', 'revenue'], prevAnnualIdx);

  const priorNetProfit =
    readVal(['net profit'], prevAnnualIdx) === netProfit
      ? readVal(['net profit'], twoYearAgoIdx)
      : readVal(['net profit'], prevAnnualIdx);

  return {
    sales,
    expenses,
    operatingProfit,
    opmPct,
    netProfit,
    eps,
    priorSales,
    priorNetProfit,
  };
}

/**
 * Returns true if the peer reports Screener banking/NBFC statements (Financing Profit / Deposits)
 * rather than corporate Operating Profit (EBITDA), where EV/EBITDA is structurally not applicable.
 */
export function isBankOrFinancePeer(peer: CompanyPeerData): boolean {
  const hasOperatingProfit =
    findRowByKeywords(peer.screener.quarters, ['operating profit']) !== null ||
    findRowByKeywords(peer.screener.profitLoss, ['operating profit']) !== null;
  if (hasOperatingProfit) return false;

  const hasFinancingSignals =
    findRowByKeywords(peer.screener.quarters, ['financing profit', 'financing margin']) !== null ||
    findRowByKeywords(peer.screener.profitLoss, ['financing profit', 'financing margin']) !== null ||
    findRowByKeywords(peer.screener.balanceSheet, ['deposits']) !== null;

  return hasFinancingSignals;
}

/**
 * Extracts latest reported Balance Sheet Borrowings (₹ Cr) across chronological columns.
 */
export function getLatestBorrowingsCr(peer: CompanyPeerData): number | null {
  const row = findRowByKeywords(peer.screener.balanceSheet, ['borrowings', 'borrowing']);
  if (!row) return null;
  const cols = peer.screener.balanceSheet.columns;
  let bestMs = -Infinity;
  let bestVal: number | null = null;
  for (let i = 0; i < cols.length; i++) {
    const val = row.values[i];
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;
    const ms = parsePeriodEndMs(cols[i]);
    if (ms !== null) {
      if (ms >= bestMs) {
        bestMs = ms;
        bestVal = val;
      }
    } else if (bestVal === null) {
      bestVal = val;
    }
  }
  return bestVal;
}
