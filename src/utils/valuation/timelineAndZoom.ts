import type {
  ChartGuidanceMarkerMeta,
  CompanyPeerData,
  TimeframeRange,
} from '../../types/financial.ts';

export interface AlignedChartRow {
  date: string;
  timestamp: number;
  /** True for weekly slots extending beyond the latest historical market date when forward guidance exists */
  isFuture?: boolean;
  /** Maps ticker -> actual period label (e.g. "Sep 2026", "Mar 2025") when this weekly slot is an actual reported value */
  actualDots?: Record<string, string>;
  /** Stores actual un-indexed values (keyed by ticker) so tooltips show real figures alongside % in Fair Comparison Mode */
  rawValues?: Record<string, number>;
  /** Legacy single-peer guidance range curves (preserved for backward compatibility) */
  guidLow?: number;
  guidMid?: number;
  guidHigh?: number;
  /** Legacy single-peer guidance marker metadata */
  guidMarker?: ChartGuidanceMarkerMeta;
  /** Per-peer clickable guidance marker metadata keyed by ticker (supports All Peers overlays) */
  guidMarkers?: Record<string, ChartGuidanceMarkerMeta>;
  // Dynamic peer values keyed by ticker (e.g. row['TRENT'] = 3208) and per-peer guidance keys (guidLow__TRENT, etc.)
  [key: string]:
    | string
    | number
    | boolean
    | null
    | undefined
    | Record<string, string>
    | Record<string, number>
    | Record<string, ChartGuidanceMarkerMeta>
    | ChartGuidanceMarkerMeta;
}

export interface TimelineSlot {
  date: string;
  timestamp: number;
  /** True when slot represents a forward guided week beyond latest historical price data */
  isFuture?: boolean;
}

export {
  clampZoomWindow,
  getInitialZoomWindowForTimeframe,
  panZoomWindow,
  zoomWindowAroundCenter,
  type ZoomWindow,
} from './zoomWindowMath.ts';

/**
 * Parses a Screener period label like "Sep 2026" or "Mar 2025" into its month-end UTC timestamp (ms).
 */
export function parsePeriodEndMs(label: string): number | null {
  const trimmed = label.trim();
  if (!trimmed || trimmed.toUpperCase() === 'TTM') return null;

  const months: Record<string, number> = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11,
  };

  const match = trimmed.match(/^([A-Za-z]{3})\s+(\d{4})(?:\s*\([^)]*\))?$/);
  if (!match) return null;

  const monthIdx = months[match[1].toLowerCase()];
  const year = Number.parseInt(match[2], 10);
  if (monthIdx === undefined || !Number.isFinite(year)) return null;

  return Date.UTC(year, monthIdx + 1, 0);
}

/**
 * Adds reporting delay (default ~45 days) to a quarter-end date to reflect when investors
 * realistically received quarterly earnings results.
 */
export function applyReportingLag(periodEndMs: number, reportingLagDays: number): number {
  return periodEndMs + reportingLagDays * 24 * 60 * 60 * 1000;
}

function getCutoffMs(latestMs: number, range: TimeframeRange): number {
  const years = range === '1y' ? 1 : range === '3y' ? 3 : 5;
  return latestMs - years * 365.25 * 24 * 60 * 60 * 1000;
}

/**
 * Builds the master synchronized historical weekly timeline across all active peers.
 * Optionally appends future weekly Friday slots (`isFuture: true`) up to `forwardEndMs`
 * strictly when real/custom forward guidance exists (capped at ~3.15 years / 165 weeks).
 */
export function buildMasterWeeklyTimeline(
  peers: CompanyPeerData[],
  range: TimeframeRange,
  forwardEndMs?: number | null,
): TimelineSlot[] {
  const dateMap = new Map<string, number>();

  for (const peer of peers) {
    for (const pt of peer.weeklyPrices) {
      if (!dateMap.has(pt.date)) {
        dateMap.set(pt.date, pt.timestamp);
      }
    }
  }

  // Fallback for Screener-only HTML imports when Yahoo Finance price history is unavailable
  if (dateMap.size === 0 && peers.length > 0) {
    let minPeriodMs = Infinity;
    let maxPeriodMs = -Infinity;

    for (const peer of peers) {
      const allCols = [
        ...peer.screener.quarters.columns,
        ...peer.screener.profitLoss.columns,
        ...peer.screener.balanceSheet.columns,
      ];
      for (const col of allCols) {
        const ms = parsePeriodEndMs(col);
        if (ms !== null) {
          if (ms < minPeriodMs) minPeriodMs = ms;
          if (ms > maxPeriodMs) maxPeriodMs = ms;
        }
      }
    }

    if (Number.isFinite(minPeriodMs) && Number.isFinite(maxPeriodMs)) {
      const weekMs = 7 * 24 * 60 * 60 * 1000;
      const startMs = Math.max(minPeriodMs, maxPeriodMs - 5.2 * 365.25 * 24 * 60 * 60 * 1000);
      const endMs = Math.min(Date.now(), maxPeriodMs + 48 * 24 * 60 * 60 * 1000);
      let cursorMs = startMs;
      let count = 0;
      while (cursorMs <= endMs && count < 320) {
        const d = new Date(cursorMs);
        const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
          d.getUTCDate(),
        ).padStart(2, '0')}`;
        dateMap.set(iso, cursorMs);
        cursorMs += weekMs;
        count++;
      }
    }
  }

  const allSorted: TimelineSlot[] = Array.from(dateMap.entries())
    .map(([date, timestamp]) => ({ date, timestamp }))
    .sort((a, b) => a.timestamp - b.timestamp);

  if (allSorted.length === 0) return [];

  const latestMs = allSorted[allSorted.length - 1].timestamp;
  const cutoffMs = getCutoffMs(latestMs, range);
  const historical = allSorted.filter((d) => d.timestamp >= cutoffMs);

  if (
    typeof forwardEndMs === 'number' &&
    Number.isFinite(forwardEndMs) &&
    forwardEndMs > latestMs
  ) {
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const maxFutureWeeks = 165;
    let cursorMs = latestMs + weekMs;
    let added = 0;

    while (cursorMs <= forwardEndMs + weekMs && added < maxFutureWeeks) {
      const d = new Date(cursorMs);
      const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
        d.getUTCDate(),
      ).padStart(2, '0')}`;
      historical.push({
        date: iso,
        timestamp: cursorMs,
        isFuture: true,
      });
      cursorMs += weekMs;
      added++;
    }
  }

  return historical;
}
