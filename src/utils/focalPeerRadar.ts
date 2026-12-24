import type { CompanyPeerData } from '../types/financial.ts';
import { getLatestTtmBaseline } from './valuation.ts';
import {
  FUNDAMENTAL_RADAR_AXES,
  computeFundamentalYoYGrowth,
  normalizeToHundred,
  round1,
  type FocalVsPeerRadarData,
  type FundamentalPeerRawMetrics,
  type FundamentalRadarAxisKey,
  type FundamentalRadarAxisMeta,
  type FundamentalRadarAxisPoint,
} from './focalPeerRadarHelpers.ts';

export {
  FUNDAMENTAL_RADAR_AXES,
  computeFundamentalYoYGrowth,
  type FocalVsPeerRadarData,
  type FundamentalPeerRawMetrics,
  type FundamentalRadarAxisKey,
  type FundamentalRadarAxisMeta,
  type FundamentalRadarAxisPoint,
};

/**
 * Extracts OPM %, Sales Growth (YoY %), EPS Growth (YoY %), RoCE %, and ROE %
 * for every active peer and computes a 0–100 normalized radar comparison between
 * the focal stock and the arithmetic average of the remaining peer group.
 */
export function computeFocalVsPeerRadar(
  peers: ReadonlyArray<CompanyPeerData>,
  focalTicker: string | null,
): FocalVsPeerRadarData {
  if (peers.length === 0) {
    return {
      focalTicker: null,
      focalCompanyName: null,
      peerGroupCount: 0,
      isSinglePeer: true,
      hasAnyMetricData: false,
      beatsPeerAvgCount: 0,
      comparableMetricCount: 0,
      axes: [],
      peerMetrics: [],
    };
  }

  const focalPeer =
    (focalTicker ? peers.find((p) => p.ticker === focalTicker) : null) ?? peers[0];
  const resolvedFocalTicker = focalPeer.ticker;
  const peerGroupCount = Math.max(0, peers.length - 1);

  const peerMetrics: FundamentalPeerRawMetrics[] = peers.map((peer) => {
    const baseline = getLatestTtmBaseline(peer);
    const ratios = peer.screener.topRatios;
    const opm =
      baseline.opmPct !== null && Number.isFinite(baseline.opmPct)
        ? round1(baseline.opmPct)
        : null;
    const salesGrowth = computeFundamentalYoYGrowth(peer, ['sales', 'revenue']);
    const epsGrowth = computeFundamentalYoYGrowth(peer, ['eps in rs', 'eps']);
    const roce =
      ratios.rocePct !== null && Number.isFinite(ratios.rocePct) ? round1(ratios.rocePct) : null;
    const roe =
      ratios.roePct !== null && Number.isFinite(ratios.roePct) ? round1(ratios.roePct) : null;

    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      opm,
      sales_growth: salesGrowth,
      eps_growth: epsGrowth,
      roce,
      roe,
    };
  });

  const focalMetrics = peerMetrics.find((pm) => pm.ticker === resolvedFocalTicker)!;
  const otherPeerMetrics = peerMetrics.filter((pm) => pm.ticker !== resolvedFocalTicker);

  let hasAnyMetricData = false;
  let beatsPeerAvgCount = 0;
  let comparableMetricCount = 0;

  const axes: FundamentalRadarAxisPoint[] = FUNDAMENTAL_RADAR_AXES.map((axis) => {
    const validAll = peerMetrics
      .map((pm) => pm[axis.key])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const minRaw = validAll.length > 0 ? Math.min(...validAll) : null;
    const maxRaw = validAll.length > 0 ? Math.max(...validAll) : null;
    if (validAll.length > 0) {
      hasAnyMetricData = true;
    }

    const otherValid = otherPeerMetrics
      .map((pm) => pm[axis.key])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const peerAvgRaw =
      otherValid.length > 0
        ? round1(otherValid.reduce((sum, v) => sum + v, 0) / otherValid.length)
        : null;

    const focalRaw = focalMetrics[axis.key];

    const focalScore =
      focalRaw !== null && minRaw !== null && maxRaw !== null
        ? normalizeToHundred(focalRaw, minRaw, maxRaw)
        : 0;

    const peerAvgScore =
      peerAvgRaw !== null && minRaw !== null && maxRaw !== null
        ? normalizeToHundred(peerAvgRaw, minRaw, maxRaw)
        : 0;

    const deltaRaw =
      focalRaw !== null && peerAvgRaw !== null ? round1(focalRaw - peerAvgRaw) : null;

    if (deltaRaw !== null) {
      comparableMetricCount++;
      if (deltaRaw > 0) {
        beatsPeerAvgCount++;
      }
    }

    const rawByTicker: Record<string, number | null> = {};
    const scoresByTicker: Record<string, number | null> = {};

    const point: FundamentalRadarAxisPoint = {
      axisKey: axis.key,
      axisLabel: axis.label,
      shortLabel: axis.shortLabel,
      isGrowth: axis.isGrowth,
      minRaw,
      maxRaw,
      focalRaw,
      focalScore,
      focalHasData: focalRaw !== null,
      peerAvgRaw,
      peerAvgScore,
      peerAvgHasData: peerAvgRaw !== null,
      peerAvgCount: otherValid.length,
      deltaRaw,
      rawByTicker,
      scoresByTicker,
    };

    for (const pm of peerMetrics) {
      const raw = pm[axis.key];
      rawByTicker[pm.ticker] = raw;
      const score =
        raw !== null && minRaw !== null && maxRaw !== null
          ? normalizeToHundred(raw, minRaw, maxRaw)
          : null;
      scoresByTicker[pm.ticker] = score;
      point[pm.ticker] = score ?? 0;
    }

    return point;
  });

  return {
    focalTicker: resolvedFocalTicker,
    focalCompanyName: focalPeer.companyName,
    peerGroupCount,
    isSinglePeer: peers.length <= 1,
    hasAnyMetricData,
    beatsPeerAvgCount,
    comparableMetricCount,
    axes,
    peerMetrics,
  };
}
