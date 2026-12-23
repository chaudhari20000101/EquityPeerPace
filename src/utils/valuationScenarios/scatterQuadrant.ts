import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../../types/financial.ts';
import { computePeerForwardValuation } from '../guidance.ts';
import { findRowByKeywords } from '../valuation.ts';
import { getScatterMetricValue } from './scatterMetricValue.ts';

export type ScatterMetricId =
  | 'ttm_pe'
  | 'fwd_pe'
  | 'ev_ebitda'
  | 'fwd_ev_ebitda'
  | 'pb'
  | 'mcap_sales'
  | 'sales_growth_yoy'
  | 'sales_cagr_3y'
  | 'fwd_sales_growth'
  | 'profit_growth_yoy'
  | 'profit_cagr_3y'
  | 'fwd_pat_growth'
  | 'opm_pct'
  | 'roe_pct'
  | 'roce_pct';

export interface ScatterMetricDef {
  id: ScatterMetricId;
  label: string;
  shortLabel: string;
  unit: 'x' | '%';
  lowerIsBetter: boolean;
  group: 'Valuation' | 'Growth' | 'Profitability';
}

export const SCATTER_METRIC_DEFS: readonly ScatterMetricDef[] = [
  { id: 'ttm_pe', label: 'TTM P/E (x)', shortLabel: 'TTM P/E', unit: 'x', lowerIsBetter: true, group: 'Valuation' },
  { id: 'fwd_pe', label: 'Forward P/E (x)', shortLabel: 'Fwd P/E', unit: 'x', lowerIsBetter: true, group: 'Valuation' },
  { id: 'ev_ebitda', label: 'Trailing EV/EBITDA (x)', shortLabel: 'EV/EBITDA', unit: 'x', lowerIsBetter: true, group: 'Valuation' },
  { id: 'fwd_ev_ebitda', label: 'Forward EV/EBITDA (x)', shortLabel: 'Fwd EV/EBITDA', unit: 'x', lowerIsBetter: true, group: 'Valuation' },
  { id: 'pb', label: 'Price / Book (x)', shortLabel: 'P/B', unit: 'x', lowerIsBetter: true, group: 'Valuation' },
  { id: 'mcap_sales', label: 'Mkt Cap / Sales (x)', shortLabel: 'MCap/Sales', unit: 'x', lowerIsBetter: true, group: 'Valuation' },
  { id: 'sales_growth_yoy', label: 'Latest Sales Growth YoY (%)', shortLabel: 'Sales YoY %', unit: '%', lowerIsBetter: false, group: 'Growth' },
  { id: 'sales_cagr_3y', label: '3Y Sales CAGR (%)', shortLabel: '3Y Sales CAGR', unit: '%', lowerIsBetter: false, group: 'Growth' },
  { id: 'fwd_sales_growth', label: 'Guided Sales Growth (%)', shortLabel: 'Fwd Sales %', unit: '%', lowerIsBetter: false, group: 'Growth' },
  { id: 'profit_growth_yoy', label: 'Latest PAT Growth YoY (%)', shortLabel: 'PAT YoY %', unit: '%', lowerIsBetter: false, group: 'Growth' },
  { id: 'profit_cagr_3y', label: '3Y Profit CAGR (%)', shortLabel: '3Y PAT CAGR', unit: '%', lowerIsBetter: false, group: 'Growth' },
  { id: 'fwd_pat_growth', label: 'Guided PAT Growth (%)', shortLabel: 'Fwd PAT %', unit: '%', lowerIsBetter: false, group: 'Growth' },
  { id: 'opm_pct', label: 'TTM OPM / Margin (%)', shortLabel: 'OPM %', unit: '%', lowerIsBetter: false, group: 'Profitability' },
  { id: 'roe_pct', label: 'ROE (%)', shortLabel: 'ROE %', unit: '%', lowerIsBetter: false, group: 'Profitability' },
  { id: 'roce_pct', label: 'ROCE (%)', shortLabel: 'ROCE %', unit: '%', lowerIsBetter: false, group: 'Profitability' },
] as const;

export const SCATTER_METRIC_BY_ID: Record<ScatterMetricId, ScatterMetricDef> =
  Object.fromEntries(SCATTER_METRIC_DEFS.map((m) => [m.id, m])) as Record<
    ScatterMetricId,
    ScatterMetricDef
  >;

export interface ScatterPreset {
  id: string;
  label: string;
  xMetric: ScatterMetricId;
  yMetric: ScatterMetricId;
}

export const SCATTER_PRESETS: readonly ScatterPreset[] = [
  { id: 'pe_sales_yoy', label: 'P/E vs Sales YoY', xMetric: 'ttm_pe', yMetric: 'sales_growth_yoy' },
  { id: 'fwd_pe_guided', label: 'Fwd P/E vs Guided Sales', xMetric: 'fwd_pe', yMetric: 'fwd_sales_growth' },
  { id: 'ev_opm', label: 'EV/EBITDA vs OPM %', xMetric: 'ev_ebitda', yMetric: 'opm_pct' },
  { id: 'pb_roe', label: 'P/B vs ROE %', xMetric: 'pb', yMetric: 'roe_pct' },
  { id: 'pe_pat_cagr', label: 'P/E vs 3Y PAT CAGR', xMetric: 'ttm_pe', yMetric: 'profit_cagr_3y' },
] as const;

export interface ValuationGrowthScatterPoint {
  ticker: string;
  companyName: string;
  peerIndex: number;
  x: number;
  y: number;
  z: number;
  marketCapCr: number | null;
  cmp: number | null;
  ttmPe: number | null;
  fwdPe: number | null;
  fwdSalesGrowthPct: number | null;
  hitRatePct: number | null;
  horizonLabel: string | null;
  quadrant: 'ideal' | 'premium_growth' | 'cheap_slow' | 'caution';
}

export interface ValuationGrowthScatterResult {
  points: ValuationGrowthScatterPoint[];
  omittedTickers: string[];
  medianX: number | null;
  medianY: number | null;
  xDef: ScatterMetricDef;
  yDef: ScatterMetricDef;
  quadrantLabels: {
    topLeft: string;
    topRight: string;
    bottomLeft: string;
    bottomRight: string;
  };
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? round2(sorted[mid])
    : round2((sorted[mid - 1] + sorted[mid]) / 2);
}

/** Computes N-year CAGR % from annual Profit & Loss columns excluding TTM. */
export function computeAnnualCagrPct(
  peer: CompanyPeerData,
  keywords: string[],
  years = 3,
): number | null {
  const pl = peer.screener.profitLoss;
  const row = findRowByKeywords(pl, keywords);
  if (!row || pl.columns.length < 2) return null;

  const annualPairs: Array<{ val: number }> = [];
  for (let i = 0; i < pl.columns.length; i++) {
    if (pl.columns[i].trim().toUpperCase() === 'TTM') continue;
    const v = row.values[i];
    if (typeof v === 'number' && Number.isFinite(v)) {
      annualPairs.push({ val: v });
    }
  }
  if (annualPairs.length < 2) return null;

  const span = Math.min(years, annualPairs.length - 1);
  const endVal = annualPairs[annualPairs.length - 1].val;
  const startVal = annualPairs[annualPairs.length - 1 - span].val;
  if (startVal <= 0 || endVal <= 0 || span <= 0) return null;

  const cagr = (Math.pow(endVal / startVal, 1 / span) - 1) * 100;
  if (!Number.isFinite(cagr) || Math.abs(cagr) > 500) return null;
  return round1(cagr);
}

export function getCurrentPrice(peer: CompanyPeerData): number | null {
  if (peer.latestPrice !== null && Number.isFinite(peer.latestPrice) && peer.latestPrice > 0) {
    return peer.latestPrice;
  }
  const topPrice = peer.screener.topRatios.currentPrice;
  return topPrice !== null && Number.isFinite(topPrice) && topPrice > 0 ? topPrice : null;
}

export function buildValuationGrowthScatter(params: {
  peers: CompanyPeerData[];
  xMetric: ScatterMetricId;
  yMetric: ScatterMetricId;
  guidanceByTicker?: Record<string, ManagementGuidance>;
  credibilityByTicker?: Record<string, GuidanceCredibilitySummary>;
}): ValuationGrowthScatterResult {
  const { peers, xMetric, yMetric, guidanceByTicker = {}, credibilityByTicker = {} } = params;
  const xDef = SCATTER_METRIC_BY_ID[xMetric];
  const yDef = SCATTER_METRIC_BY_ID[yMetric];

  const rawPoints: Array<Omit<ValuationGrowthScatterPoint, 'quadrant'>> = [];
  const omittedTickers: string[] = [];

  peers.forEach((peer, peerIndex) => {
    const guidance = guidanceByTicker[peer.ticker] ?? null;
    const xVal = getScatterMetricValue(peer, xMetric, guidance);
    const yVal = getScatterMetricValue(peer, yMetric, guidance);
    if (xVal === null || yVal === null) {
      omittedTickers.push(peer.ticker);
      return;
    }
    const mcap = peer.screener.topRatios.marketCapCr;
    const fwd = computePeerForwardValuation(peer, guidance);
    const cred = credibilityByTicker[peer.ticker];
    const ttmPe = getScatterMetricValue(peer, 'ttm_pe', guidance);
    const fwdSales = getScatterMetricValue(peer, 'fwd_sales_growth', guidance);

    rawPoints.push({
      ticker: peer.ticker,
      companyName: peer.companyName,
      peerIndex,
      x: xVal,
      y: yVal,
      z: mcap !== null && mcap > 0 ? Math.max(120, Math.round(Math.sqrt(mcap) * 4)) : 180,
      marketCapCr: mcap,
      cmp: getCurrentPrice(peer),
      ttmPe,
      fwdPe: fwd.forwardPe?.mid ?? null,
      fwdSalesGrowthPct: fwdSales,
      hitRatePct: cred?.hitRatePct ?? null,
      horizonLabel: fwd.horizonLabel,
    });
  });

  const medianX = computeMedian(rawPoints.map((p) => p.x));
  const medianY = computeMedian(rawPoints.map((p) => p.y));

  const xLeftBetter = xDef.lowerIsBetter;
  const quadrantLabels = xLeftBetter
    ? {
        topLeft: 'GARP / Sweet Spot',
        topRight: 'High Growth / Premium',
        bottomLeft: 'Value / Turnaround',
        bottomRight: 'Expensive / Caution',
      }
    : {
        topLeft: 'Improving Quality',
        topRight: 'Basket Leaders',
        bottomLeft: 'Laggards',
        bottomRight: 'Cash Cows / Steady',
      };

  const points: ValuationGrowthScatterPoint[] = rawPoints.map((pt) => {
    if (medianX === null || medianY === null) {
      return { ...pt, quadrant: 'ideal' };
    }
    const isTop = pt.y >= medianY;
    const isLeft = pt.x <= medianX;
    let quadrant: ValuationGrowthScatterPoint['quadrant'] = 'ideal';
    if (xLeftBetter) {
      if (isTop && isLeft) quadrant = 'ideal';
      else if (isTop && !isLeft) quadrant = 'premium_growth';
      else if (!isTop && isLeft) quadrant = 'cheap_slow';
      else quadrant = 'caution';
    } else {
      if (isTop && !isLeft) quadrant = 'ideal';
      else if (isTop && isLeft) quadrant = 'premium_growth';
      else if (!isTop && !isLeft) quadrant = 'cheap_slow';
      else quadrant = 'caution';
    }
    return { ...pt, quadrant };
  });

  return { points, omittedTickers, medianX, medianY, xDef, yDef, quadrantLabels };
}

export function generateScatterCsv(result: ValuationGrowthScatterResult): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'Ticker',
    'Company',
    result.xDef.label,
    result.yDef.label,
    'Quadrant',
    'CMP (INR)',
    'Market Cap (Cr)',
    'TTM P/E',
    'Forward P/E',
    'Guided Sales Growth %',
    'Guidance Hit Rate %',
  ];
  const lines = [header.map(esc).join(',')];
  for (const pt of result.points) {
    lines.push(
      [
        pt.ticker,
        pt.companyName,
        pt.x,
        pt.y,
        pt.quadrant,
        pt.cmp,
        pt.marketCapCr,
        pt.ttmPe,
        pt.fwdPe,
        pt.fwdSalesGrowthPct,
        pt.hitRatePct,
      ]
        .map(esc)
        .join(','),
    );
  }
  return lines.join('\n');
}
