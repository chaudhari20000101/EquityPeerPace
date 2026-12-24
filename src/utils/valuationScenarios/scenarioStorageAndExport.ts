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
