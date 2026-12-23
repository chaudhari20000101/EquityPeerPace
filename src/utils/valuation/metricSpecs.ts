import type {
  CustomFormulaMetric,
  MetricDefinition,
  MetricKey,
  UserChartSettings,
} from '../../types/financial.ts';
import {
  extractFormulaDependencies,
  isCustomMetricKey,
} from '../chartEnhancements.ts';
import {
  EXTENDED_METRIC_SPECS,
  METRIC_CATEGORIES,
  type ScreenerMetricSpec,
} from './metricSpecCatalog.ts';

import { CORE_METRIC_SPECS } from './coreMetricSpecs.ts';

export { METRIC_CATEGORIES, type ScreenerMetricSpec };

export const METRIC_SPECS: ScreenerMetricSpec[] = [
  ...CORE_METRIC_SPECS,
  ...EXTENDED_METRIC_SPECS,
];

export const METRIC_SPEC_BY_KEY = new Map<MetricKey, ScreenerMetricSpec>(
  METRIC_SPECS.map((spec) => [spec.key, spec]),
);

export const METRIC_OPTIONS: MetricDefinition[] = METRIC_SPECS.map(
  ({ key, label, shortLabel, unit, category, isStepSeries, derivationNote }) => ({
    key,
    label,
    shortLabel,
    unit,
    category,
    isStepSeries,
    ...(derivationNote ? { derivationNote } : {}),
  }),
);

export const BUILTIN_METRIC_KEYS = new Set<string>(
  METRIC_SPECS.map((spec) => spec.key),
);

export function toMetricDefinitionFromCustom(custom: CustomFormulaMetric): MetricDefinition {
  const deps = extractFormulaDependencies(custom.formula, BUILTIN_METRIC_KEYS);
  const isStepSeries =
    deps.length > 0 &&
    deps.every((dep) => METRIC_SPEC_BY_KEY.get(dep)?.isStepSeries ?? true);
  return {
    key: custom.key,
    label: custom.label,
    shortLabel: custom.shortLabel,
    unit: custom.unit,
    category: 'Custom Ratios',
    isStepSeries,
    derivationNote: `Custom formula: ${custom.formula} (evaluated across aligned weekly points; {{lag}})`,
  };
}

export function getMetricDefinition(
  key: MetricKey,
  customMetrics: CustomFormulaMetric[] = [],
): MetricDefinition {
  if (isCustomMetricKey(key)) {
    const custom = customMetrics.find((m) => m.key === key);
    if (custom) return toMetricDefinitionFromCustom(custom);
  }
  return METRIC_OPTIONS.find((m) => m.key === key) ?? METRIC_OPTIONS[0];
}

/**
 * Returns a human-readable derivation explanation for metrics calculated in-app
 * (Trailing 12M rolling sums, Valuation multiples, and Custom Formula Ratios),
 * or null for Stock Price and metrics plotted directly from Screener.in tables.
 */
export function getMetricDerivationNote(
  key: MetricKey,
  reportingLagDays = 45,
  customMetrics: CustomFormulaMetric[] = [],
): string | null {
  const lagText =
    reportingLagDays > 0
      ? `+${reportingLagDays}d reporting lag`
      : '0d lag (raw quarter-end dates)';

  if (isCustomMetricKey(key)) {
    const custom = customMetrics.find((m) => m.key === key);
    if (!custom) return null;
    const desc = custom.description?.trim() ? `${custom.description.trim()} · ` : '';
    return `${desc}Formula: ${custom.formula} (evaluated per weekly slot; ${lagText}).`;
  }

  const spec = METRIC_SPEC_BY_KEY.get(key);
  if (!spec?.derivationNote) return null;
  return spec.derivationNote.replace(/\{\{lag\}\}/g, lagText);
}

/**
 * Default ordered chart panes loaded on startup covering Stock Price, Quarterly Results,
 * Balance Sheet, Cash Flows, Ratios, Shareholding Pattern, and Quarterly Valuation.
 * Bank-only (Gross/Net NPA) and non-bank-only (CWIP, Inventory Days, EV/EBITDA) items
 * are automatically included whenever present in the active peer basket.
 */
export const DEFAULT_CHART_METRIC_KEYS: MetricKey[] = [
  'stock_price',
  // Quarterly Results
  'q_sales',
  'q_op',
  'q_opm',
  'q_pbt',
  'q_eps',
  'q_gross_npa',
  'q_net_npa',
  // Balance Sheet
  'bs_borrowings',
  'bs_other_liabilities',
  'bs_cwip',
  'bs_other_assets',
  // Cash Flows
  'cf_operating',
  'cf_net',
  // Ratios
  'ratio_inventory_days',
  // Shareholding Pattern
  'shp_promoters',
  'shp_fii',
  'shp_dii',
  'shp_public',
  'shp_shareholders',
  // Valuation
  'val_q_pe',
  'val_q_pb',
  'val_q_ev_ebitda',
  'val_q_mcap_sales',
];

export function buildDefaultChartPanes(
  availableMetrics?: MetricDefinition[],
): { id: string; metric: MetricKey }[] {
  const validKeys =
    availableMetrics && availableMetrics.length > 0
      ? new Set(availableMetrics.map((m) => m.key))
      : null;

  const keys = validKeys
    ? DEFAULT_CHART_METRIC_KEYS.filter((k) => validKeys.has(k))
    : DEFAULT_CHART_METRIC_KEYS;

  const finalKeys =
    keys.length > 0
      ? keys
      : availableMetrics && availableMetrics.length > 0
        ? [availableMetrics[0].key]
        : ['stock_price' as MetricKey];

  return finalKeys.map((metric, idx) => ({
    id: `pane-default-${idx + 1}-${metric}`,
    metric,
  }));
}

export function reconcileChartPanesForAvailable(
  currentPanes: { id: string; metric: MetricKey }[],
  availableMetrics: MetricDefinition[],
): { id: string; metric: MetricKey }[] {
  if (availableMetrics.length === 0) return currentPanes;
  const validKeys = new Set(availableMetrics.map((m) => m.key));
  const filtered = currentPanes.filter((p) => validKeys.has(p.metric));
  if (filtered.length > 0) return filtered;
  return buildDefaultChartPanes(availableMetrics);
}

const LEGACY_DEFAULT_PANE_SETS: readonly (readonly MetricKey[])[] = [
  ['stock_price', 'q_sales', 'q_opm', 'q_eps', 'val_q_pe', 'val_q_mcap_sales'],
  ['stock_price', 'q_sales', 'q_op', 'q_opm'],
  ['stock_price', 'q_sales', 'q_opm', 'q_eps', 'val_q_pe'],
  ['stock_price', 'q_sales'],
];

export function isLegacyOrCanonicalDefaultPaneMetrics(metrics: readonly string[]): boolean {
  if (metrics.length === 0) return true;
  if (
    metrics.length === DEFAULT_CHART_METRIC_KEYS.length &&
    metrics.every((m, idx) => m === DEFAULT_CHART_METRIC_KEYS[idx])
  ) {
    return true;
  }
  return LEGACY_DEFAULT_PANE_SETS.some(
    (legacy) =>
      metrics.length === legacy.length &&
      metrics.every((m, idx) => m === legacy[idx]),
  );
}

export function shouldAdoptSavedChartPanes(
  settings: Pick<UserChartSettings, 'panes' | 'hasCustomizedPanes'> | null | undefined,
): boolean {
  if (!settings || !Array.isArray(settings.panes) || settings.panes.length < 2) {
    return false;
  }
  if (settings.hasCustomizedPanes === false) {
    return false;
  }
  if (settings.hasCustomizedPanes === true) {
    return true;
  }
  const metrics = settings.panes
    .map((p) => (typeof p?.metric === 'string' ? p.metric.trim() : ''))
    .filter(Boolean);
  return !isLegacyOrCanonicalDefaultPaneMetrics(metrics);
}
