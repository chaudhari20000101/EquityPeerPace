import type { CompanyPeerData, MetricKey } from '../../types/financial.ts';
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

export { computeGuidanceProjection, computeWeeklyPeSeries } from './guidanceProjection.ts';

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
