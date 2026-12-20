import type {
  CompanyPeerData,
  ForwardValuationHorizon,
  ForwardValuationRange,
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
  normalizeGuidanceRange,
  recomputeRevisionDirections,
} from './guidanceMeta.ts';
import {
  resolveEntryToAbsoluteRange,
  resolveGuidancePeriodDate,
} from './guidanceScoring.ts';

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
    const t = guidance.targets;
    const hasAnyTarget =
      t.salesGrowthPct !== null ||
      t.opmPct !== null ||
      t.netProfitGrowthPct !== null ||
      t.epsTarget !== null;
    if (!hasAnyTarget) return [];

    const fallbackDate = resolveGuidancePeriodDate(guidance.horizonLabel || 'FY27E', 'yearly');
    const syntheticEntries: GuidancePeriodEntry[] = [];
    if (t.salesGrowthPct !== null) {
      syntheticEntries.push({
        id: 'legacy-sales',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: guidance.horizonLabel || 'FY27E',
        periodEndDate: fallbackDate,
        valueType: 'growth_pct',
        currentRange: normalizeGuidanceRange(t.salesGrowthPct, t.salesGrowthPct),
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      });
    }
    if (t.opmPct !== null) {
      syntheticEntries.push({
        id: 'legacy-opm',
        metric: 'opm',
        frequency: 'yearly',
        periodLabel: guidance.horizonLabel || 'FY27E',
        periodEndDate: fallbackDate,
        valueType: 'margin_pct',
        currentRange: normalizeGuidanceRange(t.opmPct, t.opmPct),
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      });
    }
    if (t.netProfitGrowthPct !== null) {
      syntheticEntries.push({
        id: 'legacy-pat',
        metric: 'net_profit',
        frequency: 'yearly',
        periodLabel: guidance.horizonLabel || 'FY27E',
        periodEndDate: fallbackDate,
        valueType: 'growth_pct',
        currentRange: normalizeGuidanceRange(t.netProfitGrowthPct, t.netProfitGrowthPct),
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      });
    }
    if (t.epsTarget !== null) {
      syntheticEntries.push({
        id: 'legacy-eps',
        metric: 'eps',
        frequency: 'yearly',
        periodLabel: guidance.horizonLabel || 'FY27E',
        periodEndDate: fallbackDate,
        valueType: 'eps_inr',
        currentRange: normalizeGuidanceRange(t.epsTarget, t.epsTarget),
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      });
    }
    horizonMap.set(guidance.horizonLabel || 'FY27E', {
      periodEndDate: fallbackDate,
      entries: syntheticEntries,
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

    // 4) Net Profit Range
    let netProfit: ProjectedRangeValue = emptyRange();
    if (patEntry) {
      if (patEntry.valueType === 'growth_pct' && prevNpRange.mid !== null) {
        const baseL = prevNpRange.low ?? prevNpRange.mid;
        const baseH = prevNpRange.high ?? prevNpRange.mid;
        netProfit = {
          low: Math.round(baseL * (1 + patEntry.currentRange.low / 100)),
          mid: Math.round(prevNpRange.mid * (1 + patEntry.currentRange.mid / 100)),
          high: Math.round(baseH * (1 + patEntry.currentRange.high / 100)),
        };
      } else {
        const resolved = resolveEntryToAbsoluteRange(peer, patEntry, allEntries);
        if (resolved) {
          netProfit = {
            low: Math.round(resolved.low),
            mid: Math.round(resolved.mid),
            high: Math.round(resolved.high),
          };
        }
      }
    } else if (
      prevNpRange.mid !== null &&
      prevOpRange.mid !== null &&
      prevOpRange.mid > 0 &&
      operatingProfit.mid !== null
    ) {
      const ratioL =
        operatingProfit.low !== null && prevOpRange.low && prevOpRange.low > 0
          ? operatingProfit.low / prevOpRange.low
          : operatingProfit.mid / prevOpRange.mid;
      const ratioM = operatingProfit.mid / prevOpRange.mid;
      const ratioH =
        operatingProfit.high !== null && prevOpRange.high && prevOpRange.high > 0
          ? operatingProfit.high / prevOpRange.high
          : operatingProfit.mid / prevOpRange.mid;
      netProfit = {
        low: Math.round((prevNpRange.low ?? prevNpRange.mid) * ratioL),
        mid: Math.round(prevNpRange.mid * ratioM),
        high: Math.round((prevNpRange.high ?? prevNpRange.mid) * ratioH),
      };
    }

    // 5) EPS Range
    let eps: ProjectedRangeValue = emptyRange();
    if (epsEntry) {
      if (epsEntry.valueType === 'growth_pct' && prevEpsRange.mid !== null) {
        eps = {
          low: ROUND2((prevEpsRange.low ?? prevEpsRange.mid) * (1 + epsEntry.currentRange.low / 100)),
          mid: ROUND2(prevEpsRange.mid * (1 + epsEntry.currentRange.mid / 100)),
          high: ROUND2((prevEpsRange.high ?? prevEpsRange.mid) * (1 + epsEntry.currentRange.high / 100)),
        };
      } else {
        const resolved = resolveEntryToAbsoluteRange(peer, epsEntry, allEntries);
        if (resolved) {
          eps = {
            low: ROUND2(resolved.low),
            mid: ROUND2(resolved.mid),
            high: ROUND2(resolved.high),
          };
        }
      }
    } else if (
      prevEpsRange.mid !== null &&
      prevNpRange.mid !== null &&
      prevNpRange.mid !== 0 &&
      netProfit.mid !== null
    ) {
      eps = {
        low:
          netProfit.low !== null
            ? ROUND2((prevEpsRange.low ?? prevEpsRange.mid) * (netProfit.low / (prevNpRange.low || prevNpRange.mid)))
            : null,
        mid: ROUND2(prevEpsRange.mid * (netProfit.mid / prevNpRange.mid)),
        high:
          netProfit.high !== null
            ? ROUND2((prevEpsRange.high ?? prevEpsRange.mid) * (netProfit.high / (prevNpRange.high || prevNpRange.mid)))
            : null,
      };
    }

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

  const normalizeMultipleRange = (
    rawA: number | null,
    rawMid: number | null,
    rawB: number | null,
    maxValid: number,
  ): ForwardValuationRange | null => {
    if (rawMid === null || !Number.isFinite(rawMid) || rawMid <= 0 || rawMid > maxValid) {
      return null;
    }
    const candidates = [rawA, rawMid, rawB].filter(
      (v): v is number => v !== null && Number.isFinite(v) && v > 0 && v <= maxValid,
    );
    const low = ROUND2(Math.min(...candidates, rawMid));
    const high = ROUND2(Math.max(...candidates, rawMid));
    return {
      low,
      mid: ROUND2(rawMid),
      high,
    };
  };

  const allEntries = guidance?.entries ?? [];
  const horizons: ForwardValuationHorizon[] = cols.map((col) => {
    // 1) Forward P/E: prefer Price / Guided EPS; fallback to Market Cap / Guided PAT
    let forwardPe: ForwardValuationRange | null = null;
    let peBasis = '';

    if (currentPrice !== null && col.eps.mid !== null && col.eps.mid > 0.05) {
      const midPe = currentPrice / col.eps.mid;
      const fromHighEps =
        col.eps.high !== null && col.eps.high > 0.05 ? currentPrice / col.eps.high : midPe;
      const fromLowEps =
        col.eps.low !== null && col.eps.low > 0.05 ? currentPrice / col.eps.low : midPe;
      forwardPe = normalizeMultipleRange(fromHighEps, midPe, fromLowEps, 500);
      if (forwardPe) {
        peBasis = `CMP ₹${ROUND1(currentPrice)} ÷ ${col.horizonLabel} EPS ₹${ROUND1(col.eps.mid)}`;
      }
    } else if (mcapCr !== null && col.netProfit.mid !== null && col.netProfit.mid > 0.5) {
      const midPe = mcapCr / col.netProfit.mid;
      const fromHighPat =
        col.netProfit.high !== null && col.netProfit.high > 0.5
          ? mcapCr / col.netProfit.high
          : midPe;
      const fromLowPat =
        col.netProfit.low !== null && col.netProfit.low > 0.5
          ? mcapCr / col.netProfit.low
          : midPe;
      forwardPe = normalizeMultipleRange(fromHighPat, midPe, fromLowPat, 500);
      if (forwardPe) {
        peBasis = `MCap ₹${Math.round(mcapCr)} Cr ÷ ${col.horizonLabel} PAT ₹${Math.round(col.netProfit.mid)} Cr`;
      }
    }

    // 2) Forward EV/EBITDA (non-bank peers only)
    let forwardEvEbitda: ForwardValuationRange | null = null;
    let evBasis = '';

    if (!isBank && mcapCr !== null && col.operatingProfit.mid !== null && col.operatingProfit.mid > 0) {
      // Check if management guided borrowings for this horizon; else use latest borrowings
      const debtEntry = allEntries.find(
        (e) =>
          !e.isHistorical &&
          e.metric === 'borrowings' &&
          e.periodLabel.toLowerCase() === col.horizonLabel.toLowerCase(),
      );
      const resolvedDebt = debtEntry
        ? resolveEntryToAbsoluteRange(peer, debtEntry, allEntries)?.mid ?? latestBorrowings ?? 0
        : latestBorrowings ?? 0;
      const horizonEv = Math.max(0, mcapCr + Math.max(0, resolvedDebt));
      const midEv = horizonEv / col.operatingProfit.mid;
      const fromHighEbitda =
        col.operatingProfit.high !== null && col.operatingProfit.high > 0
          ? horizonEv / col.operatingProfit.high
          : midEv;
      const fromLowEbitda =
        col.operatingProfit.low !== null && col.operatingProfit.low > 0
          ? horizonEv / col.operatingProfit.low
          : midEv;
      forwardEvEbitda = normalizeMultipleRange(fromHighEbitda, midEv, fromLowEbitda, 250);
      if (forwardEvEbitda) {
        evBasis = `EV ₹${Math.round(horizonEv)} Cr ÷ ${col.horizonLabel} EBITDA ₹${Math.round(col.operatingProfit.mid)} Cr`;
      }
    }

    const basisNote = [peBasis, evBasis].filter(Boolean).join(' · ') || col.basisNote;

    return {
      horizonLabel: col.horizonLabel,
      periodEndDate: col.periodEndDate,
      forwardPe,
      forwardEvEbitda,
      projectedEpsMid: col.eps.mid,
      projectedNetProfitMid: col.netProfit.mid,
      projectedEbitdaMid: col.operatingProfit.mid,
      basisNote,
    };
  });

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
