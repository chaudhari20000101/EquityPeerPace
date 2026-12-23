import type {
  ChartGuidanceMarkerMeta,
  CompanyPeerData,
  GuidanceFrequency,
  GuidanceMetric,
  GuidancePeriodEntry,
  ManagementGuidance,
  MetricKey,
  MetricUnit,
} from '../../types/financial.ts';
import { applyReportingLag, type AlignedChartRow } from '../valuation.ts';
import { formatSpeakerAttribution, recomputeRevisionDirections } from './guidanceMeta.ts';
import { computePeerForwardValuation } from './guidanceProjection.ts';
import {
  evaluateEntryPromiseVsDelivery,
  getLatestHistoricalPriceDateMs,
} from './guidanceScoring.ts';

export interface SnappedGuidanceAnchor {
  rowIndex: number;
  low: number;
  mid: number;
  high: number;
  marker: ChartGuidanceMarkerMeta;
}

/**
 * Returns true if the given chart MetricKey supports plotting management guidance overlays
 * (either direct fundamental guidance or Forward P/E / Forward EV/EBITDA valuation curves).
 */
export function isGuidanceOverlaySupportedMetric(metric: MetricKey): boolean {
  return (
    getGuidanceMappingForChartMetric(metric) !== null ||
    metric === 'val_fwd_pe' ||
    metric === 'val_fwd_ev_ebitda'
  );
}

/**
 * Maps a chart pane MetricKey strictly to its supported fundamental GuidanceMetric + frequency.
 * Explicitly returns null for stock_price, valuation multiples, cash flow, and shareholding.
 */
export function getGuidanceMappingForChartMetric(
  metric: MetricKey,
): { guidanceMetric: GuidanceMetric; frequency: GuidanceFrequency; unit: MetricUnit } | null {
  switch (metric) {
    case 'q_sales':
      return { guidanceMetric: 'sales', frequency: 'quarterly', unit: 'Cr' };
    case 'y_sales':
    case 'ttm_sales':
      return { guidanceMetric: 'sales', frequency: 'yearly', unit: 'Cr' };
    case 'q_opm':
      return { guidanceMetric: 'opm', frequency: 'quarterly', unit: '%' };
    case 'y_opm':
      return { guidanceMetric: 'opm', frequency: 'yearly', unit: '%' };
    case 'q_op':
      return { guidanceMetric: 'ebitda', frequency: 'quarterly', unit: 'Cr' };
    case 'y_op':
    case 'ttm_op':
      return { guidanceMetric: 'ebitda', frequency: 'yearly', unit: 'Cr' };
    case 'q_net_profit':
      return { guidanceMetric: 'net_profit', frequency: 'quarterly', unit: 'Cr' };
    case 'y_net_profit':
    case 'ttm_net_profit':
      return { guidanceMetric: 'net_profit', frequency: 'yearly', unit: 'Cr' };
    case 'q_eps':
      return { guidanceMetric: 'eps', frequency: 'quarterly', unit: 'INR' };
    case 'y_eps':
    case 'ttm_eps':
      return { guidanceMetric: 'eps', frequency: 'yearly', unit: 'INR' };
    case 'bs_cwip':
      return { guidanceMetric: 'capex', frequency: 'yearly', unit: 'Cr' };
    case 'q_gross_npa':
      return { guidanceMetric: 'gross_npa', frequency: 'quarterly', unit: '%' };
    case 'q_net_npa':
      return { guidanceMetric: 'net_npa', frequency: 'quarterly', unit: '%' };
    case 'ratio_inventory_days':
      return { guidanceMetric: 'inventory_days', frequency: 'yearly', unit: 'days' };
    case 'bs_borrowings':
      return { guidanceMetric: 'borrowings', frequency: 'yearly', unit: 'Cr' };
    default:
      return null;
  }
}

/**
 * Computes the furthest forward date (capped at +3 years from latest historical date) required
 * to plot real or custom forward guidance entries for the active focal/Solo stock.
 * Returns null if no forward guidance entries exist.
 */
export function getMaxForwardGuidanceDateMs(
  peer: CompanyPeerData | null,
  guidance: ManagementGuidance | null,
  reportingLagDays: number,
): number | null {
  if (!peer || !guidance || !Array.isArray(guidance.entries) || guidance.entries.length === 0) {
    return null;
  }
  const latestHistMs = getLatestHistoricalPriceDateMs(peer);
  const maxAllowedMs = latestHistMs + 3.15 * 365.25 * 24 * 60 * 60 * 1000;

  let maxTargetMs: number | null = null;
  for (const entry of guidance.entries) {
    if (entry.isHistorical) continue;
    const rawMs = Date.parse(`${entry.periodEndDate}T00:00:00Z`);
    if (!Number.isFinite(rawMs)) continue;
    const effectiveMs = applyReportingLag(rawMs, reportingLagDays);
    if (effectiveMs > latestHistMs) {
      const clamped = Math.min(effectiveMs, maxAllowedMs);
      if (maxTargetMs === null || clamped > maxTargetMs) {
        maxTargetMs = clamped;
      }
    }
  }

  return maxTargetMs;
}

/**
 * Returns deterministic per-peer Recharts dataKeys for Low / Mid / High guidance lines.
 */
export function getPeerGuidanceDataKeys(ticker: string): {
  lowKey: string;
  midKey: string;
  highKey: string;
} {
  return {
    lowKey: `guidLow__${ticker}`,
    midKey: `guidMid__${ticker}`,
    highKey: `guidHigh__${ticker}`,
  };
}

/**
 * Identifies whether a Recharts Line dataKey belongs to a guidance range series.
 */
export function isGuidanceDataKey(key: string): boolean {
  return (
    key === 'guidLow' ||
    key === 'guidMid' ||
    key === 'guidHigh' ||
    key.startsWith('guidLow__') ||
    key.startsWith('guidMid__') ||
    key.startsWith('guidHigh__')
  );
}

/**
 * Computes the furthest forward guidance date (capped at +3 years) across ALL visible peers
 * that have real or custom forward guidance entries.
 */
export function getMaxForwardGuidanceDateMsForPeers(
  peers: CompanyPeerData[],
  guidanceByTicker: Record<string, ManagementGuidance>,
  reportingLagDays: number,
): number | null {
  let furthest: number | null = null;
  for (const peer of peers) {
    const guidance = guidanceByTicker[peer.ticker] ?? null;
    const candidate = getMaxForwardGuidanceDateMs(peer, guidance, reportingLagDays);
    if (candidate !== null && (furthest === null || candidate > furthest)) {
      furthest = candidate;
    }
  }
  return furthest;
}

function findNearestRowIndex(rows: AlignedChartRow[], effectiveMs: number): number {
  let nearestIdx = -1;
  let nearestDiff = Infinity;
  for (let i = 0; i < rows.length; i++) {
    const diff = Math.abs(rows[i].timestamp - effectiveMs);
    if (diff < nearestDiff) {
      nearestDiff = diff;
      nearestIdx = i;
    }
  }
  return nearestIdx >= 0 && nearestDiff <= 16 * 24 * 60 * 60 * 1000 ? nearestIdx : -1;
}

function buildForwardValuationAnchorsForPeer(params: {
  peer: CompanyPeerData;
  guidance: ManagementGuidance;
  metric: 'val_fwd_pe' | 'val_fwd_ev_ebitda';
  rows: AlignedChartRow[];
  reportingLagDays: number;
}): { anchors: SnappedGuidanceAnchor[]; anchorsByRow: Map<number, SnappedGuidanceAnchor> } {
  const { peer, guidance, metric, rows, reportingLagDays } = params;
  const summary = computePeerForwardValuation(peer, guidance);
  const anchorsByRow = new Map<number, SnappedGuidanceAnchor>();
  if (summary.horizons.length === 0) return { anchors: [], anchorsByRow };

  const latestHistMs = getLatestHistoricalPriceDateMs(peer);
  const future3YCutoffMs = latestHistMs + 3.15 * 365.25 * 24 * 60 * 60 * 1000;
  const allEntries = guidance.entries ?? [];

  for (const h of summary.horizons) {
    const range = metric === 'val_fwd_pe' ? h.forwardPe : h.forwardEvEbitda;
    if (!range) continue;

    const rawMs = Date.parse(`${h.periodEndDate}T00:00:00Z`);
    if (!Number.isFinite(rawMs) || rawMs > future3YCutoffMs) continue;

    const effectiveMs = applyReportingLag(rawMs, reportingLagDays);
    const nearestIdx = findNearestRowIndex(rows, effectiveMs);
    if (nearestIdx < 0) continue;

    const preferredMetrics: GuidanceMetric[] =
      metric === 'val_fwd_pe'
        ? ['eps', 'net_profit', 'ebitda', 'opm', 'sales']
        : ['ebitda', 'opm', 'sales', 'borrowings'];

    const linkedEntry =
      preferredMetrics
        .map((m) =>
          allEntries.find(
            (e) =>
              !e.isHistorical &&
              e.metric === m &&
              e.periodLabel.toLowerCase() === h.horizonLabel.toLowerCase(),
          ),
        )
        .find((e): e is GuidancePeriodEntry => Boolean(e)) ??
      allEntries.find((e) => !e.isHistorical && e.periodLabel.toLowerCase() === h.horizonLabel.toLowerCase()) ??
      allEntries.find((e) => !e.isHistorical) ??
      allEntries[0];

    const orderedRevs = linkedEntry ? recomputeRevisionDirections(linkedEntry.revisions) : [];
    const latestRev = orderedRevs[orderedRevs.length - 1] ?? null;

    const marker: ChartGuidanceMarkerMeta = {
      entryId: linkedEntry?.id ?? `fwd-val-${peer.ticker}-${h.horizonLabel}`,
      ticker: peer.ticker,
      metric: linkedEntry?.metric ?? (metric === 'val_fwd_pe' ? 'eps' : 'ebitda'),
      periodLabel: h.horizonLabel,
      isHistorical: false,
      guidanceBasis: 'estimated',
      derivationBasis: h.basisNote,
      valueType: 'margin_pct',
      originalLow: range.low,
      originalMid: range.mid,
      originalHigh: range.high,
      low: range.low,
      mid: range.mid,
      high: range.high,
      actual: null,
      verdict: 'pending',
      variancePct: null,
      revisionCount: orderedRevs.length,
      latestDirection: latestRev?.direction ?? 'initial',
      latestAsOfQuarter: latestRev?.asOfQuarter ?? h.horizonLabel,
      latestQuote: latestRev?.quote,
      latestSpeaker: latestRev
        ? formatSpeakerAttribution(
            latestRev.speaker,
            latestRev.speakerName,
            latestRev.speakerDesignation,
          )
        : undefined,
      latestSourceType: latestRev?.sourceType,
      unit: 'x',
    };

    anchorsByRow.set(nearestIdx, {
      rowIndex: nearestIdx,
      low: range.low,
      mid: range.mid,
      high: range.high,
      marker,
    });
  }

  return {
    anchors: Array.from(anchorsByRow.values()).sort((a, b) => a.rowIndex - b.rowIndex),
    anchorsByRow,
  };
}

export function buildSnappedGuidanceAnchorsForPeer(params: {
  peer: CompanyPeerData;
  guidance: ManagementGuidance;
  metric: MetricKey;
  rows: AlignedChartRow[];
  reportingLagDays: number;
}): { anchors: SnappedGuidanceAnchor[]; anchorsByRow: Map<number, SnappedGuidanceAnchor> } {
  const { peer, guidance, metric, rows, reportingLagDays } = params;
  const isFwdValuation = metric === 'val_fwd_pe' || metric === 'val_fwd_ev_ebitda';
  if (isFwdValuation) {
    return buildForwardValuationAnchorsForPeer({
      peer,
      guidance,
      metric,
      rows,
      reportingLagDays,
    });
  }

  const anchorsByRow = new Map<number, SnappedGuidanceAnchor>();
  const mapping = getGuidanceMappingForChartMetric(metric);
  if (!mapping) return { anchors: [], anchorsByRow };

  const matchingEntries = (guidance.entries ?? []).filter((e) => {
    if (e.metric !== mapping.guidanceMetric) return false;
    if (e.frequency === mapping.frequency) return true;
    if (
      (mapping.guidanceMetric === 'opm' ||
        mapping.guidanceMetric === 'gross_npa' ||
        mapping.guidanceMetric === 'net_npa') &&
      e.frequency === 'yearly'
    ) {
      return true;
    }
    return false;
  });

  if (matchingEntries.length === 0) return { anchors: [], anchorsByRow };

  const latestHistMs = getLatestHistoricalPriceDateMs(peer);
  const past4QCutoffMs = latestHistMs - 400 * 24 * 60 * 60 * 1000;
  const future3YCutoffMs = latestHistMs + 3.15 * 365.25 * 24 * 60 * 60 * 1000;

  const orderedEntries = [...matchingEntries].sort((a, b) =>
    a.periodEndDate.localeCompare(b.periodEndDate),
  );

  for (const entry of orderedEntries) {
    const rawMs = Date.parse(`${entry.periodEndDate}T00:00:00Z`);
    if (!Number.isFinite(rawMs)) continue;

    if (entry.isHistorical && rawMs < past4QCutoffMs) continue;
    if (!entry.isHistorical && rawMs > future3YCutoffMs) continue;

    const evalResult = evaluateEntryPromiseVsDelivery(peer, entry, guidance.entries);
    if (!evalResult.resolvedRange) continue;

    const effectiveMs = applyReportingLag(rawMs, reportingLagDays);
    const nearestIdx = findNearestRowIndex(rows, effectiveMs);
    if (nearestIdx < 0) continue;

    const orderedRevs = recomputeRevisionDirections(entry.revisions);
    const latestRev = orderedRevs[orderedRevs.length - 1] ?? null;

    const marker: ChartGuidanceMarkerMeta = {
      entryId: entry.id,
      ticker: peer.ticker,
      metric: entry.metric,
      periodLabel: entry.periodLabel,
      isHistorical: entry.isHistorical,
      guidanceBasis: entry.guidanceBasis ?? 'direct',
      ...(entry.derivationBasis ? { derivationBasis: entry.derivationBasis } : {}),
      rawPhrase: entry.currentRange.rawPhrase,
      valueType: entry.valueType,
      originalLow: entry.currentRange.low,
      originalMid: entry.currentRange.mid,
      originalHigh: entry.currentRange.high,
      low: evalResult.resolvedRange.low,
      mid: evalResult.resolvedRange.mid,
      high: evalResult.resolvedRange.high,
      actual: evalResult.actual,
      verdict: evalResult.verdict,
      variancePct: evalResult.variancePct,
      revisionCount: orderedRevs.length,
      latestDirection: latestRev?.direction ?? 'initial',
      latestAsOfQuarter: latestRev?.asOfQuarter ?? entry.periodLabel,
      latestQuote: latestRev?.quote,
      latestSpeaker: latestRev
        ? formatSpeakerAttribution(
            latestRev.speaker,
            latestRev.speakerName,
            latestRev.speakerDesignation,
          )
        : undefined,
      latestSourceType: latestRev?.sourceType,
      unit: mapping.unit,
    };

    anchorsByRow.set(nearestIdx, {
      rowIndex: nearestIdx,
      low: evalResult.resolvedRange.low,
      mid: evalResult.resolvedRange.mid,
      high: evalResult.resolvedRange.high,
      marker,
    });
  }

  return {
    anchors: Array.from(anchorsByRow.values()).sort((a, b) => a.rowIndex - b.rowIndex),
    anchorsByRow,
  };
}
