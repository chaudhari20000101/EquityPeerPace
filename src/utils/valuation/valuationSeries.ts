import type {
  BuiltInMetricKey,
  CompanyPeerData,
  CustomFormulaMetric,
  MetricKey,
} from '../../types/financial.ts';
import {
  evaluateFormulaExpression,
  extractFormulaDependencies,
  isCustomMetricKey,
} from '../chartEnhancements.ts';
import {
  BUILTIN_METRIC_KEYS,
  METRIC_SPEC_BY_KEY,
} from './metricSpecs.ts';
import {
  buildStepSeriesFromTable,
  interpolateSeriesAtTimestamp,
  isValuationStepMetric,
  snapSeriesToWeeklyTimeline,
  type DatedPoint,
} from './tableHelpers.ts';
import {
  type AlignedChartRow,
  type TimelineSlot,
  type ZoomWindow,
} from './timelineAndZoom.ts';
import {
  computeGuidanceProjection,
  computeTrailingEvEbitda,
  computeValuationSeriesForPeer,
  computeWeeklyPeSeries,
} from './valuationMultiples.ts';
import { computePeerRadarMetrics } from './peerRadarSeries.ts';

export {
  computeGuidanceProjection,
  computePeerRadarMetrics,
  computeTrailingEvEbitda,
  computeValuationSeriesForPeer,
  computeWeeklyPeSeries,
};
export { getAvailableMetricOptions } from './availableMetrics.ts';

function getMetricStepSeriesForPeer(
  peer: CompanyPeerData,
  metric: MetricKey,
  reportingLagDays: number,
): DatedPoint[] {
  if (isValuationStepMetric(metric)) {
    return computeValuationSeriesForPeer(peer, metric, reportingLagDays);
  }
  const spec = METRIC_SPEC_BY_KEY.get(metric);
  if (!spec || !spec.section || !spec.keywords) return [];
  return buildStepSeriesFromTable(
    peer.screener[spec.section],
    spec.keywords,
    reportingLagDays,
    spec.rollingWindow ?? 1,
  );
}



/**
 * Builds an aligned historical weekly dataset for a single line-chart pane, supporting
 * shared X-axis zoom, Fair Comparison Mode (0% indexed at start of visible zoomed window),
 * and Reporting Delay Alignment (~45 days). Future slots keep actual peer values null so
 * actual lines always terminate cleanly at latest reported data.
 */
export function buildAlignedPaneData(params: {
  peers: CompanyPeerData[];
  timeline: TimelineSlot[];
  zoomWindow?: ZoomWindow;
  metric: MetricKey;
  fairComparison: boolean;
  reportingLagDays: number;
  customMetrics?: CustomFormulaMetric[];
}): AlignedChartRow[] {
  const {
    peers,
    timeline,
    zoomWindow,
    metric,
    fairComparison,
    reportingLagDays,
    customMetrics = [],
  } = params;

  const visibleTimeline = zoomWindow
    ? timeline.slice(
        Math.max(0, zoomWindow.start),
        Math.min(timeline.length, zoomWindow.end + 1),
      )
    : timeline;

  if (isCustomMetricKey(metric)) {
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
        depRowsByKey.set(
          dep,
          buildAlignedPaneData({
            peers,
            timeline,
            zoomWindow,
            metric: dep,
            fairComparison: false,
            reportingLagDays,
          }),
        );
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

    return rows;
  }

  const historicalTimeline = timeline.filter((slot) => !slot.isFuture);

  // Precompute lookup maps per peer
  const priceMaps = new Map<string, Map<string, number>>();
  const stepMaps = new Map<string, DatedPoint[]>();
  const dotLabelMaps = new Map<string, Map<string, string>>();
  const peMaps = new Map<string, Map<string, number>>();

  for (const peer of peers) {
    if (metric === 'stock_price') {
      const m = new Map<string, number>();
      for (const pt of peer.weeklyPrices) {
        m.set(pt.date, pt.close);
      }
      priceMaps.set(peer.ticker, m);
    } else if (metric === 'hist_pe') {
      const weeklyPe = computeWeeklyPeSeries(peer, reportingLagDays);
      const m = new Map<string, number>();
      for (const pt of weeklyPe) {
        m.set(pt.date, pt.pe);
      }
      peMaps.set(peer.ticker, m);
    } else {
      const rawSeries = getMetricStepSeriesForPeer(peer, metric, reportingLagDays);
      const { snappedPoints, dotLabelByDate } = snapSeriesToWeeklyTimeline(
        rawSeries,
        historicalTimeline,
      );
      stepMaps.set(peer.ticker, snappedPoints);
      dotLabelMaps.set(peer.ticker, dotLabelByDate);
    }
  }

  // Raw historical values per row (future slots stay null for actuals)
  const rows: AlignedChartRow[] = visibleTimeline.map((slot) => {
    const row: AlignedChartRow = {
      date: slot.date,
      timestamp: slot.timestamp,
      ...(slot.isFuture ? { isFuture: true } : {}),
    };

    if (slot.isFuture) {
      for (const peer of peers) {
        row[peer.ticker] = null;
      }
      return row;
    }

    let rowActualDots: Record<string, string> | undefined;

    for (const peer of peers) {
      let val: number | null = null;
      if (metric === 'stock_price') {
        val = priceMaps.get(peer.ticker)?.get(slot.date) ?? null;
      } else if (metric === 'hist_pe') {
        val = peMaps.get(peer.ticker)?.get(slot.date) ?? null;
      } else {
        const series = stepMaps.get(peer.ticker) ?? [];
        val = interpolateSeriesAtTimestamp(series, slot.timestamp);
        const dotLabel = dotLabelMaps.get(peer.ticker)?.get(slot.date);
        if (dotLabel && val !== null && Number.isFinite(val)) {
          if (!rowActualDots) rowActualDots = {};
          rowActualDots[peer.ticker] = dotLabel;
        }
      }
      row[peer.ticker] = val;
    }

    if (rowActualDots) {
      row.actualDots = rowActualDots;
    }
    return row;
  });

  // Track first non-null base value per peer across the visible zoomed window
  const baseByTicker = new Map<string, number>();
  if (fairComparison) {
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

  return rows;
}

/**
 * Computes tight independent [min, max] Y-axis domains per peer across the currently
 * visible chart rows so each peer's line fits the full height of the chart pane
 * regardless of differences in company scale. Includes active guidance range bounds
 * for `guidanceTicker` so dashed Low/Mid/High lines never clip.
 */
export function computePeerAxisDomains(
  rows: AlignedChartRow[],
  tickers: string[],
  guidanceTickers?: string | string[] | null,
): Record<string, [number, number]> {
  const domains: Record<string, [number, number]> = {};
  const guidedSet = new Set<string>(
    Array.isArray(guidanceTickers)
      ? guidanceTickers
      : guidanceTickers
        ? [guidanceTickers]
        : [],
  );

  for (const ticker of tickers) {
    let min = Infinity;
    let max = -Infinity;
    const includeLegacyGuidance =
      typeof guidanceTickers === 'string' && guidanceTickers === ticker;
    const includePeerGuidance = guidedSet.size === 0 || guidedSet.has(ticker);
    const lowKey = `guidLow__${ticker}`;
    const midKey = `guidMid__${ticker}`;
    const highKey = `guidHigh__${ticker}`;

    for (const row of rows) {
      const v = row[ticker];
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (includePeerGuidance) {
        for (const gv of [row[lowKey], row[midKey], row[highKey]]) {
          if (typeof gv === 'number' && Number.isFinite(gv)) {
            if (gv < min) min = gv;
            if (gv > max) max = gv;
          }
        }
      }
      if (includeLegacyGuidance) {
        for (const gv of [row.guidLow, row.guidMid, row.guidHigh]) {
          if (typeof gv === 'number' && Number.isFinite(gv)) {
            if (gv < min) min = gv;
            if (gv > max) max = gv;
          }
        }
      }
    }

    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      domains[ticker] = [0, 1];
      continue;
    }

    if (min === max) {
      const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
      const lower = min >= 0 ? Math.max(0, min - pad) : min - pad;
      domains[ticker] = [
        Math.floor(lower * 100) / 100,
        Math.ceil((max + pad) * 100) / 100,
      ];
      continue;
    }

    const span = max - min;
    const pad = span * 0.06;
    const lower = min >= 0 ? Math.max(0, min - pad) : min - pad;
    const upper = max + pad;

    domains[ticker] = [
      Math.floor(lower * 100) / 100,
      Math.ceil(upper * 100) / 100,
    ];
  }

  return domains;
}
