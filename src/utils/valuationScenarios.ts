import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  GuidanceMetric,
  GuidanceRevisionDirection,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  computePeerForwardValuation,
  getGuidanceMetricShortLabel,
  normalizeManagementGuidance,
} from './guidance.ts';
import {
  computeTrailingEvEbitda,
  findRowByKeywords,
  getLatestBorrowingsCr,
  getLatestTtmBaseline,
  isBankOrFinancePeer,
  parsePeriodEndMs,
} from './valuation.ts';

// ---------------------------------------------------------------------------
// 1. Valuation vs. Growth Scatter Quadrant
// ---------------------------------------------------------------------------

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
  z: number; // Bubble sizing proxy (marketCapCr or fallback)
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

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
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

function getCurrentPrice(peer: CompanyPeerData): number | null {
  if (peer.latestPrice !== null && Number.isFinite(peer.latestPrice) && peer.latestPrice > 0) {
    return peer.latestPrice;
  }
  const topPrice = peer.screener.topRatios.currentPrice;
  return topPrice !== null && Number.isFinite(topPrice) && topPrice > 0 ? topPrice : null;
}

function getScatterMetricValue(
  peer: CompanyPeerData,
  metric: ScatterMetricId,
  guidance: ManagementGuidance | null,
): number | null {
  const baseline = getLatestTtmBaseline(peer);
  const r = peer.screener.topRatios;
  const cmp = getCurrentPrice(peer);
  const mcap =
    r.marketCapCr !== null && Number.isFinite(r.marketCapCr) && r.marketCapCr > 0
      ? r.marketCapCr
      : null;

  switch (metric) {
    case 'ttm_pe': {
      if (r.stockPE !== null && Number.isFinite(r.stockPE) && r.stockPE > 0 && r.stockPE < 500) {
        return round2(r.stockPE);
      }
      if (cmp !== null && baseline.eps !== null && baseline.eps > 0.05) {
        const pe = cmp / baseline.eps;
        return pe > 0 && pe < 500 ? round2(pe) : null;
      }
      return null;
    }
    case 'fwd_pe': {
      const fwd = computePeerForwardValuation(peer, guidance);
      const val = fwd.forwardPe?.mid ?? null;
      return val !== null && Number.isFinite(val) && val > 0 && val < 500 ? round2(val) : null;
    }
    case 'ev_ebitda': {
      const val = computeTrailingEvEbitda(peer);
      return val !== null && Number.isFinite(val) && val > 0 && val < 250 ? round2(val) : null;
    }
    case 'fwd_ev_ebitda': {
      const fwd = computePeerForwardValuation(peer, guidance);
      const val = fwd.forwardEvEbitda?.mid ?? null;
      return val !== null && Number.isFinite(val) && val > 0 && val < 250 ? round2(val) : null;
    }
    case 'pb': {
      if (cmp !== null && r.bookValue !== null && r.bookValue > 0.05) {
        const pb = cmp / r.bookValue;
        return pb > 0 && pb < 100 ? round2(pb) : null;
      }
      return null;
    }
    case 'mcap_sales': {
      if (mcap !== null && baseline.sales !== null && baseline.sales > 0) {
        const val = mcap / baseline.sales;
        return val > 0 && val < 150 ? round2(val) : null;
      }
      return null;
    }
    case 'sales_growth_yoy': {
      if (baseline.sales !== null && baseline.priorSales !== null && baseline.priorSales > 0) {
        const g = ((baseline.sales - baseline.priorSales) / baseline.priorSales) * 100;
        return Number.isFinite(g) && Math.abs(g) < 500 ? round1(g) : null;
      }
      return null;
    }
    case 'sales_cagr_3y':
      return computeAnnualCagrPct(peer, ['sales', 'revenue'], 3);
    case 'fwd_sales_growth': {
      if (!guidance) return null;
      const entry = guidance.entries
        .filter((e) => !e.isHistorical && e.frequency === 'yearly' && e.metric === 'sales' && e.valueType === 'growth_pct')
        .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))[0];
      if (entry) return round1(entry.currentRange.mid);
      const absEntry = guidance.entries
        .filter((e) => !e.isHistorical && e.frequency === 'yearly' && e.metric === 'sales' && e.valueType === 'absolute_cr')
        .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))[0];
      if (absEntry && baseline.sales !== null && baseline.sales > 0) {
        return round1(((absEntry.currentRange.mid - baseline.sales) / baseline.sales) * 100);
      }
      return null;
    }
    case 'profit_growth_yoy': {
      if (baseline.netProfit !== null && baseline.priorNetProfit !== null && baseline.priorNetProfit > 0) {
        const g = ((baseline.netProfit - baseline.priorNetProfit) / baseline.priorNetProfit) * 100;
        return Number.isFinite(g) && Math.abs(g) < 500 ? round1(g) : null;
      }
      return null;
    }
    case 'profit_cagr_3y':
      return computeAnnualCagrPct(peer, ['net profit'], 3);
    case 'fwd_pat_growth': {
      if (!guidance) return null;
      const entry = guidance.entries
        .filter((e) => !e.isHistorical && e.frequency === 'yearly' && e.metric === 'net_profit' && e.valueType === 'growth_pct')
        .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))[0];
      if (entry) return round1(entry.currentRange.mid);
      const absEntry = guidance.entries
        .filter((e) => !e.isHistorical && e.frequency === 'yearly' && e.metric === 'net_profit' && e.valueType === 'absolute_cr')
        .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))[0];
      if (absEntry && baseline.netProfit !== null && baseline.netProfit > 0) {
        return round1(((absEntry.currentRange.mid - baseline.netProfit) / baseline.netProfit) * 100);
      }
      return null;
    }
    case 'opm_pct':
      return baseline.opmPct !== null && Number.isFinite(baseline.opmPct) ? round1(baseline.opmPct) : null;
    case 'roe_pct':
      return r.roePct !== null && Number.isFinite(r.roePct) ? round1(r.roePct) : null;
    case 'roce_pct':
      return r.rocePct !== null && Number.isFinite(r.rocePct) ? round1(r.rocePct) : null;
  }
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

  // If X is lower-is-better (valuation), Left = cheaper, Right = pricier.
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

// ---------------------------------------------------------------------------
// 2. Bull / Base / Bear Forward Valuation Scenarios (Local-First)
// ---------------------------------------------------------------------------

export type ScenarioMultipleMode = 'pe' | 'ev_ebitda';

export interface PeerScenarioOverride {
  bearGrowthPct?: number | null;
  baseGrowthPct?: number | null;
  bullGrowthPct?: number | null;
  bearMultiple?: number | null;
  baseMultiple?: number | null;
  bullMultiple?: number | null;
}

export type ScenarioOverridesMap = Record<string, PeerScenarioOverride>;

export const SCENARIO_OVERRIDES_STORAGE_KEY = 'equitypeerpace.scenarios.v1';

export function loadScenarioOverrides(): ScenarioOverridesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SCENARIO_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ScenarioOverridesMap) : {};
  } catch {
    return {};
  }
}

export function saveScenarioOverrides(map: ScenarioOverridesMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SCENARIO_OVERRIDES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export interface ScenarioCaseResult {
  growthPct: number;
  impliedMetric: number; // Implied Forward EPS (INR) or EBITDA (Cr)
  targetMultiple: number;
  impliedPrice: number;
  upsidePct: number;
}

export interface PeerScenarioRow {
  ticker: string;
  companyName: string;
  peerIndex: number;
  isBank: boolean;
  cmp: number;
  marketCapCr: number | null;
  baseTtmMetric: number; // TTM EPS (INR) or TTM EBITDA (Cr)
  currentMultiple: number; // TTM P/E or TTM EV/EBITDA
  horizonLabel: string;
  source: 'guided' | 'historical' | 'custom';
  multipleMode: ScenarioMultipleMode;
  unavailableReason?: string;
  bear: ScenarioCaseResult;
  base: ScenarioCaseResult;
  bull: ScenarioCaseResult;
  riskRewardRatio: number | null; // Bull upside / |Bear downside|
  hasCustomOverride: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computePeerScenarioRow(params: {
  peer: CompanyPeerData;
  peerIndex: number;
  guidance: ManagementGuidance | null;
  mode: ScenarioMultipleMode;
  override?: PeerScenarioOverride | null;
}): PeerScenarioRow | null {
  const { peer, peerIndex, guidance, mode, override } = params;
  const cmp = getCurrentPrice(peer);
  if (cmp === null) return null;

  const isBank = isBankOrFinancePeer(peer);
  if (mode === 'ev_ebitda' && isBank) return null;

  const baseline = getLatestTtmBaseline(peer);
  const mcapCr = peer.screener.topRatios.marketCapCr;
  const debtCr = Math.max(0, getLatestBorrowingsCr(peer) ?? 0);
  const sharesCr = mcapCr !== null && mcapCr > 0 && cmp > 0 ? mcapCr / cmp : null;

  let baseTtmMetric: number | null = null;
  let currentMultiple: number | null = null;

  if (mode === 'pe') {
    if (baseline.eps !== null && baseline.eps > 0.05) {
      baseTtmMetric = baseline.eps;
      currentMultiple = clamp(cmp / baseline.eps, 1, 250);
    } else if (
      peer.screener.topRatios.stockPE !== null &&
      peer.screener.topRatios.stockPE > 0
    ) {
      currentMultiple = clamp(peer.screener.topRatios.stockPE, 1, 250);
      baseTtmMetric = cmp / currentMultiple;
    }
  } else {
    const trailingEvEbitda = computeTrailingEvEbitda(peer);
    if (baseline.operatingProfit !== null && baseline.operatingProfit > 0 && sharesCr !== null) {
      baseTtmMetric = baseline.operatingProfit;
      currentMultiple =
        trailingEvEbitda !== null && trailingEvEbitda > 0
          ? clamp(trailingEvEbitda, 1, 150)
          : clamp(((mcapCr ?? 0) + debtCr) / baseline.operatingProfit, 1, 150);
    }
  }

  if (baseTtmMetric === null || currentMultiple === null || baseTtmMetric <= 0) {
    return null;
  }

  // Extract default Bear / Base / Bull growth % from guidance when available
  const fwd = computePeerForwardValuation(peer, guidance);
  let source: PeerScenarioRow['source'] = 'historical';
  let horizonLabel = fwd.horizonLabel ?? 'NTM +1Y';
  let defaultBearG: number;
  let defaultBaseG: number;
  let defaultBullG: number;

  const firstHorizon = fwd.horizons[0] ?? null;
  const guidedBaseMetric =
    mode === 'pe' ? firstHorizon?.projectedEpsMid : firstHorizon?.projectedEbitdaMid;
  const evCr =
    mode === 'ev_ebitda' && mcapCr !== null ? mcapCr + debtCr : null;
  const guidedLowMetric =
    mode === 'pe'
      ? firstHorizon?.forwardPe && firstHorizon.forwardPe.high > 0
        ? cmp / firstHorizon.forwardPe.high
        : null
      : firstHorizon?.forwardEvEbitda && evCr !== null && firstHorizon.forwardEvEbitda.high > 0
        ? evCr / firstHorizon.forwardEvEbitda.high
        : null;
  const guidedHighMetric =
    mode === 'pe'
      ? firstHorizon?.forwardPe && firstHorizon.forwardPe.low > 0
        ? cmp / firstHorizon.forwardPe.low
        : null
      : firstHorizon?.forwardEvEbitda && evCr !== null && firstHorizon.forwardEvEbitda.low > 0
        ? evCr / firstHorizon.forwardEvEbitda.low
        : null;

  if (
    firstHorizon &&
    guidedBaseMetric !== null &&
    guidedBaseMetric !== undefined &&
    guidedBaseMetric > 0 &&
    baseTtmMetric > 0
  ) {
    source = 'guided';
    horizonLabel = firstHorizon.horizonLabel;
    const midG = ((guidedBaseMetric - baseTtmMetric) / baseTtmMetric) * 100;
    const lowG =
      guidedLowMetric !== null && guidedLowMetric !== undefined && guidedLowMetric > 0
        ? ((guidedLowMetric - baseTtmMetric) / baseTtmMetric) * 100
        : midG - 6;
    const highG =
      guidedHighMetric !== null && guidedHighMetric !== undefined && guidedHighMetric > 0
        ? ((guidedHighMetric - baseTtmMetric) / baseTtmMetric) * 100
        : midG + 6;
    defaultBearG = round1(clamp(Math.min(lowG, midG - 3), -40, 120));
    defaultBaseG = round1(clamp(midG, -35, 130));
    defaultBullG = round1(clamp(Math.max(highG, midG + 3), -30, 150));
  } else {
    // Fallback to historical 3Y CAGR (or PAT/Sales CAGR)
    const histCagr =
      mode === 'pe'
        ? (computeAnnualCagrPct(peer, ['net profit'], 3) ??
          computeAnnualCagrPct(peer, ['sales', 'revenue'], 3))
        : (computeAnnualCagrPct(peer, ['operating profit', 'financing profit'], 3) ??
          computeAnnualCagrPct(peer, ['sales', 'revenue'], 3));
    const anchor = histCagr !== null ? clamp(histCagr, 2, 35) : 12;
    defaultBearG = round1(Math.max(-10, anchor * 0.6));
    defaultBaseG = round1(anchor);
    defaultBullG = round1(Math.min(55, anchor * 1.35 + 2));
  }

  const defaultBaseMult = round1(currentMultiple);
  const defaultBearMult = round1(Math.max(3, currentMultiple * 0.8));
  const defaultBullMult = round1(currentMultiple * 1.2);

  const hasCustomOverride = Boolean(
    override &&
      Object.values(override).some((v) => typeof v === 'number' && Number.isFinite(v)),
  );
  if (hasCustomOverride) source = 'custom';

  const bearGrowthPct =
    typeof override?.bearGrowthPct === 'number' && Number.isFinite(override.bearGrowthPct)
      ? override.bearGrowthPct
      : defaultBearG;
  const baseGrowthPct =
    typeof override?.baseGrowthPct === 'number' && Number.isFinite(override.baseGrowthPct)
      ? override.baseGrowthPct
      : defaultBaseG;
  const bullGrowthPct =
    typeof override?.bullGrowthPct === 'number' && Number.isFinite(override.bullGrowthPct)
      ? override.bullGrowthPct
      : defaultBullG;

  const bearMult =
    typeof override?.bearMultiple === 'number' && Number.isFinite(override.bearMultiple) && override.bearMultiple > 0
      ? override.bearMultiple
      : defaultBearMult;
  const baseMult =
    typeof override?.baseMultiple === 'number' && Number.isFinite(override.baseMultiple) && override.baseMultiple > 0
      ? override.baseMultiple
      : defaultBaseMult;
  const bullMult =
    typeof override?.bullMultiple === 'number' && Number.isFinite(override.bullMultiple) && override.bullMultiple > 0
      ? override.bullMultiple
      : defaultBullMult;

  const buildCase = (growthPct: number, targetMultiple: number): ScenarioCaseResult => {
    const impliedMetric = Math.max(0.01, baseTtmMetric * (1 + growthPct / 100));
    const impliedPrice =
      mode === 'pe'
        ? impliedMetric * targetMultiple
        : sharesCr !== null && sharesCr > 0
          ? Math.max(0, (impliedMetric * targetMultiple - debtCr) / sharesCr)
          : cmp;
    const upsidePct = ((impliedPrice - cmp) / cmp) * 100;
    return {
      growthPct: round1(growthPct),
      impliedMetric: round2(impliedMetric),
      targetMultiple: round1(targetMultiple),
      impliedPrice: Math.round(impliedPrice),
      upsidePct: round1(upsidePct),
    };
  };

  const bear = buildCase(bearGrowthPct, bearMult);
  const base = buildCase(baseGrowthPct, baseMult);
  const bull = buildCase(bullGrowthPct, bullMult);

  const riskRewardRatio =
    bear.upsidePct < -0.5 && bull.upsidePct > 0
      ? round2(bull.upsidePct / Math.abs(bear.upsidePct))
      : null;

  return {
    ticker: peer.ticker,
    companyName: peer.companyName,
    peerIndex,
    isBank,
    cmp: round2(cmp),
    marketCapCr: mcapCr,
    baseTtmMetric: round2(baseTtmMetric),
    currentMultiple: round1(currentMultiple),
    horizonLabel,
    source,
    multipleMode: mode,
    bear,
    base,
    bull,
    riskRewardRatio,
    hasCustomOverride,
  };
}

export function generateScenariosCsv(rows: PeerScenarioRow[]): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const metricLabel = rows[0]?.multipleMode === 'ev_ebitda' ? 'EBITDA (Cr)' : 'EPS (INR)';
  const multLabel = rows[0]?.multipleMode === 'ev_ebitda' ? 'EV/EBITDA' : 'P/E';
  const header = [
    'Ticker',
    'Company',
    'Horizon',
    'Source',
    'CMP (INR)',
    `TTM ${metricLabel}`,
    `Current ${multLabel}`,
    'Bear Growth %',
    `Bear ${metricLabel}`,
    `Bear ${multLabel}`,
    'Bear Target (INR)',
    'Bear Upside %',
    'Base Growth %',
    `Base ${metricLabel}`,
    `Base ${multLabel}`,
    'Base Target (INR)',
    'Base Upside %',
    'Bull Growth %',
    `Bull ${metricLabel}`,
    `Bull ${multLabel}`,
    'Bull Target (INR)',
    'Bull Upside %',
    'Risk/Reward Ratio',
  ];
  const lines = [header.map(esc).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.ticker,
        r.companyName,
        r.horizonLabel,
        r.source,
        r.cmp,
        r.baseTtmMetric,
        r.currentMultiple,
        r.bear.growthPct,
        r.bear.impliedMetric,
        r.bear.targetMultiple,
        r.bear.impliedPrice,
        r.bear.upsidePct,
        r.base.growthPct,
        r.base.impliedMetric,
        r.base.targetMultiple,
        r.base.impliedPrice,
        r.base.upsidePct,
        r.bull.growthPct,
        r.bull.impliedMetric,
        r.bull.targetMultiple,
        r.bull.impliedPrice,
        r.bull.upsidePct,
        r.riskRewardRatio,
      ]
        .map(esc)
        .join(','),
    );
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// 3. Inline Earnings & Guidance Revision Chart Event Markers
// ---------------------------------------------------------------------------

export interface ChartEventMarker {
  id: string;
  date: string; // Exact aligned timeline slot date (YYYY-MM-DD)
  timestamp: number;
  kind: 'earnings' | 'guidance_revision';
  ticker: string;
  peerIndex: number;
  label: string; // Short pill label e.g. "Q2 BSE" or "↑ TCS"
  title: string;
  detail: string;
  direction?: GuidanceRevisionDirection;
  entryId?: string;
}

export const CHART_EVENTS_STORAGE_KEY = 'equitypeerpace.chartEvents.v1';

export function loadShowChartEvents(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CHART_EVENTS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveShowChartEvents(show: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHART_EVENTS_STORAGE_KEY, show ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

function directionArrow(dir?: GuidanceRevisionDirection): string {
  switch (dir) {
    case 'raised':
      return '↑';
    case 'lowered':
      return '↓';
    case 'narrowed':
    case 'widened':
      return '↔';
    default:
      return '→';
  }
}

function shortQuarterCode(periodLabel: string): string {
  const m = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})$/i.exec(
    periodLabel.trim(),
  );
  if (!m) return periodLabel.slice(0, 6);
  const mon = m[1].slice(0, 3).toLowerCase();
  const yr = m[2].slice(2);
  if (mon === 'jun') return `Q1'${yr}`;
  if (mon === 'sep') return `Q2'${yr}`;
  if (mon === 'dec') return `Q3'${yr}`;
  if (mon === 'mar') return `Q4'${yr}`;
  return `${m[1].slice(0, 3)}'${yr}`;
}

/**
 * Extracts de-duplicated inline earnings release & guidance revision markers
 * aligned to exact dates in the visible chart timeline window.
 */
export function buildChartEventMarkers(params: {
  peers: CompanyPeerData[];
  visibleDates: Array<{ date: string; timestamp: number; isFuture?: boolean }>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  reportingLagDays: number;
  focalTicker: string | null;
  maxMarkers?: number;
}): ChartEventMarker[] {
  const {
    peers,
    visibleDates,
    guidanceByTicker,
    reportingLagDays,
    focalTicker,
    maxMarkers = 10,
  } = params;

  const historicalSlots = visibleDates.filter((s) => !s.isFuture);
  if (historicalSlots.length === 0 || peers.length === 0) return [];

  const minTs = historicalSlots[0].timestamp - 10 * 86_400_000;
  const maxTs = historicalSlots[historicalSlots.length - 1].timestamp + 10 * 86_400_000;

  const findNearestSlot = (targetMs: number) => {
    let best = historicalSlots[0];
    let bestDiff = Math.abs(best.timestamp - targetMs);
    for (let i = 1; i < historicalSlots.length; i++) {
      const diff = Math.abs(historicalSlots[i].timestamp - targetMs);
      if (diff < bestDiff) {
        best = historicalSlots[i];
        bestDiff = diff;
      }
    }
    return best;
  };

  // Prioritize focalTicker when set so charts stay clean and legible
  const orderedPeers = focalTicker
    ? peers.filter((p) => p.ticker === focalTicker)
    : peers.slice(0, 3);
  const peersToScan = orderedPeers.length > 0 ? orderedPeers : peers.slice(0, 2);

  const candidates: ChartEventMarker[] = [];

  // 1) Guidance revision markers (highest signal!)
  for (const peer of peersToScan) {
    const peerIndex = peers.findIndex((p) => p.ticker === peer.ticker);
    const rawGuidance = guidanceByTicker[peer.ticker];
    if (!rawGuidance) continue;
    const guidance = normalizeManagementGuidance(rawGuidance);

    for (const entry of guidance.entries) {
      if (!entry.revisions || entry.revisions.length < 2) continue;
      for (let i = 1; i < entry.revisions.length; i++) {
        const prev = entry.revisions[i - 1];
        const curr = entry.revisions[i];
        const revDateStr = curr.reportedDate;
        if (!revDateStr) continue;
        const revMs = Date.parse(revDateStr.includes('T') ? revDateStr : `${revDateStr}T00:00:00Z`);
        if (!Number.isFinite(revMs) || revMs < minTs || revMs > maxTs) continue;

        const slot = findNearestSlot(revMs);
        const arrow = directionArrow(curr.direction);
        const metricShort = getGuidanceMetricShortLabel(entry.metric as GuidanceMetric);
        const prevMid = prev.mid;
        const currMid = curr.mid;

        candidates.push({
          id: `rev-${peer.ticker}-${entry.id}-${curr.id}`,
          date: slot.date,
          timestamp: slot.timestamp,
          kind: 'guidance_revision',
          ticker: peer.ticker,
          peerIndex: Math.max(0, peerIndex),
          label: `${arrow} ${peer.ticker}`,
          title: `${peer.ticker} · ${entry.periodLabel} ${metricShort} ${curr.direction ?? 'updated'}`,
          detail: `${prevMid} → ${currMid}${curr.quote ? ` · "${curr.quote.slice(0, 75)}"` : ''}`,
          direction: curr.direction,
          entryId: entry.id,
        });
      }
    }
  }

  // 2) Earnings release markers (from focal or first peer quarterly columns)
  const earningsPeer =
    (focalTicker ? peers.find((p) => p.ticker === focalTicker) : null) ?? peers[0];
  if (earningsPeer) {
    const peerIndex = Math.max(0, peers.findIndex((p) => p.ticker === earningsPeer.ticker));
    const qCols = earningsPeer.screener.quarters.columns.slice(-8);
    for (const col of qCols) {
      const endMs = parsePeriodEndMs(col);
      if (endMs === null) continue;
      const reportedMs = endMs + Math.max(0, reportingLagDays) * 86_400_000;
      if (reportedMs < minTs || reportedMs > maxTs) continue;
      const slot = findNearestSlot(reportedMs);
      candidates.push({
        id: `earn-${earningsPeer.ticker}-${col}`,
        date: slot.date,
        timestamp: slot.timestamp,
        kind: 'earnings',
        ticker: earningsPeer.ticker,
        peerIndex,
        label: shortQuarterCode(col),
        title: `${earningsPeer.ticker} · ${col} Results Reported`,
        detail: `Quarterly filing date proxy (+${reportingLagDays}d lag from ${col} end)`,
      });
    }
  }

  // Deduplicate by exact slot date (keep guidance revisions over earnings pins if same week)
  const byDate = new Map<string, ChartEventMarker>();
  for (const m of candidates) {
    const existing = byDate.get(m.date);
    if (!existing) {
      byDate.set(m.date, m);
    } else if (existing.kind === 'earnings' && m.kind === 'guidance_revision') {
      byDate.set(m.date, m);
    }
  }

  const deduped = Array.from(byDate.values()).sort((a, b) => a.timestamp - b.timestamp);
  if (deduped.length <= maxMarkers) return deduped;

  // Keep revisions first, fill remainder with most recent earnings releases
  const revisions = deduped.filter((m) => m.kind === 'guidance_revision').slice(-maxMarkers);
  const remaining = maxMarkers - revisions.length;
  const earnings =
    remaining > 0 ? deduped.filter((m) => m.kind === 'earnings').slice(-remaining) : [];
  return [...revisions, ...earnings].sort((a, b) => a.timestamp - b.timestamp);
}
