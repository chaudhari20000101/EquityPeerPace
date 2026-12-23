import type {
  CustomFormulaMetric,
  CustomMetricKey,
  MetricKey,
  SavedChartLayout,
  StudySectionId,
  ValuationBandStats,
} from '../types/financial.ts';

export {
  validateCustomFormula,
  extractFormulaDependencies,
  evaluateFormulaExpression,
  CUSTOM_FORMULA_TEMPLATES,
  createCustomMetricKey,
} from './chartFormulaParser.ts';

const CUSTOM_METRICS_STORAGE_KEY = 'equitypeerpace.customMetrics.v1';
const SAVED_LAYOUTS_STORAGE_KEY = 'equitypeerpace.chartLayouts.v1';
const COLLAPSED_SECTIONS_STORAGE_KEY = 'equitypeerpace.collapsedSections.v1';

const VALUATION_BAND_METRIC_KEYS = new Set<MetricKey>([
  'hist_pe',
  'val_q_pe',
  'val_q_ev_ebitda',
  'val_q_pb',
  'val_q_mcap_sales',
  'val_fwd_pe',
  'val_fwd_ev_ebitda',
]);

export function isValuationBandSupportedMetric(metric: MetricKey): boolean {
  return VALUATION_BAND_METRIC_KEYS.has(metric);
}

export function isCustomMetricKey(key: string): key is CustomMetricKey {
  return typeof key === 'string' && key.startsWith('custom_');
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const weight = idx - lo;
  return sorted[lo] * (1 - weight) + sorted[hi] * weight;
}

/**
 * Computes Median, P25/P75, Mean, ±1 SD valuation bands, and current Z-score
 * for a single peer across the historical slots of the visible chart rows.
 */
export function computeValuationBandStats(
  rows: readonly { isFuture?: boolean; [key: string]: unknown }[],
  ticker: string,
  metric: MetricKey,
): ValuationBandStats | null {
  if (!ticker || !isValuationBandSupportedMetric(metric)) return null;

  const vals: number[] = [];
  for (const row of rows) {
    if (row.isFuture) continue;
    const raw = row[ticker];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      vals.push(raw);
    }
  }

  if (vals.length < 3) return null;

  const current = vals[vals.length - 1] ?? null;
  const sorted = [...vals].sort((a, b) => a - b);
  const n = vals.length;
  const mean = vals.reduce((s, v) => s + v, 0) / n;
  const variance = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(Math.max(0, variance));

  const median = quantile(sorted, 0.5);
  const p25 = quantile(sorted, 0.25);
  const p75 = quantile(sorted, 0.75);
  const upper1Sd = mean + stdDev;
  const lower1Sd = Math.max(0, mean - stdDev);
  const zScore =
    current !== null && stdDev > 1e-6 ? round2((current - mean) / stdDev) : null;

  return {
    ticker,
    metric,
    current: current !== null ? round2(current) : null,
    median: round2(median),
    mean: round2(mean),
    stdDev: round2(stdDev),
    upper1Sd: round2(upper1Sd),
    lower1Sd: round2(lower1Sd),
    p25: round2(p25),
    p75: round2(p75),
    sampleCount: n,
    zScore,
  };
}


// ---------------------------------------------------------------------------
// Built-in & Saved Chart Layouts
// ---------------------------------------------------------------------------

export const BUILT_IN_CHART_LAYOUTS: SavedChartLayout[] = [
  {
    id: 'builtin-val-vs-growth',
    name: 'Valuation vs. Growth',
    metrics: ['stock_price', 'val_fwd_pe', 'q_sales', 'q_opm', 'val_fwd_ev_ebitda'],
    isBuiltIn: true,
    description: 'Pair trailing/forward multiples directly with quarterly revenue growth and margins.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-cash-efficiency',
    name: 'Cash & Capital Efficiency',
    metrics: ['stock_price', 'cf_operating', 'cf_fcf', 'cf_cfo_ebitda', 'ratio_roce', 'ratio_ccc'],
    isBuiltIn: true,
    description: 'Track operating cash generation, FCF, ROCE, and cash conversion cycle.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'builtin-multiples-bs',
    name: 'Valuation Multiples & Debt',
    metrics: ['val_q_pe', 'val_q_ev_ebitda', 'val_q_pb', 'val_q_mcap_sales', 'bs_borrowings'],
    isBuiltIn: true,
    description: 'Compare historical P/E, EV/EBITDA, P/B, and Market Cap/Sales alongside borrowings.',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

// ---------------------------------------------------------------------------
// Safe Browser Storage Helpers
// ---------------------------------------------------------------------------

export function loadCustomMetricsFromStorage(): CustomFormulaMetric[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_METRICS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomFormulaMetric =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CustomFormulaMetric).key === 'string' &&
        isCustomMetricKey((item as CustomFormulaMetric).key) &&
        typeof (item as CustomFormulaMetric).label === 'string' &&
        typeof (item as CustomFormulaMetric).formula === 'string',
    );
  } catch {
    return [];
  }
}

export function saveCustomMetricsToStorage(metrics: CustomFormulaMetric[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CUSTOM_METRICS_STORAGE_KEY, JSON.stringify(metrics));
  } catch {
    // Ignore quota errors
  }
}

export function loadSavedChartLayoutsFromStorage(): SavedChartLayout[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_LAYOUTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedChartLayout =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedChartLayout).id === 'string' &&
        typeof (item as SavedChartLayout).name === 'string' &&
        Array.isArray((item as SavedChartLayout).metrics) &&
        (item as SavedChartLayout).metrics.length > 0,
    );
  } catch {
    return [];
  }
}

export function saveChartLayoutsToStorage(layouts: SavedChartLayout[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      SAVED_LAYOUTS_STORAGE_KEY,
      JSON.stringify(layouts.filter((l) => !l.isBuiltIn)),
    );
  } catch {
    // Ignore quota errors
  }
}

export function loadCollapsedSectionsFromStorage(): Partial<Record<StudySectionId, boolean>> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(COLLAPSED_SECTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Partial<Record<StudySectionId, boolean>>;
  } catch {
    return {};
  }
}

export function saveCollapsedSectionsToStorage(
  map: Partial<Record<StudySectionId, boolean>>,
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(COLLAPSED_SECTIONS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}
