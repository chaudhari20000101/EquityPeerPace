import type { CompanyPeerData, FinancialRow, FinancialTable } from '../types/financial.ts';
import { getLatestTtmBaseline } from './valuation.ts';

export type FundamentalRadarAxisKey =
  | 'opm'
  | 'sales_growth'
  | 'eps_growth'
  | 'roce'
  | 'roe';

export interface FundamentalRadarAxisMeta {
  key: FundamentalRadarAxisKey;
  label: string;
  shortLabel: string;
  isGrowth: boolean;
}

export const FUNDAMENTAL_RADAR_AXES: ReadonlyArray<FundamentalRadarAxisMeta> = [
  { key: 'opm', label: 'Operating Margin (OPM)', shortLabel: 'OPM %', isGrowth: false },
  { key: 'sales_growth', label: 'Sales Growth (YoY)', shortLabel: 'Sales Growth', isGrowth: true },
  { key: 'eps_growth', label: 'EPS Growth (YoY)', shortLabel: 'EPS Growth', isGrowth: true },
  { key: 'roce', label: 'Return on Capital (RoCE)', shortLabel: 'RoCE %', isGrowth: false },
  { key: 'roe', label: 'Return on Equity (ROE)', shortLabel: 'ROE %', isGrowth: false },
];

export interface FundamentalPeerRawMetrics {
  ticker: string;
  companyName: string;
  opm: number | null;
  sales_growth: number | null;
  eps_growth: number | null;
  roce: number | null;
  roe: number | null;
}

export interface FundamentalRadarAxisPoint {
  axisKey: FundamentalRadarAxisKey;
  axisLabel: string;
  shortLabel: string;
  isGrowth: boolean;
  minRaw: number | null;
  maxRaw: number | null;
  focalRaw: number | null;
  focalScore: number;
  focalHasData: boolean;
  peerAvgRaw: number | null;
  peerAvgScore: number;
  peerAvgHasData: boolean;
  peerAvgCount: number;
  deltaRaw: number | null;
  rawByTicker: Record<string, number | null>;
  scoresByTicker: Record<string, number | null>;
  /** Dynamic per-ticker normalized scores for "All Peers" overlay mode */
  [ticker: string]: unknown;
}

export interface FocalVsPeerRadarData {
  focalTicker: string | null;
  focalCompanyName: string | null;
  peerGroupCount: number;
  isSinglePeer: boolean;
  hasAnyMetricData: boolean;
  beatsPeerAvgCount: number;
  comparableMetricCount: number;
  axes: FundamentalRadarAxisPoint[];
  peerMetrics: FundamentalPeerRawMetrics[];
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function parseColumnPeriodMs(label: string): number | null {
  const m = label.trim().match(/^([A-Za-z]{3})\s+(\d{4})$/);
  if (!m) return null;
  const monthIdx = MONTH_INDEX[m[1].toLowerCase()];
  if (monthIdx === undefined) return null;
  const year = Number(m[2]);
  if (!Number.isFinite(year)) return null;
  return Date.UTC(year, monthIdx + 1, 0);
}

function findMatchingRow(table: FinancialTable | undefined, keywords: string[]): FinancialRow | null {
  if (!table || !Array.isArray(table.rows)) return null;
  const normalized = keywords.map((k) => k.toLowerCase());
  for (const kw of normalized) {
    const exact = table.rows.find(
      (r) => r.label.replace(/\s*\+\s*$/, '').trim().toLowerCase() === kw
    );
    if (exact) return exact;
  }
  for (const kw of normalized) {
    const partial = table.rows.find((r) => r.label.toLowerCase().includes(kw));
    if (partial) return partial;
  }
  return null;
}

/**
 * Computes YoY growth (%) from Screener tables:
 * 1) Trailing 4 quarters vs prior 4 quarters (when >= 8 dated quarterly columns exist)
 * 2) Latest dated annual FY vs prior dated annual FY (when >= 2 dated annual P&L columns exist)
 * 3) TTM column vs latest dated annual FY column (when compact P&L has 1 FY + TTM)
 */
export function computeFundamentalYoYGrowth(
  peer: CompanyPeerData,
  keywords: string[]
): number | null {
  const qTable = peer.screener?.quarters;
  const qRow = findMatchingRow(qTable, keywords);
  if (qTable && qRow) {
    const datedVals: Array<{ ms: number; val: number }> = [];
    for (let i = 0; i < qTable.columns.length; i++) {
      const ms = parseColumnPeriodMs(qTable.columns[i]);
      const val = qRow.values[i];
      if (ms !== null && typeof val === 'number' && Number.isFinite(val)) {
        datedVals.push({ ms, val });
      }
    }
    datedVals.sort((a, b) => a.ms - b.ms);
    if (datedVals.length >= 8) {
      const recent4 = datedVals.slice(-4).reduce((s, p) => s + p.val, 0);
      const prior4 = datedVals.slice(-8, -4).reduce((s, p) => s + p.val, 0);
      if (Math.abs(prior4) > 0.001) {
        return Math.round(((recent4 - prior4) / Math.abs(prior4)) * 1000) / 10;
      }
    }
  }

  const plTable = peer.screener?.profitLoss;
  const plRow = findMatchingRow(plTable, keywords);
  if (!plTable || !plRow) return null;

  const datedAnnual: Array<{ ms: number; val: number }> = [];
  let ttmVal: number | null = null;

  for (let i = 0; i < plTable.columns.length; i++) {
    const col = plTable.columns[i];
    const val = plRow.values[i];
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;
    if (col.trim().toUpperCase() === 'TTM') {
      ttmVal = val;
      continue;
    }
    const ms = parseColumnPeriodMs(col);
    if (ms !== null) {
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

  if (datedAnnual.length === 1 && ttmVal !== null) {
    const prev = datedAnnual[0].val;
    if (Math.abs(prev) > 0.001) {
      return Math.round(((ttmVal - prev) / Math.abs(prev)) * 1000) / 10;
    }
  }

  return null;
}

function normalizeToHundred(val: number, minRaw: number, maxRaw: number): number {
  if (Math.abs(maxRaw - minRaw) < 1e-9) {
    return 50;
  }
  const pct = ((val - minRaw) / (maxRaw - minRaw)) * 100;
  return Math.round(Math.max(0, Math.min(100, pct)) * 10) / 10;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Extracts OPM %, Sales Growth (YoY %), EPS Growth (YoY %), RoCE %, and ROE %
 * for every active peer and computes a 0–100 normalized radar comparison between
 * the focal stock and the arithmetic average of the remaining peer group.
 */
export function computeFocalVsPeerRadar(
  peers: ReadonlyArray<CompanyPeerData>,
  focalTicker: string | null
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
