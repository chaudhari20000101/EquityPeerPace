import type {
  CompanyPeerData,
  ManagementGuidance,
  MetricKey,
  ProjectedFinancials,
  WeeklyPePoint,
} from '../../types/financial.ts';
import {
  buildStepSeriesFromTable,
  getLatestBorrowingsCr,
  getLatestTtmBaseline,
  isBankOrFinancePeer,
  lookupLatestAtOrBefore,
  lookupWeeklyPriceNearTimestamp,
  type DatedPoint,
} from './tableHelpers.ts';
import { applyReportingLag, parsePeriodEndMs } from './timelineAndZoom.ts';
import {
  buildBookEquitySeries,
  buildSplitAdjustedSharesLookup,
} from './valuationSeriesHelpers.ts';

export function computeWeeklyPeSeries(
  peer: CompanyPeerData,
  reportingLagDays = 45,
): WeeklyPePoint[] {
  const ttmEpsSeries = buildStepSeriesFromTable(
    peer.screener.quarters,
    ['eps in rs', 'eps'],
    reportingLagDays,
    4,
  );

  const annualEpsSeries = buildStepSeriesFromTable(
    peer.screener.profitLoss,
    ['eps in rs', 'eps'],
    reportingLagDays,
    1,
  );

  const weeklySeries: WeeklyPePoint[] = [];

  for (const pt of peer.weeklyPrices) {
    const eps =
      lookupLatestAtOrBefore(ttmEpsSeries, pt.timestamp) ??
      lookupLatestAtOrBefore(annualEpsSeries, pt.timestamp);

    if (eps !== null && eps > 0.05) {
      const pe = pt.close / eps;
      if (Number.isFinite(pe) && pe > 1 && pe <= 350) {
        weeklySeries.push({
          date: pt.date,
          pe: Math.round(pe * 100) / 100,
        });
      }
    }
  }

  return weeklySeries;
}

export function computeGuidanceProjection(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): ProjectedFinancials | null {
  if (!guidance) return null;

  const { salesGrowthPct, opmPct, netProfitGrowthPct, epsTarget } = guidance.targets;
  const hasExplicitGuidance =
    salesGrowthPct !== null ||
    opmPct !== null ||
    netProfitGrowthPct !== null ||
    epsTarget !== null;

  if (!hasExplicitGuidance) return null;

  const baseline = getLatestTtmBaseline(peer);

  const projectedSales =
    salesGrowthPct !== null && baseline.sales !== null
      ? Math.round(baseline.sales * (1 + salesGrowthPct / 100))
      : null;

  const projectedOpmPct =
    opmPct !== null ? opmPct : salesGrowthPct !== null ? baseline.opmPct : null;

  const projectedOperatingProfit =
    projectedSales !== null && projectedOpmPct !== null
      ? Math.round((projectedSales * projectedOpmPct) / 100)
      : opmPct !== null && baseline.sales !== null
        ? Math.round((baseline.sales * opmPct) / 100)
        : salesGrowthPct !== null && baseline.operatingProfit !== null
          ? Math.round(baseline.operatingProfit * (1 + salesGrowthPct / 100))
          : null;

  const projectedExpenses =
    projectedSales !== null && projectedOperatingProfit !== null
      ? Math.round(projectedSales - projectedOperatingProfit)
      : null;

  let projectedNetProfit: number | null = null;
  let projectedEps: number | null = null;

  if (epsTarget !== null) {
    projectedEps = epsTarget;
    if (baseline.eps && baseline.eps > 0 && baseline.netProfit !== null) {
      projectedNetProfit = Math.round(baseline.netProfit * (projectedEps / baseline.eps));
    }
  } else if (netProfitGrowthPct !== null) {
    const npMult = 1 + netProfitGrowthPct / 100;
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * npMult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * npMult * 100) / 100 : null;
  } else if (
    projectedOperatingProfit !== null &&
    baseline.operatingProfit !== null &&
    baseline.operatingProfit > 0
  ) {
    const earningsMult = Math.max(
      0.2,
      Math.min(3.5, projectedOperatingProfit / baseline.operatingProfit),
    );
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * earningsMult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * earningsMult * 100) / 100 : null;
  } else if (salesGrowthPct !== null) {
    const mult = 1 + salesGrowthPct / 100;
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * mult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * mult * 100) / 100 : null;
  }

  const impliedSalesGrowthPct =
    baseline.sales && baseline.sales > 0 && projectedSales !== null
      ? Math.round(((projectedSales - baseline.sales) / baseline.sales) * 1000) / 10
      : salesGrowthPct;

  const impliedNetProfitGrowthPct =
    baseline.netProfit && baseline.netProfit > 0 && projectedNetProfit !== null
      ? Math.round(((projectedNetProfit - baseline.netProfit) / baseline.netProfit) * 1000) / 10
      : netProfitGrowthPct;

  return {
    horizonLabel: guidance.horizonLabel || 'Next 12M',
    baseSales: baseline.sales,
    baseOperatingProfit: baseline.operatingProfit,
    baseOpmPct: baseline.opmPct,
    baseNetProfit: baseline.netProfit,
    baseEps: baseline.eps,
    projectedSales,
    projectedExpenses,
    projectedOperatingProfit,
    projectedOpmPct,
    projectedNetProfit,
    projectedEps,
    impliedSalesGrowthPct,
    impliedNetProfitGrowthPct,
    basisNote: guidance.isUserCustomized
      ? 'Custom Analyst Guidance'
      : 'Extracted Management Guidance',
  };
}

export function computeValuationSeriesForPeer(
  peer: CompanyPeerData,
  metric: MetricKey,
  reportingLagDays: number,
): DatedPoint[] {
  if (peer.weeklyPrices.length === 0) return [];

  const round2 = (v: number) => Math.round(v * 100) / 100;

  if (metric === 'val_q_pe' || metric === 'val_fwd_pe') {
    const ttmEps = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['eps in rs', 'eps'],
      reportingLagDays,
      4,
    );
    const out: DatedPoint[] = [];
    for (const pt of ttmEps) {
      if (pt.value <= 0.05) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      if (price === null) continue;
      const pe = price / pt.value;
      if (Number.isFinite(pe) && pe > 0 && pe <= 500) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(pe), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  const getSharesCr = buildSplitAdjustedSharesLookup(peer, reportingLagDays);

  if (metric === 'val_q_ev_ebitda' || metric === 'val_fwd_ev_ebitda') {
    const ebitdaSeries = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['operating profit'],
      reportingLagDays,
      4,
    );
    const borrowingsSeries = buildStepSeriesFromTable(
      peer.screener.balanceSheet,
      ['borrowings', 'borrowing'],
      reportingLagDays,
      1,
    );
    if (ebitdaSeries.length === 0 || borrowingsSeries.length === 0) return [];

    const out: DatedPoint[] = [];
    for (const pt of ebitdaSeries) {
      if (pt.value <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      const sharesCr = getSharesCr(pt.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const debt = lookupLatestAtOrBefore(borrowingsSeries, pt.effectiveMs) ?? borrowingsSeries[0].value;
      const evCr = price * sharesCr + Math.max(0, debt);
      const ratio = evCr / pt.value;
      if (Number.isFinite(ratio) && ratio > 0 && ratio <= 250) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(ratio), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  if (metric === 'val_q_pb') {
    const bookEquitySeries = buildBookEquitySeries(peer, reportingLagDays, false);
    if (bookEquitySeries.length === 0) return [];

    const quarterDates: { effectiveMs: number; periodLabel: string }[] = [];
    for (const rawCol of peer.screener.quarters.columns) {
      const trimmed = rawCol.trim();
      const periodMs = parsePeriodEndMs(trimmed);
      if (periodMs !== null) {
        quarterDates.push({
          effectiveMs: applyReportingLag(periodMs, reportingLagDays),
          periodLabel: trimmed.replace(/\s*\([^)]*\)$/, '').trim(),
        });
      }
    }
    quarterDates.sort((a, b) => a.effectiveMs - b.effectiveMs);

    const anchorDates =
      quarterDates.length > 0
        ? quarterDates
        : bookEquitySeries.map((pt) => ({
            effectiveMs: pt.effectiveMs,
            periodLabel: pt.periodLabel,
          }));

    const out: DatedPoint[] = [];
    for (const anchor of anchorDates) {
      const bookEquity = lookupLatestAtOrBefore(bookEquitySeries, anchor.effectiveMs);
      if (bookEquity === null || bookEquity <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, anchor.effectiveMs);
      const sharesCr = getSharesCr(anchor.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const pb = (price * sharesCr) / bookEquity;
      if (Number.isFinite(pb) && pb > 0 && pb <= 250) {
        out.push({
          effectiveMs: anchor.effectiveMs,
          value: round2(pb),
          periodLabel: anchor.periodLabel,
        });
      }
    }
    return out;
  }

  if (metric === 'val_q_mcap_sales') {
    const salesSeries = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['sales', 'revenue'],
      reportingLagDays,
      4,
    );
    if (salesSeries.length === 0) return [];

    const out: DatedPoint[] = [];
    for (const pt of salesSeries) {
      if (pt.value <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      const sharesCr = getSharesCr(pt.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const ratio = (price * sharesCr) / pt.value;
      if (Number.isFinite(ratio) && ratio > 0 && ratio <= 250) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(ratio), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  return [];
}

export function computeTrailingEvEbitda(peer: CompanyPeerData): number | null {
  if (isBankOrFinancePeer(peer)) return null;
  const mcapCr = peer.screener.topRatios.marketCapCr;
  const baseline = getLatestTtmBaseline(peer);
  if (mcapCr === null || !Number.isFinite(mcapCr) || mcapCr <= 0) return null;
  if (
    baseline.operatingProfit === null ||
    !Number.isFinite(baseline.operatingProfit) ||
    baseline.operatingProfit <= 0
  ) {
    return null;
  }
  const borrowings = getLatestBorrowingsCr(peer);
  const evCr = mcapCr + Math.max(0, borrowings ?? 0);
  const ratio = evCr / baseline.operatingProfit;
  if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 250) return null;
  return Math.round(ratio * 100) / 100;
}
