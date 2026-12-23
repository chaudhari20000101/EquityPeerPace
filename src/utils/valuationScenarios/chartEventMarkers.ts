import type {
  CompanyPeerData,
  GuidanceMetric,
  GuidanceRevisionDirection,
  ManagementGuidance,
} from '../../types/financial.ts';
import {
  getGuidanceMetricShortLabel,
  normalizeManagementGuidance,
} from '../guidance.ts';
import { parsePeriodEndMs } from '../valuation.ts';

export interface ChartEventMarker {
  id: string;
  date: string;
  timestamp: number;
  kind: 'earnings' | 'guidance_revision';
  ticker: string;
  peerIndex: number;
  label: string;
  title: string;
  detail: string;
  direction?: GuidanceRevisionDirection;
  entryId?: string;
}

export const CHART_EVENTS_STORAGE_KEY = 'equitypeerpace.chartEvents.v1';

export function loadShowChartEvents(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CHART_EVENTS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveShowChartEvents(show: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHART_EVENTS_STORAGE_KEY, show ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

function directionArrow(dir?: GuidanceRevisionDirection): string {
  switch (dir) {
    case 'raised':
      return '↑';
    case 'lowered':
      return '↓';
    case 'narrowed':
    case 'widened':
      return '↔';
    default:
      return '→';
  }
}

function shortQuarterCode(periodLabel: string): string {
  const m = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})$/i.exec(
    periodLabel.trim(),
  );
  if (!m) return periodLabel.slice(0, 6);
  const mon = m[1].slice(0, 3).toLowerCase();
  const yr = m[2].slice(2);
  if (mon === 'jun') return `Q1'${yr}`;
  if (mon === 'sep') return `Q2'${yr}`;
  if (mon === 'dec') return `Q3'${yr}`;
  if (mon === 'mar') return `Q4'${yr}`;
  return `${m[1].slice(0, 3)}'${yr}`;
}

/**
 * Extracts de-duplicated inline earnings release & guidance revision markers
 * aligned to exact dates in the visible chart timeline window.
 */
export function buildChartEventMarkers(params: {
  peers: CompanyPeerData[];
  visibleDates: Array<{ date: string; timestamp: number; isFuture?: boolean }>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  reportingLagDays: number;
  focalTicker: string | null;
  maxMarkers?: number;
}): ChartEventMarker[] {
  const {
    peers,
    visibleDates,
    guidanceByTicker,
    reportingLagDays,
    focalTicker,
    maxMarkers = 10,
  } = params;

  const historicalSlots = visibleDates.filter((s) => !s.isFuture);
  if (historicalSlots.length === 0 || peers.length === 0) return [];

  const minTs = historicalSlots[0].timestamp - 10 * 86_400_000;
  const maxTs = historicalSlots[historicalSlots.length - 1].timestamp + 10 * 86_400_000;

  const findNearestSlot = (targetMs: number) => {
    let best = historicalSlots[0];
    let bestDiff = Math.abs(best.timestamp - targetMs);
    for (let i = 1; i < historicalSlots.length; i++) {
      const diff = Math.abs(historicalSlots[i].timestamp - targetMs);
      if (diff < bestDiff) {
        best = historicalSlots[i];
        bestDiff = diff;
      }
    }
    return best;
  };

  const orderedPeers = focalTicker
    ? peers.filter((p) => p.ticker === focalTicker)
    : peers.slice(0, 3);
  const peersToScan = orderedPeers.length > 0 ? orderedPeers : peers.slice(0, 2);

  const candidates: ChartEventMarker[] = [];

  for (const peer of peersToScan) {
    const peerIndex = peers.findIndex((p) => p.ticker === peer.ticker);
    const rawGuidance = guidanceByTicker[peer.ticker];
    if (!rawGuidance) continue;
    const guidance = normalizeManagementGuidance(rawGuidance);

    for (const entry of guidance.entries) {
      if (!entry.revisions || entry.revisions.length < 2) continue;
      for (let i = 1; i < entry.revisions.length; i++) {
        const prev = entry.revisions[i - 1];
        const curr = entry.revisions[i];
        const revDateStr = curr.reportedDate;
        if (!revDateStr) continue;
        const revMs = Date.parse(revDateStr.includes('T') ? revDateStr : `${revDateStr}T00:00:00Z`);
        if (!Number.isFinite(revMs) || revMs < minTs || revMs > maxTs) continue;

        const slot = findNearestSlot(revMs);
        const arrow = directionArrow(curr.direction);
        const metricShort = getGuidanceMetricShortLabel(entry.metric as GuidanceMetric);
        const prevMid = prev.mid;
        const currMid = curr.mid;

        candidates.push({
          id: `rev-${peer.ticker}-${entry.id}-${curr.id}`,
          date: slot.date,
          timestamp: slot.timestamp,
          kind: 'guidance_revision',
          ticker: peer.ticker,
          peerIndex: Math.max(0, peerIndex),
          label: `${arrow} ${peer.ticker}`,
          title: `${peer.ticker} · ${entry.periodLabel} ${metricShort} ${curr.direction ?? 'updated'}`,
          detail: `${prevMid} → ${currMid}${curr.quote ? ` · "${curr.quote.slice(0, 75)}"` : ''}`,
          direction: curr.direction,
          entryId: entry.id,
        });
      }
    }
  }

  const earningsPeer =
    (focalTicker ? peers.find((p) => p.ticker === focalTicker) : null) ?? peers[0];
  if (earningsPeer) {
    const peerIndex = Math.max(0, peers.findIndex((p) => p.ticker === earningsPeer.ticker));
    const qCols = earningsPeer.screener.quarters.columns.slice(-8);
    for (const col of qCols) {
      const endMs = parsePeriodEndMs(col);
      if (endMs === null) continue;
      const reportedMs = endMs + Math.max(0, reportingLagDays) * 86_400_000;
      if (reportedMs < minTs || reportedMs > maxTs) continue;
      const slot = findNearestSlot(reportedMs);
      candidates.push({
        id: `earn-${earningsPeer.ticker}-${col}`,
        date: slot.date,
        timestamp: slot.timestamp,
        kind: 'earnings',
        ticker: earningsPeer.ticker,
        peerIndex,
        label: shortQuarterCode(col),
        title: `${earningsPeer.ticker} · ${col} Results Reported`,
        detail: `Quarterly filing date proxy (+${reportingLagDays}d lag from ${col} end)`,
      });
    }
  }

  const byDate = new Map<string, ChartEventMarker>();
  for (const m of candidates) {
    const existing = byDate.get(m.date);
    if (!existing) {
      byDate.set(m.date, m);
    } else if (existing.kind === 'earnings' && m.kind === 'guidance_revision') {
      byDate.set(m.date, m);
    }
  }

  const deduped = Array.from(byDate.values()).sort((a, b) => a.timestamp - b.timestamp);
  if (deduped.length <= maxMarkers) return deduped;

  const revisions = deduped.filter((m) => m.kind === 'guidance_revision').slice(-maxMarkers);
  const remaining = maxMarkers - revisions.length;
  const earnings =
    remaining > 0 ? deduped.filter((m) => m.kind === 'earnings').slice(-remaining) : [];
  return [...revisions, ...earnings].sort((a, b) => a.timestamp - b.timestamp);
}
