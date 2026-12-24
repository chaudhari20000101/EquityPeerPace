import type {
  BuiltInMetricKey,
  CompanyPeerData,
  CustomFormulaMetric,
  MetricKey,
} from '../../types/financial.ts';
import {
  evaluateFormulaExpression,
  extractFormulaDependencies,
} from '../chartEnhancements.ts';
import { BUILTIN_METRIC_KEYS } from './metricSpecs.ts';
import type { AlignedChartRow, TimelineSlot, ZoomWindow } from './timelineAndZoom.ts';

/**
 * In-place Fair Comparison Mode (0% indexed at the first non-zero finite value
 * of each peer across the visible window), preserving original values in `rawValues`.
 */
export function applyFairComparisonNormalization(
  rows: AlignedChartRow[],
  peers: CompanyPeerData[],
): void {
  const baseByTicker = new Map<string, number>();
  for (const peer of peers) {
    for (const row of rows) {
      const v = row[peer.ticker];
      if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
        baseByTicker.set(peer.ticker, v);
        break;
      }
    }
  }

  for (const row of rows) {
    let rowRaw: Record<string, number> | undefined;
    for (const peer of peers) {
      const v = row[peer.ticker];
      const base = baseByTicker.get(peer.ticker);
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (!rowRaw) rowRaw = {};
        rowRaw[peer.ticker] = v;
        if (base !== undefined && base !== 0) {
          row[peer.ticker] = Math.round(((v - base) / Math.abs(base)) * 10000) / 100;
        }
      }
    }
    if (rowRaw) {
      row.rawValues = rowRaw;
    }
  }
}

export function buildCustomMetricPaneRows(params: {
  peers: CompanyPeerData[];
  timeline: TimelineSlot[];
  visibleTimeline: TimelineSlot[];
  zoomWindow?: ZoomWindow;
  metric: MetricKey;
  fairComparison: boolean;
  reportingLagDays: number;
  customMetrics: CustomFormulaMetric[];
  buildDependencyRows: (dep: BuiltInMetricKey) => AlignedChartRow[];
}): AlignedChartRow[] {
  const {
    peers,
    visibleTimeline,
    metric,
    fairComparison,
    customMetrics,
    buildDependencyRows,
  } = params;

  const customDef = customMetrics.find((m) => m.key === metric);
  const deps: BuiltInMetricKey[] = customDef
    ? extractFormulaDependencies(customDef.formula, BUILTIN_METRIC_KEYS)
    : [];

  const rows: AlignedChartRow[] = visibleTimeline.map((slot) => {
    const row: AlignedChartRow = {
      date: slot.date,
      timestamp: slot.timestamp,
      ...(slot.isFuture ? { isFuture: true } : {}),
    };
    for (const peer of peers) {
      row[peer.ticker] = null;
    }
    return row;
  });

  if (customDef && deps.length > 0 && rows.length > 0) {
    const depRowsByKey = new Map<BuiltInMetricKey, AlignedChartRow[]>();
    for (const dep of deps) {
      depRowsByKey.set(dep, buildDependencyRows(dep));
    }

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.isFuture) continue;

      let rowActualDots: Record<string, string> | undefined;
      for (const peer of peers) {
        const inputs: Record<string, number | null> = {};
        for (const dep of deps) {
          const depRow = depRowsByKey.get(dep)?.[i];
          const val = depRow?.[peer.ticker];
          inputs[dep] = typeof val === 'number' && Number.isFinite(val) ? val : null;
          if (!rowActualDots?.[peer.ticker] && depRow?.actualDots?.[peer.ticker]) {
            if (!rowActualDots) rowActualDots = {};
            rowActualDots[peer.ticker] = depRow.actualDots[peer.ticker];
          }
        }
        row[peer.ticker] = evaluateFormulaExpression(customDef.formula, inputs);
      }
      if (rowActualDots) {
        row.actualDots = rowActualDots;
      }
    }
  }

  if (fairComparison) {
    applyFairComparisonNormalization(rows, peers);
  }

  return rows;
}
