import type {
  CompanyPeerData,
  CustomFormulaMetric,
  MetricDefinition,
} from '../../types/financial.ts';
import { extractFormulaDependencies } from '../chartEnhancements.ts';
import {
  BUILTIN_METRIC_KEYS,
  METRIC_OPTIONS,
  METRIC_SPECS,
  toMetricDefinitionFromCustom,
} from './metricSpecs.ts';
import {
  findRowByKeywords,
  isValuationStepMetric,
  normalizeRowLabel,
} from './tableHelpers.ts';
import { parsePeriodEndMs } from './timelineAndZoom.ts';
import {
  computeValuationSeriesForPeer,
  computeWeeklyPeSeries,
} from './valuationMultiples.ts';

/**
 * Returns only the chart parameters actually present with numeric data in at least one
 * active peer in the current basket, and dynamically formats bank/non-bank alias labels
 * (e.g. Sales vs Revenue, Operating Profit vs Financing Profit, OPM % vs Financing Margin %).
 */
export function getAvailableMetricOptions(
  peers: CompanyPeerData[],
  customMetrics: CustomFormulaMetric[] = [],
): MetricDefinition[] {
  if (peers.length === 0) {
    return [...METRIC_OPTIONS, ...customMetrics.map(toMetricDefinitionFromCustom)];
  }

  const available: MetricDefinition[] = [];

  for (const spec of METRIC_SPECS) {
    if (spec.key === 'stock_price') {
      if (peers.some((p) => p.weeklyPrices.length > 0)) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
        });
      }
      continue;
    }

    if (spec.key === 'hist_pe') {
      if (peers.some((p) => computeWeeklyPeSeries(p, 45).length > 0)) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
          ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
        });
      }
      continue;
    }

    if (isValuationStepMetric(spec.key)) {
      const hasValData = peers.some(
        (p) =>
          computeValuationSeriesForPeer(p, spec.key, 45).length > 0 ||
          computeValuationSeriesForPeer(p, spec.key, 0).length > 0,
      );
      if (hasValData) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
          ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
        });
      }
      continue;
    }

    if (!spec.section || !spec.keywords) continue;

    const minPoints = spec.rollingWindow ?? 1;
    let hasAnyData = false;
    let sawPrimary = false;
    let sawSecondary = false;

    for (const peer of peers) {
      const table = peer.screener[spec.section];
      const row = findRowByKeywords(table, spec.keywords);
      if (!row) continue;

      let validDatedCount = 0;
      for (let i = 0; i < table.columns.length; i++) {
        if (
          parsePeriodEndMs(table.columns[i]) !== null &&
          typeof row.values[i] === 'number' &&
          Number.isFinite(row.values[i])
        ) {
          validDatedCount++;
        }
      }

      if (validDatedCount >= minPoints) {
        hasAnyData = true;
        if (spec.aliasLabels) {
          const cleanLabel = normalizeRowLabel(row.label);
          if (cleanLabel === spec.aliasLabels.primaryKeyword) sawPrimary = true;
          if (cleanLabel === spec.aliasLabels.secondaryKeyword) sawSecondary = true;
        }
      }
    }

    if (!hasAnyData) continue;

    let displayLabel = spec.label;
    if (spec.aliasLabels) {
      if (sawPrimary && sawSecondary) {
        displayLabel = spec.aliasLabels.mixedLabel;
      } else if (sawSecondary && !sawPrimary) {
        displayLabel = spec.aliasLabels.secondaryLabel;
      } else if (sawPrimary && !sawSecondary) {
        displayLabel = spec.aliasLabels.primaryLabel;
      }
    }

    available.push({
      key: spec.key,
      label: displayLabel,
      shortLabel: spec.shortLabel,
      unit: spec.unit,
      category: spec.category,
      isStepSeries: spec.isStepSeries,
      ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
    });
  }

  if (customMetrics.length > 0) {
    const availableKeySet = new Set<string>(available.map((m) => m.key));
    for (const custom of customMetrics) {
      const deps = extractFormulaDependencies(custom.formula, BUILTIN_METRIC_KEYS);
      if (deps.length > 0 && deps.every((d) => availableKeySet.has(d))) {
        available.push(toMetricDefinitionFromCustom(custom));
      }
    }
  }

  return available;
}
