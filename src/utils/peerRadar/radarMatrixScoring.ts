import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../../types/financial.ts';
import { extractPeerCapitalReturnSummary } from '../capitalReturnTrend.ts';
import { computePeerForwardValuation } from '../guidance.ts';
import { computeMetricPercentiles } from '../peerMatrixHeatmap.ts';
import { computeTrailingEvEbitda } from '../valuation.ts';
import { extractMarginTrendMetrics } from './marginTrendExtractor.ts';
import { buildRadarBenchmarksAndAxes } from './radarMatrixAxes.ts';
import {
  DEFAULT_RADAR_PILLAR_WEIGHTS,
  type PeerRadarMatrixResult,
  type PeerRadarMatrixRow,
  type RadarMatrixPillarKey,
  type RadarMatrixPillarWeights,
  type RadarMatrixSortKey,
} from './radarMatrixTypes.ts';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function meanScores(values: Array<number | null>): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  return round1(valid.reduce((sum, v) => sum + v, 0) / valid.length);
}

function resolveSafeScore(
  pctMap: Record<string, number | null>,
  ticker: string,
  rawVal: number | null,
): number | null {
  const pct = pctMap[ticker];
  if (pct !== null && pct !== undefined) return pct;
  return rawVal !== null ? 50 : null;
}

export function sanitizePillarWeights(
  input?: Partial<RadarMatrixPillarWeights> | null,
): RadarMatrixPillarWeights {
  const clamp = (v: unknown, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : fallback;
  return {
    valuation: clamp(input?.valuation, DEFAULT_RADAR_PILLAR_WEIGHTS.valuation),
    capital_return: clamp(input?.capital_return, DEFAULT_RADAR_PILLAR_WEIGHTS.capital_return),
    margin_trend: clamp(input?.margin_trend, DEFAULT_RADAR_PILLAR_WEIGHTS.margin_trend),
    guidance: clamp(input?.guidance, DEFAULT_RADAR_PILLAR_WEIGHTS.guidance),
  };
}

export function normalizeWeightShares(
  weights: RadarMatrixPillarWeights,
): RadarMatrixPillarWeights {
  const sum =
    weights.valuation +
    weights.capital_return +
    weights.margin_trend +
    weights.guidance;
  if (sum <= 0) {
    return { ...DEFAULT_RADAR_PILLAR_WEIGHTS };
  }
  const v = Math.round((weights.valuation / sum) * 100);
  const c = Math.round((weights.capital_return / sum) * 100);
  const m = Math.round((weights.margin_trend / sum) * 100);
  const g = Math.max(0, 100 - v - c - m);
  return { valuation: v, capital_return: c, margin_trend: m, guidance: g };
}

/**
 * Computes weighted composite score strictly over non-null (rated) pillars so
 * unrated Guidance never drags down a peer's composite rating.
 */
export function computeWeightedCompositeScore(
  pillarScores: Record<RadarMatrixPillarKey, number | null>,
  weights: RadarMatrixPillarWeights,
): number | null {
  const entries = (Object.keys(pillarScores) as RadarMatrixPillarKey[])
    .map((key) => ({ score: pillarScores[key], weight: weights[key] }))
    .filter((item): item is { score: number; weight: number } =>
      item.score !== null && Number.isFinite(item.score),
    );
  if (entries.length === 0) return null;

  const activeWeightSum = entries.reduce((sum, item) => sum + item.weight, 0);
  if (activeWeightSum <= 0) {
    return round1(entries.reduce((sum, item) => sum + item.score, 0) / entries.length);
  }
  const weightedSum = entries.reduce((sum, item) => sum + item.score * item.weight, 0);
  return round1(weightedSum / activeWeightSum);
}

/**
 * Computes the multi-axis peer radar matrix across Valuation, Return on Capital,
 * Margin Trends, and Guidance Reliability for every active peer in the basket.
 */
export function computePeerRadarMatrix(
  peers: ReadonlyArray<CompanyPeerData>,
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>,
  guidanceByTicker: Record<string, ManagementGuidance> = {},
  pillarWeights?: Partial<RadarMatrixPillarWeights> | null,
): PeerRadarMatrixResult {
  const cleanWeights = sanitizePillarWeights(pillarWeights);
  const normalizedWeightShares = normalizeWeightShares(cleanWeights);

  if (peers.length === 0) {
    return {
      rows: [],
      isSinglePeer: true,
      weights: cleanWeights,
      normalizedWeightShares,
      pillarBenchmarks: { valuation: null, capital_return: null, margin_trend: null, guidance: null },
      subAxisBenchmarks: {
        pe_value: null,
        ev_ebitda_value: null,
        roce: null,
        roe: null,
        opm_level: null,
        opm_trend: null,
        guidance_hit: null,
      },
      pillarAxes: [],
      subMetricAxes: [],
      hasAnyData: false,
    };
  }

  const rawEntries = peers.map((peer, idx) => {
    const capSummary = extractPeerCapitalReturnSummary(peer, 5);
    const margin = extractMarginTrendMetrics(peer);
    const cred = credibilityByTicker[peer.ticker];
    const guid = guidanceByTicker[peer.ticker] ?? null;
    const fwd = guid
      ? computePeerForwardValuation(peer, guid)
      : { trailingEvEbitda: computeTrailingEvEbitda(peer), forwardPe: null, forwardEvEbitda: null };

    const ratios = peer.screener.topRatios;
    const posRound = (n: number | null | undefined): number | null =>
      n !== null && n !== undefined && Number.isFinite(n) && n > 0 ? round1(n) : null;

    const evaluatedCount = cred?.evaluatedCount ?? 0;
    const beatCount = cred?.beatCount ?? 0;
    const inRangeCount = cred?.inRangeCount ?? 0;

    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      peerIndex: idx,
      stockPE: posRound(ratios.stockPE),
      trailingEvEbitda: posRound(fwd.trailingEvEbitda),
      forwardPEMid: posRound(fwd.forwardPe?.mid),
      rocePct:
        ratios.rocePct !== null && Number.isFinite(ratios.rocePct)
          ? round1(ratios.rocePct)
          : capSummary.latestRoce,
      roePct:
        ratios.roePct !== null && Number.isFinite(ratios.roePct)
          ? round1(ratios.roePct)
          : capSummary.latestRoe,
      roceAvg3y: capSummary.roceAvg3y,
      roceDelta1yPp: capSummary.roceDelta1yPp,
      ttmOpmPct: margin.ttmOpmPct,
      priorOpmPct: margin.priorOpmPct,
      opmDeltaYoYPp: margin.opmDeltaYoYPp,
      opmPeriodBasis: margin.opmPeriodBasis,
      evaluatedCount,
      beatCount,
      inRangeCount,
      missedCount: cred?.missedCount ?? 0,
      hitRatePct:
        evaluatedCount > 0 ? round1(((beatCount + inRangeCount) / evaluatedCount) * 100) : null,
      managementStyle: cred?.managementStyle ?? 'Unrated',
      netRevisionTrend: cred?.netRevisionTrend ?? 'none',
      latestSalesGrowthRangeMid: cred?.latestSalesGrowthRange?.mid ?? null,
      latestSalesDirection: cred?.latestSalesDirection ?? null,
    };
  });

  const pePct = computeMetricPercentiles(
    rawEntries.map((r) => ({ ticker: r.ticker, value: r.stockPE })),
    'lower',
    true,
  );
  const evPct = computeMetricPercentiles(
    rawEntries.map((r) => ({ ticker: r.ticker, value: r.trailingEvEbitda })),
    'lower',
    true,
  );
  const rocePctMap = computeMetricPercentiles(
    rawEntries.map((r) => ({ ticker: r.ticker, value: r.rocePct })),
    'higher',
  );
  const roePctMap = computeMetricPercentiles(
    rawEntries.map((r) => ({ ticker: r.ticker, value: r.roePct })),
    'higher',
  );
  const opmLevelPct = computeMetricPercentiles(
    rawEntries.map((r) => ({ ticker: r.ticker, value: r.ttmOpmPct })),
    'higher',
  );
  const opmTrendPct = computeMetricPercentiles(
    rawEntries.map((r) => ({ ticker: r.ticker, value: r.opmDeltaYoYPp })),
    'higher',
  );

  let hasAnyData = false;

  const rows: PeerRadarMatrixRow[] = rawEntries.map((entry) => {
    const peScore = resolveSafeScore(pePct, entry.ticker, entry.stockPE);
    const evScore = resolveSafeScore(evPct, entry.ticker, entry.trailingEvEbitda);
    const roceScore = resolveSafeScore(rocePctMap, entry.ticker, entry.rocePct);
    const roeScore = resolveSafeScore(roePctMap, entry.ticker, entry.roePct);
    const opmLevelScore = resolveSafeScore(opmLevelPct, entry.ticker, entry.ttmOpmPct);
    const opmTrendScore = resolveSafeScore(opmTrendPct, entry.ticker, entry.opmDeltaYoYPp);
    const guidanceScore = entry.hitRatePct;

    const valuationScore = meanScores([peScore, evScore]);
    const capitalReturnScore = meanScores([roceScore, roeScore]);
    const marginTrendScore = meanScores([opmLevelScore, opmTrendScore]);

    const ratedPillarCount = [
      valuationScore,
      capitalReturnScore,
      marginTrendScore,
      guidanceScore,
    ].filter((v): v is number => v !== null).length;

    if (ratedPillarCount > 0) hasAnyData = true;

    const compositeScore = computeWeightedCompositeScore(
      {
        valuation: valuationScore,
        capital_return: capitalReturnScore,
        margin_trend: marginTrendScore,
        guidance: guidanceScore,
      },
      cleanWeights,
    );

    return {
      ...entry,
      valuationScore,
      capitalReturnScore,
      marginTrendScore,
      guidanceScore,
      subScores: {
        pe_value: peScore,
        ev_ebitda_value: evScore,
        roce: roceScore,
        roe: roeScore,
        opm_level: opmLevelScore,
        opm_trend: opmTrendScore,
        guidance_hit: guidanceScore,
      },
      compositeScore,
      ratedPillarCount,
    };
  });

  return {
    rows,
    isSinglePeer: peers.length === 1,
    weights: cleanWeights,
    normalizedWeightShares,
    ...buildRadarBenchmarksAndAxes(rows),
    hasAnyData,
  };
}

export function sortPeerRadarMatrixRows(
  rows: ReadonlyArray<PeerRadarMatrixRow>,
  sortKey: RadarMatrixSortKey,
  sortDir: 'asc' | 'desc',
): PeerRadarMatrixRow[] {
  const dir = sortDir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sortKey === 'ticker') return a.ticker.localeCompare(b.ticker) * dir;
    const va = a[sortKey];
    const vb = b[sortKey];
    if (va === null && vb === null) return a.ticker.localeCompare(b.ticker);
    if (va === null) return 1;
    if (vb === null) return -1;
    if (va !== vb) return (va - vb) * dir;
    return a.ticker.localeCompare(b.ticker);
  });
}
