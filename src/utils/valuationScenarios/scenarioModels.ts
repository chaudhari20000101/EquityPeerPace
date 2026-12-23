import type { CompanyPeerData, ManagementGuidance } from '../../types/financial.ts';
import { computePeerForwardValuation } from '../guidance.ts';
import {
  computeTrailingEvEbitda,
  getLatestBorrowingsCr,
  getLatestTtmBaseline,
  isBankOrFinancePeer,
} from '../valuation.ts';
import {
  clamp,
  computeAnnualCagrPct,
  getCurrentPrice,
  round1,
  round2,
} from './scatterQuadrant.ts';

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
  impliedMetric: number;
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
  baseTtmMetric: number;
  currentMultiple: number;
  horizonLabel: string;
  source: 'guided' | 'historical' | 'custom';
  multipleMode: ScenarioMultipleMode;
  unavailableReason?: string;
  bear: ScenarioCaseResult;
  base: ScenarioCaseResult;
  bull: ScenarioCaseResult;
  riskRewardRatio: number | null;
  hasCustomOverride: boolean;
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
