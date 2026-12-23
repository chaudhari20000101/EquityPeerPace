import type {
  ChartGuidanceMarkerMeta,
  GuidanceDriverReference,
} from '../../types/financial.ts';
import {
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  computePeerRadarMetrics,
  getLatestTtmBaseline,
  getMetricDefinition,
  getMetricDerivationNote,
} from '../valuation.ts';
import {
  applyMultiPeerGuidanceOverlayToPaneRows,
  computeGuidanceCredibility,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
  computeProjectedColumnsFromGuidance,
  evaluateEntryPromiseVsDelivery,
  getMaxForwardGuidanceDateMsForPeers,
  getPeerGuidanceDataKeys,
  recomputeRevisionDirections,
} from '../guidance.ts';
import { getPeerColor } from '../formatters.ts';
import {
  sanitizeHttpUrl,
  type ReadOnlySnapshotInput,
  type ReadOnlySnapshotPayload,
  type SnapshotEvaluatedGuidanceEntry,
  type SnapshotPaneGuidanceSeries,
  type SnapshotPanePayload,
  type SnapshotPeerFinancialsPayload,
  type SnapshotPeerGuidancePayload,
  type SnapshotPeerSummary,
} from './snapshotTypes.ts';

/**
 * Compiles the complete, pre-aligned read-only snapshot payload from current EquityPeerPace state.
 */
export function buildReadOnlySnapshotPayload(
  input: ReadOnlySnapshotInput,
): ReadOnlySnapshotPayload {
  const {
    peers,
    panes,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagDays,
    focalTicker,
    soloTicker,
    hiddenTickers,
    showGuidanceOverlay,
    guidanceByTicker,
    customMetrics = [],
  } = input;

  const exportedAt = input.exportedAt ?? new Date().toISOString();
  const tickers = peers.map((p) => p.ticker);

  const hasAnyGuidance = peers.some(
    (p) => (guidanceByTicker[p.ticker]?.entries?.length ?? 0) > 0,
  );

  // Build full master weekly timeline across all peers (including forward guidance horizon up to 3Y)
  const forwardEndMs = hasAnyGuidance
    ? getMaxForwardGuidanceDateMsForPeers(peers, guidanceByTicker, reportingLagDays)
    : null;

  const masterTimeline = buildMasterWeeklyTimeline(peers, '5y', forwardEndMs);
  const dates = masterTimeline.map((pt) => pt.date);
  const timestamps = masterTimeline.map((pt) => pt.timestamp);

  let latestHistoricalIndex = Math.max(0, dates.length - 1);
  for (let i = masterTimeline.length - 1; i >= 0; i--) {
    if (!masterTimeline[i].isFuture) {
      latestHistoricalIndex = i;
      break;
    }
  }

  const fullWindow = {
    start: 0,
    end: Math.max(0, masterTimeline.length - 1),
  };

  // Pre-align every active chart pane on raw values so the offline HTML viewer can dynamically
  // slice any zoom window, rebase Fair Comparison to 0%, and rescale Multi Y-Axis identically.
  const snapshotPanes: SnapshotPanePayload[] = panes.map((pane) => {
    const def = getMetricDefinition(pane.metric, customMetrics);
    const baseRows = buildAlignedPaneData({
      peers,
      timeline: masterTimeline,
      zoomWindow: fullWindow,
      metric: pane.metric,
      fairComparison: false, // raw values
      reportingLagDays,
      customMetrics,
    });

    const overlaid = hasAnyGuidance
      ? applyMultiPeerGuidanceOverlayToPaneRows({
          rows: baseRows,
          peers,
          guidanceByTicker,
          metric: pane.metric,
          fairComparison: false,
          reportingLagDays,
        })
      : { rows: baseRows, guidedTickers: [] as string[], hasGuidanceSeries: false };

    const rawSeriesByTicker: Record<string, (number | null)[]> = {};
    const actualDotsByTicker: Record<string, Record<number, string>> = {};

    for (const peer of peers) {
      const series: (number | null)[] = new Array(overlaid.rows.length).fill(null);
      const dots: Record<number, string> = {};
      for (let i = 0; i < overlaid.rows.length; i++) {
        const row = overlaid.rows[i];
        const v = row[peer.ticker];
        if (typeof v === 'number' && Number.isFinite(v)) {
          series[i] = Math.round(v * 1000) / 1000;
        }
        const dotPeriod = row.actualDots?.[peer.ticker];
        if (dotPeriod) {
          dots[i] = dotPeriod;
        }
      }
      rawSeriesByTicker[peer.ticker] = series;
      actualDotsByTicker[peer.ticker] = dots;
    }

    const paneGuidanceByTicker: Record<string, SnapshotPaneGuidanceSeries> = {};
    if (overlaid.hasGuidanceSeries) {
      for (const ticker of overlaid.guidedTickers) {
        const { lowKey, midKey, highKey } = getPeerGuidanceDataKeys(ticker);
        const low: (number | null)[] = new Array(overlaid.rows.length).fill(null);
        const mid: (number | null)[] = new Array(overlaid.rows.length).fill(null);
        const high: (number | null)[] = new Array(overlaid.rows.length).fill(null);
        const markers: Record<number, ChartGuidanceMarkerMeta> = {};

        for (let i = 0; i < overlaid.rows.length; i++) {
          const row = overlaid.rows[i];
          const lv = row[lowKey];
          const mv = row[midKey];
          const hv = row[highKey];
          if (typeof lv === 'number' && Number.isFinite(lv)) low[i] = Math.round(lv * 1000) / 1000;
          if (typeof mv === 'number' && Number.isFinite(mv)) mid[i] = Math.round(mv * 1000) / 1000;
          if (typeof hv === 'number' && Number.isFinite(hv)) high[i] = Math.round(hv * 1000) / 1000;
          const marker = row.guidMarkers?.[ticker];
          if (marker) {
            markers[i] = { ...marker };
          }
        }

        paneGuidanceByTicker[ticker] = { low, mid, high, markers };
      }
    }

    return {
      id: pane.id,
      metric: pane.metric,
      label: def.label,
      shortLabel: def.shortLabel,
      unit: def.unit,
      category: def.category,
      isStepSeries: def.isStepSeries,
      derivationNote: getMetricDerivationNote(pane.metric, reportingLagDays, customMetrics),
      showPriceSource:
        pane.metric === 'stock_price' ||
        pane.metric === 'hist_pe' ||
        pane.metric.startsWith('val_'),
      rawSeriesByTicker,
      actualDotsByTicker,
      guidanceByTicker: paneGuidanceByTicker,
      hasGuidanceSeries: overlaid.hasGuidanceSeries,
    };
  });

  // Peer Matrix & Radar summaries
  const peerSummaries: SnapshotPeerSummary[] = peers.map((peer, idx) => {
    const ttm = getLatestTtmBaseline(peer);
    const g = guidanceByTicker[peer.ticker] ?? null;
    const credibility = g ? computeGuidanceCredibility(peer, g) : null;
    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      color: getPeerColor(idx),
      sourceType: peer.screener.sourceType,
      screenerUrl: sanitizeHttpUrl(peer.screener.screenerUrl),
      priceSource: peer.priceSource ?? null,
      marketCapCr: peer.screener.topRatios.marketCapCr,
      currentPrice: peer.latestPrice ?? peer.screener.topRatios.currentPrice,
      stockPE: peer.screener.topRatios.stockPE,
      ttmSales: ttm.sales,
      ttmOpm: ttm.opmPct,
      ttmPat: ttm.netProfit,
      rocePct: peer.screener.topRatios.rocePct,
      roePct: peer.screener.topRatios.roePct,
      topRatios: peer.screener.topRatios,
      credibility,
    };
  });

  const radar = computePeerRadarMetrics(peers);

  // Per-peer Guidance & Financial Statement payloads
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

  return {
    schemaVersion: 1,
    appName: 'EquityPeerPace',
    mode: 'read-only-snapshot',
    exportedAt,
    meta: {
      tickers,
      initialTimeframe: timeframe,
      initialFairComparison: fairComparison,
      initialMultiYAxis: multiYAxis,
      reportingLagDays,
      initialFocalTicker:
        focalTicker && tickers.includes(focalTicker) ? focalTicker : tickers[0] ?? null,
      initialSoloTicker:
        soloTicker && tickers.length > 1 && tickers.includes(soloTicker) ? soloTicker : null,
      initialHiddenTickers: hiddenTickers.filter((t) => tickers.includes(t)),
      initialShowGuidanceOverlay: showGuidanceOverlay,
      hasAnyGuidance,
    },
    timeline: {
      dates,
      timestamps,
      latestHistoricalIndex,
    },
    panes: snapshotPanes,
    peers: peerSummaries,
    radar,
    guidanceByTicker: snapshotGuidanceByTicker,
    financialsByTicker: snapshotFinancialsByTicker,
  };
}
