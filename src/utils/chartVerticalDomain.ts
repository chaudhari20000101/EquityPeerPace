import type { MetricUnit } from '../types/financial.ts';
import type { AlignedChartRow } from './valuation.ts';
import {
  clampVerticalWindow,
  isDefaultVerticalWindow,
  type VerticalWindow,
} from './chartVerticalZoom.ts';

/**
 * Computes the auto-fit shared Y-axis [min, max] across all visible peer series
 * (and optional per-peer guidance range keys) in a chart pane.
 */
export function computeBaseSharedDomain(
  rows: AlignedChartRow[],
  visibleTickers: string[],
  guidanceTickers?: string[] | null,
): [number, number] | null {
  let min = Infinity;
  let max = -Infinity;
  const guidedSet = new Set(guidanceTickers ?? []);

  for (const row of rows) {
    for (const ticker of visibleTickers) {
      const v = row[ticker];
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (guidedSet.has(ticker)) {
        const low = row[`guidLow__${ticker}`];
        const mid = row[`guidMid__${ticker}`];
        const high = row[`guidHigh__${ticker}`];
        for (const gv of [low, mid, high]) {
          if (typeof gv === 'number' && Number.isFinite(gv)) {
            if (gv < min) min = gv;
            if (gv > max) max = gv;
          }
        }
      }
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return null;
  }

  if (min === max) {
    const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
    const lower = min >= 0 ? Math.max(0, min - pad) : min - pad;
    return [
      Math.floor(lower * 100) / 100,
      Math.ceil((max + pad) * 100) / 100,
    ];
  }

  const span = max - min;
  const pad = span * 0.06;
  const lower = min >= 0 ? Math.max(0, min - pad) : min - pad;
  const upper = max + pad;

  return [
    Math.floor(lower * 100) / 100,
    Math.ceil(upper * 100) / 100,
  ];
}

function roundDomainEdge(value: number, span: number): number {
  if (!Number.isFinite(value)) return value;
  if (span >= 100) return Math.round(value * 10) / 10;
  if (span >= 1) return Math.round(value * 100) / 100;
  return Math.round(value * 1000) / 1000;
}

/**
 * Projects a normalized VerticalWindow onto a base auto-fit [min, max] Y domain.
 * Works identically for both shared Y-axis domains and per-peer Multi-Y-axis domains.
 */
export function applyVerticalWindowToDomain(
  baseDomain: [number, number],
  win?: VerticalWindow | null,
): [number, number] {
  const [baseMin, baseMax] = baseDomain;
  if (!Number.isFinite(baseMin) || !Number.isFinite(baseMax) || baseMax <= baseMin) {
    return baseDomain;
  }
  if (isDefaultVerticalWindow(win)) {
    return [baseMin, baseMax];
  }

  const safe = clampVerticalWindow(win!);
  const totalSpan = baseMax - baseMin;
  const nextMin = baseMin + totalSpan * safe.bottom;
  const nextMax = baseMin + totalSpan * safe.top;
  const visibleSpan = nextMax - nextMin;

  return [
    roundDomainEdge(nextMin, visibleSpan),
    roundDomainEdge(nextMax, visibleSpan),
  ];
}

/**
 * Formats Y-axis tick labels with adaptive precision when tightly zoomed in
 * so adjacent ticks stay distinct instead of collapsing to duplicate integers.
 */
export function formatZoomAwareAxisTick(
  value: number,
  unit: MetricUnit,
  fairComparison: boolean,
  domainSpan?: number,
): string {
  if (!Number.isFinite(value)) return '';
  const tightPrecision =
    typeof domainSpan === 'number' && Number.isFinite(domainSpan)
      ? domainSpan < 1
        ? 2
        : domainSpan < 12
          ? 1
          : 0
      : 0;

  if (fairComparison) {
    const sign = value > 0 ? '+' : '';
    const formatted = tightPrecision > 0 ? value.toFixed(tightPrecision) : String(Math.round(value));
    return `${sign}${formatted}%`;
  }
  if (unit === '%') {
    return tightPrecision > 0 ? `${value.toFixed(tightPrecision)}%` : `${Math.round(value)}%`;
  }
  if (unit === 'x') {
    return tightPrecision > 0 ? `${value.toFixed(tightPrecision)}x` : `${Math.round(value)}x`;
  }
  if (unit === 'days') {
    return tightPrecision > 0 ? `${value.toFixed(tightPrecision)}d` : `${Math.round(value)}d`;
  }
  if (unit === 'count') {
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000) {
      const decimals = typeof domainSpan === 'number' && domainSpan < 5_000 ? 1 : 0;
      return `${(value / 1_000).toFixed(decimals)}k`;
    }
    return String(Math.round(value));
  }
  if (Math.abs(value) >= 10_000) {
    const decimals = typeof domainSpan === 'number' && domainSpan < 10_000 ? 1 : 0;
    return `${(value / 1_000).toFixed(decimals)}k`;
  }
  if (Math.abs(value) >= 1_000) {
    const decimals = typeof domainSpan === 'number' && domainSpan < 500 ? 2 : 1;
    return `${(value / 1_000).toFixed(decimals)}k`;
  }
  if (tightPrecision > 0) {
    return value.toFixed(tightPrecision);
  }
  return String(Math.round(value));
}
