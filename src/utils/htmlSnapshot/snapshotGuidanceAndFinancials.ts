import type {
  CompanyPeerData,
  GuidanceDriverReference,
  ManagementGuidance,
} from '../../types/financial.ts';
import {
  computeGuidanceCredibility,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
  computeProjectedColumnsFromGuidance,
  evaluateEntryPromiseVsDelivery,
  recomputeRevisionDirections,
} from '../guidance.ts';
import {
  sanitizeHttpUrl,
  type SnapshotEvaluatedGuidanceEntry,
  type SnapshotPeerFinancialsPayload,
  type SnapshotPeerGuidancePayload,
} from './snapshotTypes.ts';

export function buildSnapshotGuidanceAndFinancials(
  peers: CompanyPeerData[],
  guidanceByTicker: Record<string, ManagementGuidance>,
): {
  snapshotGuidanceByTicker: Record<string, SnapshotPeerGuidancePayload>;
  snapshotFinancialsByTicker: Record<string, SnapshotPeerFinancialsPayload>;
} {
  const snapshotGuidanceByTicker: Record<string, SnapshotPeerGuidancePayload> = {};
  const snapshotFinancialsByTicker: Record<string, SnapshotPeerFinancialsPayload> = {};

  for (const peer of peers) {
    const rawGuidance = guidanceByTicker[peer.ticker] ?? null;
    const credibility = rawGuidance ? computeGuidanceCredibility(peer, rawGuidance) : null;
    const heatmap = computeGuidanceReliabilityHeatmap(peer, rawGuidance);
    const drift = computeGuidanceDriftSeries(peer, rawGuidance);

    const sortedEntries = [...(rawGuidance?.entries ?? [])].sort((a, b) =>
      a.periodEndDate.localeCompare(b.periodEndDate),
    );

    const colOrder = new Map<string, string>();
    const evaluatedEntries: SnapshotEvaluatedGuidanceEntry[] = sortedEntries.map((entry) => {
      const orderedRevs = recomputeRevisionDirections(entry.revisions ?? []).map((rev) => {
        const cleanUrl = sanitizeHttpUrl(rev.sourceUrl);
        return {
          ...rev,
          ...(cleanUrl ? { sourceUrl: cleanUrl } : { sourceUrl: undefined }),
        };
      });
      for (const rev of orderedRevs) {
        const prevDate = colOrder.get(rev.asOfQuarter);
        if (!prevDate || rev.reportedDate < prevDate) {
          colOrder.set(rev.asOfQuarter, rev.reportedDate);
        }
      }
      const ev = evaluateEntryPromiseVsDelivery(peer, entry, sortedEntries);
      return {
        ...entry,
        revisions: orderedRevs,
        evaluatedActual: ev.actual,
        evaluatedRange: ev.resolvedRange,
        evaluatedVerdict: ev.verdict,
        evaluatedVariancePct: ev.variancePct,
      };
    });

    const sanitizedDrivers: GuidanceDriverReference[] = (rawGuidance?.drivers ?? []).map((drv) => {
      const cleanUrl = sanitizeHttpUrl(drv.sourceUrl);
      return {
        ...drv,
        ...(cleanUrl ? { sourceUrl: cleanUrl } : { sourceUrl: undefined }),
      };
    });

    const revisionMatrixColumns = Array.from(colOrder.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([quarter]) => quarter);

    snapshotGuidanceByTicker[peer.ticker] = {
      ticker: peer.ticker,
      companyName: peer.companyName,
      horizonLabel: rawGuidance?.horizonLabel ?? null,
      credibility,
      heatmap,
      drift,
      entries: evaluatedEntries,
      drivers: sanitizedDrivers,
      revisionMatrixColumns,
    };

    const projectedColumns = computeProjectedColumnsFromGuidance(peer, rawGuidance);
    snapshotFinancialsByTicker[peer.ticker] = {
      ticker: peer.ticker,
      companyName: peer.companyName,
      sourceType: peer.screener.sourceType,
      screenerUrl: sanitizeHttpUrl(peer.screener.screenerUrl),
      topRatios: peer.screener.topRatios,
      quarters: peer.screener.quarters,
      profitLoss: peer.screener.profitLoss,
      balanceSheet: peer.screener.balanceSheet,
      cashFlow: peer.screener.cashFlow,
      ratios: peer.screener.ratios,
      shareholdingQuarterly: peer.screener.shareholdingQuarterly,
      projectedColumns,
    };
  }

  return { snapshotGuidanceByTicker, snapshotFinancialsByTicker };
}
