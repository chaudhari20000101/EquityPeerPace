import type { CompanyPeerData, ManagementGuidance, MetricKey } from '../../types/financial.ts';
import type { AlignedChartRow } from '../valuation.ts';
import { ROUND2 } from './guidanceMeta.ts';
import {
  buildSnappedGuidanceAnchorsForPeer,
  getGuidanceMappingForChartMetric,
  getMaxForwardGuidanceDateMs,
  getMaxForwardGuidanceDateMsForPeers,
  getPeerGuidanceDataKeys,
  isGuidanceDataKey,
  isGuidanceOverlaySupportedMetric,
  type SnappedGuidanceAnchor,
} from './guidanceOverlayAnchors.ts';

export {
  isGuidanceOverlaySupportedMetric,
  getGuidanceMappingForChartMetric,
  getMaxForwardGuidanceDateMs,
  getMaxForwardGuidanceDateMsForPeers,
  getPeerGuidanceDataKeys,
  isGuidanceDataKey,
};

function makeFairIndexer(
  rows: AlignedChartRow[],
  ticker: string,
  fairComparison: boolean,
): (val: number) => number {
  let baseForIndexing: number | null = null;
  if (fairComparison) {
    for (const row of rows) {
      const raw = row.rawValues?.[ticker];
      if (typeof raw === 'number' && Number.isFinite(raw) && raw !== 0) {
        baseForIndexing = raw;
        break;
      }
    }
  }
  return (val: number): number => {
    if (fairComparison && baseForIndexing !== null && baseForIndexing !== 0) {
      return ROUND2(((val - baseForIndexing) / Math.abs(baseForIndexing)) * 100);
    }
    return ROUND2(val);
  };
}

function connectFromLastActualPoint(params: {
  rows: AlignedChartRow[];
  anchors: SnappedGuidanceAnchor[];
  anchorsByRow: Map<number, SnappedGuidanceAnchor>;
  ticker: string;
  fairComparison: boolean;
  toChartVal: (val: number) => number;
  lowKey: string;
  midKey: string;
  highKey: string;
}): void {
  const { rows, anchors, anchorsByRow, ticker, fairComparison, toChartVal, lowKey, midKey, highKey } =
    params;
  const firstForwardAnchor = anchors.find((a) => !a.marker.isHistorical);
  if (!firstForwardAnchor) return;

  let lastActualIdx = -1;
  let lastActualRaw: number | null = null;
  for (let i = firstForwardAnchor.rowIndex - 1; i >= 0; i--) {
    const raw = fairComparison
      ? rows[i].rawValues?.[ticker]
      : (rows[i][ticker] as number | null | undefined);
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      lastActualIdx = i;
      lastActualRaw = raw;
      break;
    }
  }
  if (lastActualIdx >= 0 && lastActualRaw !== null && !anchorsByRow.has(lastActualIdx)) {
    const chartOrigin = toChartVal(lastActualRaw);
    rows[lastActualIdx][lowKey] = chartOrigin;
    rows[lastActualIdx][midKey] = chartOrigin;
    rows[lastActualIdx][highKey] = chartOrigin;
  }
}

/**
 * Overlays historical (last 4 quarters) and forward (up to 3 years) Low / Mid / High guidance
 * lines and clickable period markers onto a fundamental chart pane's aligned rows for a single
 * focal or Solo stock. Never touches stock_price or non-guided metrics.
 */
export function applyGuidanceOverlayToPaneRows(params: {
  rows: AlignedChartRow[];
  peer: CompanyPeerData | null;
  guidance: ManagementGuidance | null;
  metric: MetricKey;
  fairComparison: boolean;
  reportingLagDays: number;
}): { rows: AlignedChartRow[]; hasGuidanceSeries: boolean } {
  const { rows, peer, guidance, metric, fairComparison, reportingLagDays } = params;
  if (!peer || !guidance || rows.length === 0 || !isGuidanceOverlaySupportedMetric(metric)) {
    return { rows, hasGuidanceSeries: false };
  }

  const { anchors, anchorsByRow } = buildSnappedGuidanceAnchorsForPeer({
    peer,
    guidance,
    metric,
    rows,
    reportingLagDays,
  });
  if (anchors.length === 0) {
    return { rows, hasGuidanceSeries: false };
  }

  const toChartVal = makeFairIndexer(rows, peer.ticker, fairComparison);
  const nextRows: AlignedChartRow[] = rows.map((row) => ({ ...row }));

  connectFromLastActualPoint({
    rows: nextRows,
    anchors,
    anchorsByRow,
    ticker: peer.ticker,
    fairComparison,
    toChartVal,
    lowKey: 'guidLow',
    midKey: 'guidMid',
    highKey: 'guidHigh',
  });

  for (const anchor of anchors) {
    const row = nextRows[anchor.rowIndex];
    row.guidLow = toChartVal(anchor.low);
    row.guidMid = toChartVal(anchor.mid);
    row.guidHigh = toChartVal(anchor.high);
    row.guidMarker = anchor.marker;
    if (fairComparison) {
      row.rawValues = {
        ...(row.rawValues ?? {}),
        guidLow: anchor.low,
        guidMid: anchor.mid,
        guidHigh: anchor.high,
      };
    }
  }

  return { rows: nextRows, hasGuidanceSeries: true };
}

/**
 * Overlays historical (last 4 quarters) and forward (up to 3 years) Low / Mid / High guidance
 * lines and clickable period markers for EVERY visible peer that has guidance on the given
 * fundamental chart pane. Never touches stock_price or non-guided metrics.
 */
export function applyMultiPeerGuidanceOverlayToPaneRows(params: {
  rows: AlignedChartRow[];
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  metric: MetricKey;
  fairComparison: boolean;
  reportingLagDays: number;
}): {
  rows: AlignedChartRow[];
  guidedTickers: string[];
  hasGuidanceSeries: boolean;
} {
  const { rows, peers, guidanceByTicker, metric, fairComparison, reportingLagDays } = params;
  if (peers.length === 0 || rows.length === 0 || !isGuidanceOverlaySupportedMetric(metric)) {
    return { rows, guidedTickers: [], hasGuidanceSeries: false };
  }

  const nextRows: AlignedChartRow[] = rows.map((row) => ({
    ...row,
    ...(row.rawValues ? { rawValues: { ...row.rawValues } } : {}),
    ...(row.guidMarkers ? { guidMarkers: { ...row.guidMarkers } } : {}),
  }));

  const guidedTickers: string[] = [];

  for (const peer of peers) {
    const guidance = guidanceByTicker[peer.ticker];
    if (!guidance || !Array.isArray(guidance.entries) || guidance.entries.length === 0) {
      continue;
    }

    const { anchors, anchorsByRow } = buildSnappedGuidanceAnchorsForPeer({
      peer,
      guidance,
      metric,
      rows: nextRows,
      reportingLagDays,
    });
    if (anchors.length === 0) continue;

    const toChartVal = makeFairIndexer(nextRows, peer.ticker, fairComparison);
    const { lowKey, midKey, highKey } = getPeerGuidanceDataKeys(peer.ticker);

    connectFromLastActualPoint({
      rows: nextRows,
      anchors,
      anchorsByRow,
      ticker: peer.ticker,
      fairComparison,
      toChartVal,
      lowKey,
      midKey,
      highKey,
    });

    for (const anchor of anchors) {
      const row = nextRows[anchor.rowIndex];
      row[lowKey] = toChartVal(anchor.low);
      row[midKey] = toChartVal(anchor.mid);
      row[highKey] = toChartVal(anchor.high);
      if (!row.guidMarkers) row.guidMarkers = {};
      row.guidMarkers[peer.ticker] = anchor.marker;
      if (fairComparison) {
        row.rawValues = {
          ...(row.rawValues ?? {}),
          [lowKey]: anchor.low,
          [midKey]: anchor.mid,
          [highKey]: anchor.high,
        };
      }
    }

    guidedTickers.push(peer.ticker);
  }

  return {
    rows: guidedTickers.length > 0 ? nextRows : rows,
    guidedTickers,
    hasGuidanceSeries: guidedTickers.length > 0,
  };
}
