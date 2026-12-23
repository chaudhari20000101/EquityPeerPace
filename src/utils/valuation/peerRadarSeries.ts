import type {
  CompanyPeerData,
  PeerRadarAxisKey,
  PeerRadarAxisPoint,
  PeerRadarChartData,
  PeerRadarRawMetrics,
} from '../../types/financial.ts';
import { findRowByKeywords, getLatestTtmBaseline } from './tableHelpers.ts';
import { parsePeriodEndMs } from './timelineAndZoom.ts';

const RADAR_AXES: {
  key: PeerRadarAxisKey;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'revenue_growth', label: 'Revenue Growth', shortLabel: 'Rev Growth' },
  { key: 'opm', label: 'OPM', shortLabel: 'OPM %' },
  { key: 'net_profit_margin', label: 'Net Profit Margin', shortLabel: 'NPM %' },
  { key: 'eps_growth', label: 'EPS Growth', shortLabel: 'EPS Growth' },
];

function computeYoYGrowthPctFromTables(
  peer: CompanyPeerData,
  keywords: string[],
): number | null {
  // 1) Prefer trailing 4Q sum vs prior 4Q sum when >= 8 dated quarterly columns exist
  const qTable = peer.screener.quarters;
  const qRow = findRowByKeywords(qTable, keywords);
  if (qRow) {
    const datedVals: { ms: number; val: number }[] = [];
    for (let i = 0; i < qTable.columns.length; i++) {
      const ms = parsePeriodEndMs(qTable.columns[i]);
      const val = qRow.values[i];
      if (ms !== null && typeof val === 'number' && Number.isFinite(val)) {
        datedVals.push({ ms, val });
      }
    }
    datedVals.sort((a, b) => a.ms - b.ms);
    if (datedVals.length >= 8) {
      const recent4 = datedVals.slice(-4).reduce((sum, p) => sum + p.val, 0);
      const prior4 = datedVals.slice(-8, -4).reduce((sum, p) => sum + p.val, 0);
      if (Math.abs(prior4) > 0.001) {
        return Math.round(((recent4 - prior4) / Math.abs(prior4)) * 1000) / 10;
      }
    }
  }

  // 2) Fallback to latest two dated annual Profit & Loss columns (or TTM vs latest FY if distinct)
  const plTable = peer.screener.profitLoss;
  const plRow = findRowByKeywords(plTable, keywords);
  if (!plRow) return null;

  const datedAnnual: { ms: number; val: number }[] = [];
  for (let i = 0; i < plTable.columns.length; i++) {
    const ms = parsePeriodEndMs(plTable.columns[i]);
    const val = plRow.values[i];
    if (ms !== null && typeof val === 'number' && Number.isFinite(val)) {
      datedAnnual.push({ ms, val });
    }
  }
  datedAnnual.sort((a, b) => a.ms - b.ms);

  if (datedAnnual.length >= 2) {
    const curr = datedAnnual[datedAnnual.length - 1].val;
    const prev = datedAnnual[datedAnnual.length - 2].val;
    if (Math.abs(prev) > 0.001) {
      return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
    }
  }

  return null;
}

/**
 * Extracts Revenue Growth (YoY %), OPM (%), Net Profit Margin (%), and EPS Growth (YoY %)
 * for every active peer and normalizes each axis onto a peer-relative 0–100 scale.
 * Edge cases:
 *  - Single peer or identical values across peers => neutral score 50
 *  - Missing metric for a peer => null (preserves valid peer bounds without NaN)
 */
export function computePeerRadarMetrics(peers: CompanyPeerData[]): PeerRadarChartData {
  const peerMetrics: PeerRadarRawMetrics[] = peers.map((peer) => {
    const baseline = getLatestTtmBaseline(peer);
    const revenueGrowth = computeYoYGrowthPctFromTables(peer, ['sales', 'revenue']);
    const opm =
      baseline.opmPct !== null && Number.isFinite(baseline.opmPct)
        ? Math.round(baseline.opmPct * 10) / 10
        : null;
    const netProfitMargin =
      baseline.sales !== null &&
      baseline.sales > 0 &&
      baseline.netProfit !== null &&
      Number.isFinite(baseline.netProfit)
        ? Math.round((baseline.netProfit / baseline.sales) * 1000) / 10
        : null;
    const epsGrowth = computeYoYGrowthPctFromTables(peer, ['eps in rs', 'eps']);

    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      revenue_growth: revenueGrowth,
      opm,
      net_profit_margin: netProfitMargin,
      eps_growth: epsGrowth,
    };
  });

  let hasAnyMetricData = false;

  const axes: PeerRadarAxisPoint[] = RADAR_AXES.map((axis) => {
    const validVals = peerMetrics
      .map((pm) => pm[axis.key])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const minRaw = validVals.length > 0 ? Math.min(...validVals) : null;
    const maxRaw = validVals.length > 0 ? Math.max(...validVals) : null;

    if (validVals.length > 0) {
      hasAnyMetricData = true;
    }

    const rawByTicker: Record<string, number | null> = {};
    const scoresByTicker: Record<string, number | null> = {};

    const point: PeerRadarAxisPoint = {
      axisKey: axis.key,
      axisLabel: axis.label,
      shortLabel: axis.shortLabel,
      minRaw,
      maxRaw,
      rawByTicker,
      scoresByTicker,
    };

    for (const pm of peerMetrics) {
      const rawVal = pm[axis.key];
      rawByTicker[pm.ticker] = rawVal;

      let score: number | null = null;
      if (rawVal !== null && minRaw !== null && maxRaw !== null) {
        if (Math.abs(maxRaw - minRaw) < 1e-9) {
          score = 50;
        } else {
          score = Math.round(((rawVal - minRaw) / (maxRaw - minRaw)) * 1000) / 10;
        }
      }
      scoresByTicker[pm.ticker] = score;
      point[pm.ticker] = score ?? 0;
    }

    return point;
  });

  return {
    axes,
    peerMetrics,
    isSinglePeer: peers.length <= 1,
    hasAnyMetricData,
  };
}
