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
import {
  applyReportingLag,
  type AlignedChartRow,
} from '../valuation.ts';
import {
  ROUND2,
  formatSpeakerAttribution,
  recomputeRevisionDirections,
} from './guidanceMeta.ts';
import { computePeerForwardValuation } from './guidanceProjection.ts';
import {
  evaluateEntryPromiseVsDelivery,
  getLatestHistoricalPriceDateMs,
} from './guidanceScoring.ts';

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

interface SnappedGuidanceAnchor {
  rowIndex: number;
  low: number;
  mid: number;
  high: number;
  marker: ChartGuidanceMarkerMeta;
}

function buildForwardValuationAnchorsForPeer(params: {
  peer: CompanyPeerData;
  guidance: ManagementGuidance;
  metric: 'val_fwd_pe' | 'val_fwd_ev_ebitda';
  rows: AlignedChartRow[];
  reportingLagDays: number;
}): SnappedGuidanceAnchor[] {
  const { peer, guidance, metric, rows, reportingLagDays } = params;
  const summary = computePeerForwardValuation(peer, guidance);
  if (summary.horizons.length === 0) return [];

  const latestHistMs = getLatestHistoricalPriceDateMs(peer);
  const future3YCutoffMs = latestHistMs + 3.15 * 365.25 * 24 * 60 * 60 * 1000;
  const anchorsByRow = new Map<number, SnappedGuidanceAnchor>();
  const allEntries = guidance.entries ?? [];

  for (const h of summary.horizons) {
    const range = metric === 'val_fwd_pe' ? h.forwardPe : h.forwardEvEbitda;
    if (!range) continue;

    const rawMs = Date.parse(`${h.periodEndDate}T00:00:00Z`);
    if (!Number.isFinite(rawMs) || rawMs > future3YCutoffMs) continue;

    const effectiveMs = applyReportingLag(rawMs, reportingLagDays);

    let nearestIdx = -1;
    let nearestDiff = Infinity;
    for (let i = 0; i < rows.length; i++) {
      const diff = Math.abs(rows[i].timestamp - effectiveMs);
      if (diff < nearestDiff) {
        nearestDiff = diff;
        nearestIdx = i;
      }
    }
    if (nearestIdx < 0 || nearestDiff > 16 * 24 * 60 * 60 * 1000) continue;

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

  return Array.from(anchorsByRow.values()).sort((a, b) => a.rowIndex - b.rowIndex);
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
  if (!peer || !guidance || rows.length === 0) {
    return { rows, hasGuidanceSeries: false };
  }

  const isFwdValuation = metric === 'val_fwd_pe' || metric === 'val_fwd_ev_ebitda';
  const mapping = getGuidanceMappingForChartMetric(metric);
  if (!mapping && !isFwdValuation) {
    return { rows, hasGuidanceSeries: false };
  }

  let anchors: SnappedGuidanceAnchor[] = [];
  const anchorsByRow = new Map<number, SnappedGuidanceAnchor>();

  if (isFwdValuation) {
    anchors = buildForwardValuationAnchorsForPeer({
      peer,
      guidance,
      metric,
      rows,
      reportingLagDays,
    });
    for (const a of anchors) {
      anchorsByRow.set(a.rowIndex, a);
    }
  } else if (mapping) {
    const matchingEntries = (guidance.entries ?? []).filter((e) => {
      if (e.metric !== mapping.guidanceMetric) return false;
      // Match exact frequency, or allow yearly ratio/margin guidance (OPM, GNPA, NNPA) on quarterly panes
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

    if (matchingEntries.length === 0) {
      return { rows, hasGuidanceSeries: false };
    }

    const latestHistMs = getLatestHistoricalPriceDateMs(peer);
    const past4QCutoffMs = latestHistMs - 400 * 24 * 60 * 60 * 1000; // ~last 4 quarters
    const future3YCutoffMs = latestHistMs + 3.15 * 365.25 * 24 * 60 * 60 * 1000;

    // Sort entries chronologically so later entries win if two share the same week slot
    const orderedEntries = [...matchingEntries].sort((a, b) =>
      a.periodEndDate.localeCompare(b.periodEndDate),
    );

    for (const entry of orderedEntries) {
      const rawMs = Date.parse(`${entry.periodEndDate}T00:00:00Z`);
      if (!Number.isFinite(rawMs)) continue;

      // Keep chart complexity clean: past ~4 quarters + future up to 3 years
      if (entry.isHistorical && rawMs < past4QCutoffMs) continue;
      if (!entry.isHistorical && rawMs > future3YCutoffMs) continue;

      const evalResult = evaluateEntryPromiseVsDelivery(peer, entry, guidance.entries);
      if (!evalResult.resolvedRange) continue;

      const effectiveMs = applyReportingLag(rawMs, reportingLagDays);

      // Snap to nearest weekly row in the currently visible window
      let nearestIdx = -1;
      let nearestDiff = Infinity;
      for (let i = 0; i < rows.length; i++) {
        const diff = Math.abs(rows[i].timestamp - effectiveMs);
        if (diff < nearestDiff) {
          nearestDiff = diff;
          nearestIdx = i;
        }
      }

      // Only plot if within 16 days of a visible weekly slot
      if (nearestIdx < 0 || nearestDiff > 16 * 24 * 60 * 60 * 1000) continue;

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

    anchors = Array.from(anchorsByRow.values()).sort((a, b) => a.rowIndex - b.rowIndex);
  }

  if (anchors.length === 0) {
    return { rows, hasGuidanceSeries: false };
  }

  // If Fair Comparison Mode is active, index guidance lines to the focal peer's visible window base
  let baseForIndexing: number | null = null;
  if (fairComparison) {
    for (const row of rows) {
      const raw = row.rawValues?.[peer.ticker];
      if (typeof raw === 'number' && Number.isFinite(raw) && raw !== 0) {
        baseForIndexing = raw;
        break;
      }
    }
  }

  const toChartVal = (val: number): number => {
    if (fairComparison && baseForIndexing !== null && baseForIndexing !== 0) {
      return ROUND2(((val - baseForIndexing) / Math.abs(baseForIndexing)) * 100);
    }
    return ROUND2(val);
  };

  // Clone rows shallowly and attach anchor values + markers (Recharts connectNulls connects dashed lines cleanly)
  const nextRows: AlignedChartRow[] = rows.map((row) => ({ ...row }));

  // If there is at least one forward anchor and an actual historical point before it, connect smoothly
  const firstForwardAnchor = anchors.find((a) => !a.marker.isHistorical);
  if (firstForwardAnchor) {
    let lastActualIdx = -1;
    let lastActualRaw: number | null = null;
    for (let i = firstForwardAnchor.rowIndex - 1; i >= 0; i--) {
      const raw = fairComparison
        ? nextRows[i].rawValues?.[peer.ticker]
        : (nextRows[i][peer.ticker] as number | null | undefined);
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        lastActualIdx = i;
        lastActualRaw = raw;
        break;
      }
    }
    if (
      lastActualIdx >= 0 &&
      lastActualRaw !== null &&
      !anchorsByRow.has(lastActualIdx)
    ) {
      const chartOrigin = toChartVal(lastActualRaw);
      nextRows[lastActualIdx].guidLow = chartOrigin;
      nextRows[lastActualIdx].guidMid = chartOrigin;
      nextRows[lastActualIdx].guidHigh = chartOrigin;
    }
  }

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
  if (peers.length === 0 || rows.length === 0) {
    return { rows, guidedTickers: [], hasGuidanceSeries: false };
  }

  const isFwdValuation = metric === 'val_fwd_pe' || metric === 'val_fwd_ev_ebitda';
  const mapping = getGuidanceMappingForChartMetric(metric);
  if (!mapping && !isFwdValuation) {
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

    let anchors: SnappedGuidanceAnchor[] = [];
    const anchorsByRow = new Map<number, SnappedGuidanceAnchor>();

    if (isFwdValuation) {
      anchors = buildForwardValuationAnchorsForPeer({
        peer,
        guidance,
        metric,
        rows: nextRows,
        reportingLagDays,
      });
      for (const a of anchors) {
        anchorsByRow.set(a.rowIndex, a);
      }
    } else if (mapping) {
      const matchingEntries = guidance.entries.filter((e) => {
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

      if (matchingEntries.length === 0) continue;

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

        let nearestIdx = -1;
        let nearestDiff = Infinity;
        for (let i = 0; i < nextRows.length; i++) {
          const diff = Math.abs(nextRows[i].timestamp - effectiveMs);
          if (diff < nearestDiff) {
            nearestDiff = diff;
            nearestIdx = i;
          }
        }

        if (nearestIdx < 0 || nearestDiff > 16 * 24 * 60 * 60 * 1000) continue;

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

      anchors = Array.from(anchorsByRow.values()).sort((a, b) => a.rowIndex - b.rowIndex);
    }

    if (anchors.length === 0) continue;

    // Index this peer's guidance strictly against THIS peer's visible-window base in Fair Comparison Mode
    let baseForIndexing: number | null = null;
    if (fairComparison) {
      for (const row of nextRows) {
        const raw = row.rawValues?.[peer.ticker];
        if (typeof raw === 'number' && Number.isFinite(raw) && raw !== 0) {
          baseForIndexing = raw;
          break;
        }
      }
    }

    const toChartVal = (val: number): number => {
      if (fairComparison && baseForIndexing !== null && baseForIndexing !== 0) {
        return ROUND2(((val - baseForIndexing) / Math.abs(baseForIndexing)) * 100);
      }
      return ROUND2(val);
    };

    const { lowKey, midKey, highKey } = getPeerGuidanceDataKeys(peer.ticker);

    // Connect smoothly from this peer's own last actual point before its first forward anchor
    const firstForwardAnchor = anchors.find((a) => !a.marker.isHistorical);
    if (firstForwardAnchor) {
      let lastActualIdx = -1;
      let lastActualRaw: number | null = null;
      for (let i = firstForwardAnchor.rowIndex - 1; i >= 0; i--) {
        const raw = fairComparison
          ? nextRows[i].rawValues?.[peer.ticker]
          : (nextRows[i][peer.ticker] as number | null | undefined);
        if (typeof raw === 'number' && Number.isFinite(raw)) {
          lastActualIdx = i;
          lastActualRaw = raw;
          break;
        }
      }
      if (
        lastActualIdx >= 0 &&
        lastActualRaw !== null &&
        !anchorsByRow.has(lastActualIdx)
      ) {
        const chartOrigin = toChartVal(lastActualRaw);
        nextRows[lastActualIdx][lowKey] = chartOrigin;
        nextRows[lastActualIdx][midKey] = chartOrigin;
        nextRows[lastActualIdx][highKey] = chartOrigin;
      }
    }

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
