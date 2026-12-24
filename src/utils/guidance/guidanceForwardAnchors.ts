import type {
  ChartGuidanceMarkerMeta,
  CompanyPeerData,
  GuidanceMetric,
  GuidancePeriodEntry,
  ManagementGuidance,
} from '../../types/financial.ts';
import { applyReportingLag, type AlignedChartRow } from '../valuation.ts';
import { formatSpeakerAttribution, recomputeRevisionDirections } from './guidanceMeta.ts';
import { computePeerForwardValuation } from './guidanceProjection.ts';
import { getLatestHistoricalPriceDateMs } from './guidanceScoring.ts';
import type { SnappedGuidanceAnchor } from './guidanceOverlayAnchors.ts';

export function findNearestRowIndex(rows: AlignedChartRow[], effectiveMs: number): number {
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

export function buildForwardValuationAnchorsForPeer(params: {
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
