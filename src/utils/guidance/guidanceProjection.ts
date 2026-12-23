import type {
  CompanyPeerData,
  ForwardValuationHorizon,
  GuidancePeriodEntry,
  GuidanceRevisionDirection,
  ManagementGuidance,
  PeerForwardValuationSummary,
  ProjectedPeriodColumn,
  ProjectedRangeValue,
} from '../../types/financial.ts';
import {
  computeTrailingEvEbitda,
  getLatestBorrowingsCr,
  getLatestTtmBaseline,
  isBankOrFinancePeer,
} from '../valuation.ts';
import {
  ROUND1,
  ROUND2,
  recomputeRevisionDirections,
} from './guidanceMeta.ts';
import { resolveEntryToAbsoluteRange } from './guidanceScoring.ts';
import {
  buildLegacyForwardEntries,
  computeForwardValuationHorizon,
} from './guidanceProjectionHelpers.ts';
import { resolveProjectedNetProfitAndEps } from './guidanceProjectionMath.ts';

/**
 * Generates up to 3 forward fiscal year Projected columns for the Screener Profit & Loss table
 * strictly from real extracted or analyst-entered guidance (returns [] when unguided).
 */
export function computeProjectedColumnsFromGuidance(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): ProjectedPeriodColumn[] {
  if (!guidance) return [];

  const baseline = getLatestTtmBaseline(peer);
  const basisNote = guidance.isUserCustomized
    ? 'Custom Analyst Guidance'
    : 'Extracted Management Guidance';

  const forwardYearlyEntries = (guidance.entries ?? [])
    .filter((e) => !e.isHistorical && e.frequency === 'yearly')
    .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate));

  // Group forward yearly entries by horizonLabel (capped at 3 forward years)
  const horizonMap = new Map<
    string,
    { periodEndDate: string; entries: GuidancePeriodEntry[] }
  >();

  for (const entry of forwardYearlyEntries) {
    const existing = horizonMap.get(entry.periodLabel);
    if (existing) {
      existing.entries.push(entry);
    } else if (horizonMap.size < 3) {
      horizonMap.set(entry.periodLabel, {
        periodEndDate: entry.periodEndDate,
        entries: [entry],
      });
    }
  }

  // Backward compatibility: if no structured yearly entries exist, check top-level targets
  if (horizonMap.size === 0) {
    const legacy = buildLegacyForwardEntries(guidance);
    if (!legacy) return [];
    horizonMap.set(legacy.horizonLabel, {
      periodEndDate: legacy.periodEndDate,
      entries: legacy.entries,
    });
  }

  const columns: ProjectedPeriodColumn[] = [];
  const allEntries = guidance.entries ?? [];
  const emptyRange = (): ProjectedRangeValue => ({ low: null, mid: null, high: null });

  let prevSalesRange: ProjectedRangeValue = {
    low: baseline.sales,
    mid: baseline.sales,
    high: baseline.sales,
  };
  let prevOpRange: ProjectedRangeValue = {
    low: baseline.operatingProfit,
    mid: baseline.operatingProfit,
    high: baseline.operatingProfit,
  };
  let prevNpRange: ProjectedRangeValue = {
    low: baseline.netProfit,
    mid: baseline.netProfit,
    high: baseline.netProfit,
  };
  let prevEpsRange: ProjectedRangeValue = {
    low: baseline.eps,
    mid: baseline.eps,
    high: baseline.eps,
  };

  for (const [horizonLabel, group] of horizonMap.entries()) {
    const salesEntry = group.entries.find((e) => e.metric === 'sales') ?? null;
    const opmEntry = group.entries.find((e) => e.metric === 'opm') ?? null;
    const ebitdaEntry = group.entries.find((e) => e.metric === 'ebitda') ?? null;
    const patEntry = group.entries.find((e) => e.metric === 'net_profit') ?? null;
    const epsEntry = group.entries.find((e) => e.metric === 'eps') ?? null;

    // 1) Sales Range
    let sales: ProjectedRangeValue = emptyRange();
    let salesGrowthRange: ProjectedRangeValue = emptyRange();
    if (salesEntry) {
      if (salesEntry.valueType === 'growth_pct') {
        salesGrowthRange = {
          low: salesEntry.currentRange.low,
          mid: salesEntry.currentRange.mid,
          high: salesEntry.currentRange.high,
        };
        if (prevSalesRange.mid !== null && prevSalesRange.mid > 0) {
          sales = {
            low: Math.round((prevSalesRange.low ?? prevSalesRange.mid) * (1 + salesEntry.currentRange.low / 100)),
            mid: Math.round(prevSalesRange.mid * (1 + salesEntry.currentRange.mid / 100)),
            high: Math.round((prevSalesRange.high ?? prevSalesRange.mid) * (1 + salesEntry.currentRange.high / 100)),
          };
        }
      } else {
        const resolved = resolveEntryToAbsoluteRange(peer, salesEntry, allEntries);
        if (resolved) {
          sales = {
            low: Math.round(resolved.low),
            mid: Math.round(resolved.mid),
            high: Math.round(resolved.high),
          };
          if (prevSalesRange.mid && prevSalesRange.mid > 0) {
            salesGrowthRange = {
              low: ROUND1(((resolved.low - prevSalesRange.mid) / prevSalesRange.mid) * 100),
              mid: ROUND1(((resolved.mid - prevSalesRange.mid) / prevSalesRange.mid) * 100),
              high: ROUND1(((resolved.high - prevSalesRange.mid) / prevSalesRange.mid) * 100),
            };
          }
        }
      }
    } else if (prevSalesRange.mid !== null) {
      sales = { ...prevSalesRange };
    }

    // 2) OPM % & Operating Profit (EBITDA) Range
    let opmPct: ProjectedRangeValue = opmEntry
      ? {
          low: ROUND1(opmEntry.currentRange.low),
          mid: ROUND1(opmEntry.currentRange.mid),
          high: ROUND1(opmEntry.currentRange.high),
        }
      : baseline.opmPct !== null
        ? { low: baseline.opmPct, mid: baseline.opmPct, high: baseline.opmPct }
        : emptyRange();

    // 3) Operating Profit & Expenses (prefer explicit EBITDA guidance when present)
    let operatingProfit: ProjectedRangeValue = emptyRange();
    let expenses: ProjectedRangeValue = emptyRange();
    if (ebitdaEntry) {
      if (ebitdaEntry.valueType === 'growth_pct' && prevOpRange.mid !== null) {
        operatingProfit = {
          low: Math.round((prevOpRange.low ?? prevOpRange.mid) * (1 + ebitdaEntry.currentRange.low / 100)),
          mid: Math.round(prevOpRange.mid * (1 + ebitdaEntry.currentRange.mid / 100)),
          high: Math.round((prevOpRange.high ?? prevOpRange.mid) * (1 + ebitdaEntry.currentRange.high / 100)),
        };
      } else {
        const resolved = resolveEntryToAbsoluteRange(peer, ebitdaEntry, allEntries);
        if (resolved) {
          operatingProfit = {
            low: Math.round(resolved.low),
            mid: Math.round(resolved.mid),
            high: Math.round(resolved.high),
          };
        }
      }
      if (!opmEntry && sales.mid && sales.mid > 0 && operatingProfit.mid !== null) {
        opmPct = {
          low:
            sales.low && operatingProfit.low !== null
              ? ROUND1((operatingProfit.low / sales.low) * 100)
              : null,
          mid: ROUND1((operatingProfit.mid / sales.mid) * 100),
          high:
            sales.high && operatingProfit.high !== null
              ? ROUND1((operatingProfit.high / sales.high) * 100)
              : null,
        };
      }
      if (sales.mid !== null && operatingProfit.mid !== null) {
        expenses = {
          low:
            sales.low !== null && operatingProfit.low !== null
              ? Math.round(sales.low - operatingProfit.low)
              : null,
          mid: Math.round(sales.mid - operatingProfit.mid),
          high:
            sales.high !== null && operatingProfit.high !== null
              ? Math.round(sales.high - operatingProfit.high)
              : null,
        };
      }
    } else if (sales.mid !== null && opmPct.mid !== null) {
      operatingProfit = {
        low:
          sales.low !== null && opmPct.low !== null
            ? Math.round((sales.low * opmPct.low) / 100)
            : null,
        mid: Math.round((sales.mid * opmPct.mid) / 100),
        high:
          sales.high !== null && opmPct.high !== null
            ? Math.round((sales.high * opmPct.high) / 100)
            : null,
      };
      expenses = {
        low:
          sales.low !== null && operatingProfit.low !== null
            ? Math.round(sales.low - operatingProfit.low)
            : null,
        mid: Math.round(sales.mid - (operatingProfit.mid ?? 0)),
        high:
          sales.high !== null && operatingProfit.high !== null
            ? Math.round(sales.high - operatingProfit.high)
            : null,
      };
    }

    // 4) & 5) Net Profit and EPS Ranges
    const { netProfit, eps } = resolveProjectedNetProfitAndEps({
      peer,
      allEntries,
      patEntry,
      epsEntry,
      prevOpRange,
      prevNpRange,
      prevEpsRange,
      operatingProfit,
    });

    // Latest revision direction across this horizon's entries (preferring non-initial raised/lowered updates)
    const entryDirections = [salesEntry, ebitdaEntry, patEntry, opmEntry, epsEntry]
      .filter((e): e is GuidancePeriodEntry => Boolean(e))
      .map((e) => recomputeRevisionDirections(e.revisions).slice(-1)[0]?.direction ?? null)
      .filter((d): d is GuidanceRevisionDirection => Boolean(d));

    const latestDirection: GuidanceRevisionDirection | null =
      entryDirections.find((d) => d === 'raised' || d === 'lowered') ??
      entryDirections.find((d) => d !== 'initial') ??
      entryDirections[0] ??
      null;

    columns.push({
      horizonLabel,
      periodEndDate: group.periodEndDate,
      basisNote,
      sales,
      expenses,
      operatingProfit,
      opmPct,
      netProfit,
      eps,
      salesGrowthRange,
      latestDirection,
    });

    if (sales.mid !== null) prevSalesRange = sales;
    if (operatingProfit.mid !== null) prevOpRange = operatingProfit;
    if (netProfit.mid !== null) prevNpRange = netProfit;
    if (eps.mid !== null) prevEpsRange = eps;
  }

  return columns;
}

/**
 * Computes Forward P/E and Forward EV/EBITDA multiples per guided forward FY horizon
 * using current Market Cap / CMP + Latest Borrowings (or guided debt) and cascading
 * forward projections derived from management guidance.
 */
export function computePeerForwardValuation(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): PeerForwardValuationSummary {
  const isBank = isBankOrFinancePeer(peer);
  const trailingEvEbitda = computeTrailingEvEbitda(peer);
  const mcapCr =
    peer.screener.topRatios.marketCapCr !== null &&
    Number.isFinite(peer.screener.topRatios.marketCapCr) &&
    peer.screener.topRatios.marketCapCr > 0
      ? peer.screener.topRatios.marketCapCr
      : null;
  const currentPrice =
    peer.latestPrice !== null && Number.isFinite(peer.latestPrice) && peer.latestPrice > 0
      ? peer.latestPrice
      : peer.screener.topRatios.currentPrice !== null &&
          Number.isFinite(peer.screener.topRatios.currentPrice) &&
          peer.screener.topRatios.currentPrice > 0
        ? peer.screener.topRatios.currentPrice
        : null;
  const latestBorrowings = getLatestBorrowingsCr(peer);
  const enterpriseValueCr =
    !isBank && mcapCr !== null ? ROUND2(mcapCr + Math.max(0, latestBorrowings ?? 0)) : null;

  const cols = computeProjectedColumnsFromGuidance(peer, guidance);
  if (cols.length === 0) {
    return {
      horizonLabel: null,
      forwardPe: null,
      forwardEvEbitda: null,
      trailingEvEbitda,
      marketCapCr: mcapCr,
      enterpriseValueCr,
      horizons: [],
    };
  }

  const allEntries = guidance?.entries ?? [];
  const horizons: ForwardValuationHorizon[] = cols.map((col) =>
    computeForwardValuationHorizon({
      peer,
      col,
      allEntries,
      isBank,
      mcapCr,
      currentPrice,
      latestBorrowings,
    }),
  );

  const primaryHorizon =
    horizons.find((h) => h.forwardPe !== null || h.forwardEvEbitda !== null) ?? horizons[0] ?? null;

  return {
    horizonLabel: primaryHorizon?.horizonLabel ?? null,
    forwardPe: primaryHorizon?.forwardPe ?? null,
    forwardEvEbitda: primaryHorizon?.forwardEvEbitda ?? null,
    trailingEvEbitda,
    marketCapCr: mcapCr,
    enterpriseValueCr,
    horizons,
  };
}
