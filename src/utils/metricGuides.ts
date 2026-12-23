import type {
  BuiltInMetricKey,
  CustomFormulaMetric,
  MetricCategory,
  MetricDefinition,
  MetricKey,
} from '../types/financial.ts';
import { CORE_METRIC_GUIDES, type MetricGuide } from './metricGuides/coreMetricGuides.ts';
import { EXTENDED_METRIC_GUIDES } from './metricGuides/extendedMetricGuides.ts';

export type { MetricGuide };

/**
 * Plain-English analytical guide for every chartable financial parameter across all built-in categories.
 * Every BuiltInMetricKey is strictly type-checked so no dropdown option is ever missing a hover guide.
 */
export const METRIC_GUIDES: Record<BuiltInMetricKey, MetricGuide> = {
  ...CORE_METRIC_GUIDES,
  ...EXTENDED_METRIC_GUIDES,
};

export function getMetricGuide(
  key: MetricKey,
  customMetrics: CustomFormulaMetric[] = [],
): MetricGuide {
  if (!key.startsWith('custom_')) {
    return METRIC_GUIDES[key as BuiltInMetricKey];
  }
  const custom = customMetrics.find((m) => m.key === key);
  if (custom) {
    return {
      what: custom.description?.trim()
        ? `${custom.description.trim()} (Formula: ${custom.formula})`
        : `Custom ratio evaluated across every aligned weekly slot using formula: ${custom.formula}.`,
      peerCheck:
        'Each peer evaluates the exact same formula on its native weekly and Screener statements, making cross-company comparisons apples-to-apples.',
      direction:
        'Compare absolute ratio levels or switch on Fair Comparison % to see which peer improved fastest over the selected window.',
    };
  }
  return {
    what: 'User-defined custom formula ratio evaluated over synchronized weekly peer series.',
    peerCheck: 'Evaluates cleanly across every peer that has values for all referenced formula inputs.',
    direction: 'Use alongside P/E, EV/EBITDA, or growth panes to spot valuation-vs-fundamental divergence.',
  };
}

export interface MetricCategoryGroup {
  category: MetricCategory;
  options: MetricDefinition[];
}

/**
 * Filters grouped chart metric categories by label, shortLabel, or category name.
 * Returns only non-empty category groups preserving original category ordering.
 */
export function filterMetricCategories(
  groups: MetricCategoryGroup[],
  rawQuery: string,
): MetricCategoryGroup[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return groups;

  const tokens = query.split(/\s+/).filter(Boolean);
  const filtered: MetricCategoryGroup[] = [];

  for (const group of groups) {
    const categoryLower = group.category.toLowerCase();
    const matchedOptions = group.options.filter((opt) => {
      const haystack = `${opt.label} ${opt.shortLabel} ${categoryLower}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
    if (matchedOptions.length > 0) {
      filtered.push({
        category: group.category,
        options: matchedOptions,
      });
    }
  }

  return filtered;
}

export type MetricNavDirection =
  | 'next'
  | 'prev'
  | 'first'
  | 'last'
  | 'pageDown'
  | 'pageUp';

/**
 * Computes the next highlighted MetricKey for keyboard navigation inside
 * the searchable metric dropdown list.
 */
export function getNextMetricOptionKey(
  options: MetricDefinition[],
  currentKey: MetricKey | null,
  direction: MetricNavDirection,
  pageStep = 6,
): MetricKey | null {
  const len = options.length;
  if (len === 0) return null;

  if (direction === 'first') return options[0].key;
  if (direction === 'last') return options[len - 1].key;

  const currentIdx = currentKey
    ? options.findIndex((opt) => opt.key === currentKey)
    : -1;

  if (direction === 'next') {
    const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % len;
    return options[nextIdx].key;
  }

  if (direction === 'prev') {
    const prevIdx = currentIdx < 0 ? len - 1 : (currentIdx - 1 + len) % len;
    return options[prevIdx].key;
  }

  if (direction === 'pageDown') {
    const baseIdx = currentIdx < 0 ? 0 : currentIdx;
    return options[Math.min(len - 1, baseIdx + pageStep)].key;
  }

  // pageUp
  const baseIdx = currentIdx < 0 ? len - 1 : currentIdx;
  return options[Math.max(0, baseIdx - pageStep)].key;
}
