import type {
  CompanyPeerData,
  ManagementGuidance,
  ProjectedFinancials,
  WeeklyPePoint,
} from '../../types/financial.ts';
import {
  buildStepSeriesFromTable,
  getLatestTtmBaseline,
  lookupLatestAtOrBefore,
} from './tableHelpers.ts';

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
