import type {
  ChartGuidanceMarkerMeta,
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  FinancialTable,
  GuidanceCredibilitySummary,
  GuidanceDriftSeriesData,
  GuidanceDriverReference,
  GuidancePeriodEntry,
  GuidanceRange,
  GuidanceReliabilityHeatmapData,
  GuidanceVerdict,
  ManagementGuidance,
  MetricKey,
  MetricUnit,
  PeerRadarChartData,
  ProjectedPeriodColumn,
  ScreenerTopRatios,
  TimeframeRange,
} from '../types/financial.ts';
import {
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  computePeerRadarMetrics,
  getLatestTtmBaseline,
  getMetricDefinition,
  getMetricDerivationNote,
} from './valuation.ts';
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
} from './guidance.ts';
import { getPeerColor } from './formatters.ts';

export interface ReadOnlySnapshotInput {
  peers: CompanyPeerData[];
  panes: ChartPaneConfig[];
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagDays: number;
  focalTicker: string | null;
  soloTicker: string | null;
  hiddenTickers: string[];
  showGuidanceOverlay: boolean;
  guidanceByTicker: Record<string, ManagementGuidance>;
  customMetrics?: CustomFormulaMetric[];
  exportedAt?: string;
}

export interface SnapshotPaneGuidanceSeries {
  low: (number | null)[];
  mid: (number | null)[];
  high: (number | null)[];
  markers: Record<number, ChartGuidanceMarkerMeta>;
}

export interface SnapshotPanePayload {
  id: string;
  metric: MetricKey;
  label: string;
  shortLabel: string;
  unit: MetricUnit;
  category: string;
  isStepSeries: boolean;
  derivationNote: string | null;
  showPriceSource: boolean;
  rawSeriesByTicker: Record<string, (number | null)[]>;
  actualDotsByTicker: Record<string, Record<number, string>>;
  guidanceByTicker: Record<string, SnapshotPaneGuidanceSeries>;
  hasGuidanceSeries: boolean;
}

export interface SnapshotPeerSummary {
  ticker: string;
  companyName: string;
  color: string;
  sourceType: 'consolidated' | 'standalone';
  screenerUrl: string | null;
  priceSource: string | null;
  marketCapCr: number | null;
  currentPrice: number | null;
  stockPE: number | null;
  ttmSales: number | null;
  ttmOpm: number | null;
  ttmPat: number | null;
  rocePct: number | null;
  roePct: number | null;
  topRatios: ScreenerTopRatios;
  credibility: GuidanceCredibilitySummary | null;
}

export interface SnapshotEvaluatedGuidanceEntry extends GuidancePeriodEntry {
  evaluatedActual: number | null;
  evaluatedRange: GuidanceRange | null;
  evaluatedVerdict: GuidanceVerdict;
  evaluatedVariancePct: number | null;
}

export interface SnapshotPeerGuidancePayload {
  ticker: string;
  companyName: string;
  horizonLabel: string | null;
  credibility: GuidanceCredibilitySummary | null;
  heatmap: GuidanceReliabilityHeatmapData;
  drift: GuidanceDriftSeriesData;
  entries: SnapshotEvaluatedGuidanceEntry[];
  drivers: GuidanceDriverReference[];
  revisionMatrixColumns: string[];
}

export interface SnapshotPeerFinancialsPayload {
  ticker: string;
  companyName: string;
  sourceType: 'consolidated' | 'standalone';
  screenerUrl: string | null;
  topRatios: ScreenerTopRatios;
  quarters: FinancialTable;
  profitLoss: FinancialTable;
  balanceSheet: FinancialTable;
  cashFlow: FinancialTable;
  ratios: FinancialTable;
  shareholdingQuarterly: FinancialTable;
  projectedColumns: ProjectedPeriodColumn[];
}

export interface ReadOnlySnapshotPayload {
  schemaVersion: 1;
  appName: 'EquityPeerPace';
  mode: 'read-only-snapshot';
  exportedAt: string;
  meta: {
    tickers: string[];
    initialTimeframe: TimeframeRange;
    initialFairComparison: boolean;
    initialMultiYAxis: boolean;
    reportingLagDays: number;
    initialFocalTicker: string | null;
    initialSoloTicker: string | null;
    initialHiddenTickers: string[];
    initialShowGuidanceOverlay: boolean;
    hasAnyGuidance: boolean;
  };
  timeline: {
    dates: string[];
    timestamps: number[];
    latestHistoricalIndex: number;
  };
  panes: SnapshotPanePayload[];
  peers: SnapshotPeerSummary[];
  radar: PeerRadarChartData;
  guidanceByTicker: Record<string, SnapshotPeerGuidancePayload>;
  financialsByTicker: Record<string, SnapshotPeerFinancialsPayload>;
}

/**
 * Validates external URLs strictly to http: or https: schemes to block javascript:/data: links.
 */
export function sanitizeHttpUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Escapes text for safe insertion into HTML text nodes or <title>.
 */
export function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safely serializes JSON for embedding inside a <script type="application/json"> block
 * so no sequence (such as </script>, <!--, or Unicode line separators) can break out.
 */
export function serializeJsonForScriptTag(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Builds a clean, filesystem-safe filename for the read-only HTML snapshot.
 */
export function getSnapshotExportFilename(
  tickers: string[],
  exportedAtIso?: string,
): string {
  const datePart = (exportedAtIso || new Date().toISOString()).slice(0, 10);
  const cleanTickers = tickers
    .map((t) => t.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase())
    .filter(Boolean)
    .slice(0, 4);
  const tickerSlug = cleanTickers.length > 0 ? cleanTickers.join('-') : 'report';
  return `equitypeerpace-snapshot-${tickerSlug}-${datePart}.html`;
}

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

/**
 * Generates a completely self-contained, zero-dependency, offline-ready HTML file
 * rendering the frozen EquityPeerPace workspace with full display-only interactivity and
 * zero data fetching, editing, basket mutation, pane mutation, or export controls.
 */
export function generateReadOnlySnapshotHtml(input: ReadOnlySnapshotInput): string {
  const payload = buildReadOnlySnapshotPayload(input);
  const safeJson = serializeJsonForScriptTag(payload);
  const tickerTitle = payload.meta.tickers.join(', ') || 'Snapshot';
  const docTitle = escapeHtmlText(`EquityPeerPace Snapshot — ${tickerTitle}`);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docTitle}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    :root {
      --bg: #F8FAFC;
      --surface: #FFFFFF;
      --surface-subtle: #F8FAFC;
      --border: #E2E8F0;
      --border-strong: #CBD5E1;
      --text: #0F172A;
      --text-secondary: #334155;
      --text-muted: #64748B;
      --accent: #2563EB;
      --accent-dark: #1D4ED8;
      --accent-soft: #EFF6FF;
      --indigo: #4338CA;
      --emerald: #059669;
      --emerald-bg: #ECFDF5;
      --emerald-border: #A7F3D0;
      --red: #DC2626;
      --red-bg: #FEF2F2;
      --red-border: #FECACA;
      --amber: #D97706;
      --font-sans: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
      overflow-x: clip;
    }
    .mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
    .container { max-width: 1440px; margin: 0 auto; padding: 0 20px; }
    @media (max-width: 640px) { .container { padding: 0 14px; } }

    /* Sticky 3-Zone Top Bar */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 40;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border);
    }
    .topbar-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      height: 56px;
    }
    .brand {
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--text);
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .nav-links {
      display: flex;
      align-items: center;
      gap: 22px;
      overflow-x: auto;
    }
    .nav-links a {
      font-size: 13px;
      font-weight: 500;
      color: var(--text-secondary);
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
      padding: 4px 0;
      border-bottom: 2px solid transparent;
      transition: color 0.15s, border-color 0.15s;
    }
    .nav-links a:hover { color: var(--text); border-bottom-color: var(--accent); }
    .snap-meta {
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      flex-shrink: 0;
      text-align: right;
    }
    @media (max-width: 860px) { .nav-links { display: none; } }
    @media (max-width: 520px) { .snap-meta-date { display: none; } }

    /* Main Content Layout */
    main { padding: 20px 0 48px; }
    .section { margin-top: 32px; scroll-margin-top: 72px; }
    .section:first-child { margin-top: 0; }
    .section-title {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--text);
    }
    .section-sub {
      margin: 3px 0 0;
      font-size: 12px;
      color: var(--text-muted);
    }

    /* Card Surface */
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
    }
    .card-header {
      padding: 12px 16px;
      border-bottom: 1px solid #F1F5F9;
      background: #F8FAFC;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .card-body { padding: 14px 16px; }

    /* Display Controls Bar */
    .controls-bar {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 14px;
    }
    .controls-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .seg-group {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 3px;
      background: #F1F5F9;
      border-radius: 6px;
    }
    .seg-btn {
      border: 0;
      background: transparent;
      color: #475569;
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 600;
      padding: 5px 11px;
      border-radius: 4px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s, color 0.15s;
    }
    .seg-btn:hover { color: var(--text); }
    .seg-btn.active {
      background: #FFFFFF;
      color: var(--text);
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }
    .toggle-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 32px;
      padding: 0 12px;
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 500;
      border-radius: 6px;
      border: 1px solid var(--border-strong);
      background: #FFFFFF;
      color: var(--text-secondary);
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
    }
    .toggle-btn:hover:not(:disabled) { background: #F8FAFC; }
    .toggle-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .toggle-btn.active-blue { background: var(--accent-dark); border-color: var(--accent-dark); color: #FFFFFF; }
    .toggle-btn.active-indigo { background: var(--indigo); border-color: var(--indigo); color: #FFFFFF; }
    .toggle-btn.active-soft { background: var(--accent-soft); border-color: var(--accent); color: #1E3A8A; font-weight: 600; }
    .toggle-btn.active-dark { background: #0F172A; border-color: #0F172A; color: #FFFFFF; }

    .peer-legend-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 0;
      background: transparent;
      padding: 3px 6px;
      border-radius: 4px;
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 600;
      color: var(--text);
      cursor: pointer;
      white-space: nowrap;
      transition: opacity 0.15s, background 0.15s;
    }
    .peer-legend-btn:hover { background: #F1F5F9; }
    .peer-legend-btn.is-hidden { opacity: 0.35; text-decoration: line-through; }
    .swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; flex-shrink: 0; }
    .swatch-line { width: 12px; height: 2.5px; border-radius: 1px; display: inline-block; flex-shrink: 0; }

    select.clean-select {
      height: 30px;
      padding: 0 10px;
      border: 1px solid var(--border-strong);
      border-radius: 6px;
      background: #FFFFFF;
      color: var(--text);
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    /* Timeline Zoom Bar */
    .zoom-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      padding-top: 10px;
      border-top: 1px solid #F1F5F9;
      font-size: 12px;
      color: var(--text-muted);
    }
    .zoom-sliders {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 14px;
      flex: 1 1 280px;
      min-width: 0;
    }
    .zoom-slider-item {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1 1 140px;
      min-width: 120px;
    }
    .zoom-sliders input[type="range"] {
      flex: 1;
      min-width: 0;
      width: 100%;
      accent-color: var(--accent);
      cursor: pointer;
    }

    /* Pane Quick-Jump Strip */
    .pane-jump-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      overflow-x: auto;
      padding: 8px 0 2px;
      margin-top: 6px;
    }
    .pane-jump-link {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      font-size: 11.5px;
      font-weight: 500;
      color: #475569;
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 5px;
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
      transition: border-color 0.15s, color 0.15s, background 0.15s;
    }
    .pane-jump-link:hover { border-color: var(--accent); color: var(--accent-dark); background: var(--accent-soft); }

    /* Chart Pane Stack */
    .pane-stack { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
    .pane-card { scroll-margin-top: 72px; }
    .pane-title { font-size: 13px; font-weight: 700; color: var(--text); }
    .pane-idx { font-family: var(--font-mono); font-size: 11px; font-weight: 600; color: #94A3B8; margin-right: 6px; }
    .pane-subtitle { font-size: 11.5px; color: var(--text-muted); }
    .chart-wrap { position: relative; width: 100%; padding: 8px 10px 6px; }
    .chart-svg { display: block; width: 100%; user-select: none; }
    .chart-empty {
      padding: 36px 16px;
      text-align: center;
      font-size: 12px;
      color: var(--text-muted);
    }

    /* Floating Chart Tooltip */
    .floating-tooltip {
      position: fixed;
      z-index: 80;
      pointer-events: none;
      background: rgba(255, 255, 255, 0.98);
      border: 1px solid var(--border);
      border-radius: 6px;
      box-shadow: 0 10px 24px rgba(15, 23, 42, 0.12);
      padding: 10px 12px;
      min-width: 220px;
      max-width: 310px;
      font-size: 12px;
      display: none;
    }
    .tt-head {
      font-weight: 700;
      color: var(--text);
      padding-bottom: 6px;
      margin-bottom: 6px;
      border-bottom: 1px solid #F1F5F9;
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .tt-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      padding: 2px 0;
    }
    .tt-left { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: var(--text); }
    .tt-val { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 600; color: var(--text); text-align: right; }
    .tt-sub { font-size: 11px; color: var(--text-muted); font-family: var(--font-mono); }

    /* Peer Matrix + Radar Split */
    .matrix-split {
      display: grid;
      grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
      gap: 16px;
      margin-top: 12px;
      align-items: stretch;
    }
    @media (max-width: 1024px) { .matrix-split { grid-template-columns: 1fr; } }
    .table-scroll { width: 100%; overflow-x: auto; }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    table.data-table th {
      text-align: right;
      padding: 9px 9px;
      font-size: 11px;
      font-weight: 600;
      color: #475569;
      background: #F8FAFC;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }
    table.data-table th:first-child, table.data-table td:first-child { text-align: left; }
    table.data-table td {
      padding: 9px 9px;
      border-bottom: 1px solid #F1F5F9;
      text-align: right;
      white-space: nowrap;
      color: var(--text-secondary);
    }
    table.data-table tbody tr { transition: background 0.12s; }
    table.data-table tbody tr.clickable { cursor: pointer; }
    table.data-table tbody tr:hover { background: #F8FAFC; }
    table.data-table tbody tr.is-focal { background: rgba(239, 246, 255, 0.72); }
    table.data-table td.sticky-col, table.data-table th.sticky-col {
      position: sticky;
      left: 0;
      z-index: 2;
      background: #FFFFFF;
      border-right: 1px solid #F1F5F9;
      max-width: 190px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    table.data-table th.sticky-col { background: #F8FAFC; z-index: 3; }

    /* Radar Footer */
    .radar-leaders {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 16px;
      padding-top: 12px;
      margin-top: 8px;
      border-top: 1px solid #F1F5F9;
      font-size: 11.5px;
    }
    @media (max-width: 560px) { .radar-leaders { grid-template-columns: 1fr; } }
    .radar-leader-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

    /* Guidance Cards & Heatmap */
    .peer-cards-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-top: 12px;
    }
    @media (max-width: 1024px) { .peer-cards-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 560px) { .peer-cards-grid { grid-template-columns: 1fr; } }
    .peer-card-btn {
      text-align: left;
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px 14px;
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
      font-family: var(--font-sans);
    }
    .peer-card-btn:hover { border-color: var(--border-strong); }
    .peer-card-btn.selected { border-color: var(--accent); background: #F8FAFF; box-shadow: 0 0 0 1px rgba(37,99,235,0.2); }

    .heatmap-grid {
      display: grid;
      grid-template-columns: 150px repeat(4, minmax(120px, 1fr)) 92px;
      gap: 8px;
      align-items: center;
    }
    .hm-cell {
      border: 1px solid var(--border);
      border-radius: 5px;
      padding: 8px 10px;
      font-size: 11.5px;
      background: #F8FAFC;
      min-height: 54px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .hm-cell.clickable { cursor: pointer; }
    .hm-cell.clickable:hover { filter: brightness(0.98); }
    .hm-cell.beat { background: var(--emerald-bg); border-color: var(--emerald-border); color: #065F46; }
    .hm-cell.in_range { background: var(--accent-soft); border-color: #BFDBFE; color: #1E40AF; }
    .hm-cell.missed { background: var(--red-bg); border-color: var(--red-border); color: #991B1B; }

    /* Tabs */
    .tab-bar {
      display: flex;
      align-items: center;
      gap: 18px;
      border-bottom: 1px solid var(--border);
      padding: 0 16px;
      overflow-x: auto;
      background: #FFFFFF;
    }
    .tab-btn {
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      padding: 11px 2px;
      font-family: var(--font-sans);
      font-size: 12.5px;
      font-weight: 600;
      color: var(--text-muted);
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .tab-btn:hover { color: var(--text); }
    .tab-btn.active { color: var(--accent-dark); border-bottom-color: var(--accent-dark); }

    /* Ratios Strip */
    .ratios-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
      gap: 10px;
      padding: 12px 16px;
      border-bottom: 1px solid #F1F5F9;
      background: #FAFCFF;
    }
    .ratio-item-label { font-size: 11px; color: var(--text-muted); }
    .ratio-item-val { font-family: var(--font-mono); font-size: 13px; font-weight: 700; color: var(--text); }

    /* Read-Only Revision Trail Drawer */
    .drawer-backdrop {
      position: fixed;
      inset: 0;
      z-index: 90;
      background: rgba(15, 23, 42, 0.38);
      display: none;
      justify-content: flex-end;
    }
    .drawer-backdrop.open { display: flex; }
    .drawer-panel {
      width: min(520px, 100vw);
      height: 100%;
      background: #FFFFFF;
      border-left: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .drawer-head {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .drawer-body {
      flex: 1;
      overflow-y: auto;
      padding: 16px 20px 28px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .rev-item {
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px;
      background: #F8FAFC;
      font-size: 12.5px;
    }

    /* Footer */
    footer.snap-footer {
      border-top: 1px solid var(--border);
      background: #FFFFFF;
      padding: 16px 0;
      font-size: 12px;
      color: var(--text-muted);
    }
    .footer-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    a.ext-link { color: var(--accent-dark); text-decoration: none; font-weight: 500; }
    a.ext-link:hover { text-decoration: underline; }
    .text-pos { color: var(--emerald); }
    .text-neg { color: var(--red); }
    .text-blue { color: var(--accent-dark); }
  </style>
</head>
<body>
  <header class="topbar" data-testid="snapshot-topbar">
    <div class="container topbar-inner">
      <a href="#charts" class="brand">EquityPeerPace</a>
      <nav class="nav-links" aria-label="Snapshot sections">
        <a href="#charts">Charts</a>
        <a href="#comparison">Peer Matrix</a>
        <a href="#guidance">Guidance</a>
        <a href="#financials">Financials</a>
      </nav>
      <div class="snap-meta" id="snap-header-meta" data-testid="snapshot-meta"></div>
    </div>
  </header>

  <main class="container">
    <!-- Section 1: Synchronized Multi-Pane Charts -->
    <section id="charts" class="section" aria-label="Synchronized multi-pane comparison charts">
      <div>
        <h1 class="section-title">Synchronized Multi-Pane Line Charts</h1>
        <p class="section-sub" id="charts-subtitle"></p>
      </div>

      <div class="controls-bar" data-testid="snapshot-display-controls">
        <div class="controls-row">
          <div class="seg-group" role="group" aria-label="Timeframe presets" id="tf-group"></div>
          <button type="button" class="toggle-btn" id="btn-fair" data-testid="snap-toggle-fair"></button>
          <button type="button" class="toggle-btn" id="btn-multi-y" data-testid="snap-toggle-multiy"></button>
          <button type="button" class="toggle-btn" id="btn-guid-overlay" data-testid="snap-toggle-guidance" style="display:none;"></button>
          <div style="margin-left:auto; display:flex; align-items:center; gap:8px;" id="solo-wrap"></div>
        </div>
        <div class="controls-row" id="peer-legend-row" style="padding-top:8px; border-top:1px solid #F1F5F9;"></div>
        <div class="zoom-bar" id="zoom-bar"></div>
      </div>

      <nav class="pane-jump-strip" id="pane-jump-strip" aria-label="Jump to chart pane"></nav>
      <div class="pane-stack" id="pane-stack" data-testid="snap-pane-stack"></div>
    </section>

    <!-- Section 2: Side-by-Side Peer Matrix & Peer Strength Radar -->
    <section id="comparison" class="section" aria-label="Side-by-side peer comparison matrix and radar">
      <div>
        <h2 class="section-title">Side-by-Side Peer Matrix</h2>
        <p class="section-sub">Click any company row or radar legend item to highlight it across charts, financial statements, and peer strength radar</p>
      </div>
      <div class="matrix-split" data-testid="snap-matrix-split">
        <div class="card">
          <div class="table-scroll" id="matrix-table-wrap"></div>
        </div>
        <div class="card" style="padding:16px; display:flex; flex-direction:column;" data-testid="snap-radar-panel">
          <div style="display:flex; align-items:baseline; justify-content:space-between; gap:8px;">
            <h3 style="margin:0; font-size:15px; font-weight:700;">Peer Strength Radar</h3>
            <span class="mono" style="font-size:11px; color:var(--text-muted);">0–100 Peer Scale</span>
          </div>
          <p style="margin:3px 0 10px; font-size:12px; color:var(--text-muted);">Relative 0–100 normalization across Revenue Growth, OPM, Net Profit Margin, and EPS Growth.</p>
          <div id="radar-legend" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:6px;"></div>
          <div id="radar-svg-wrap" style="flex:1; min-height:245px; display:flex; align-items:center; justify-content:center;"></div>
          <div class="radar-leaders" id="radar-leaders"></div>
        </div>
      </div>
    </section>

    <!-- Section 3: Management Guidance (Read-Only) -->
    <section id="guidance" class="section" aria-label="Management guidance read-only tracker">
      <div>
        <h2 class="section-title">Management Guidance &amp; Revision Tracker</h2>
        <p class="section-sub">Read-only snapshot of 4-quarter reliability heatmaps, actual-vs-midpoint drift trends, unit drivers, and Q1→Q4 revision trails</p>
      </div>
      <div class="peer-cards-grid" id="guidance-peer-cards"></div>
      <div class="card" style="margin-top:12px;" id="guidance-workbench"></div>
    </section>

    <!-- Section 4: Screener-Style Financial Statements (Read-Only) -->
    <section id="financials" class="section" aria-label="Screener-style financial statements">
      <div style="display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px;">
        <div>
          <h2 class="section-title">Screener-Style Financial Statements</h2>
          <p class="section-sub">1st-level statement items captured at snapshot time · All figures in ₹ Crores unless specified</p>
        </div>
        <div class="seg-group" id="fin-peer-tabs" role="tablist" aria-label="Select company financial statements"></div>
      </div>
      <div class="card" style="margin-top:12px;" id="fin-card"></div>
    </section>
  </main>

  <footer class="snap-footer">
    <div class="container footer-inner">
      <span id="snap-footer-left"></span>
      <span>Read-only offline snapshot generated by EquityPeerPace · Zero network calls</span>
    </div>
  </footer>

  <div class="floating-tooltip" id="floating-tooltip" role="status" aria-live="polite"></div>

  <div class="drawer-backdrop" id="trail-drawer" role="dialog" aria-modal="true" aria-label="Revision trail details">
    <div class="drawer-panel">
      <div class="drawer-head">
        <div>
          <h3 style="margin:0; font-size:15px; font-weight:700;" id="drawer-title"></h3>
          <div style="font-size:12px; color:var(--text-muted); margin-top:2px;" id="drawer-sub"></div>
        </div>
        <button type="button" class="toggle-btn" id="drawer-close-btn" aria-label="Close revision trail">Close</button>
      </div>
      <div class="drawer-body" id="drawer-body"></div>
    </div>
  </div>

  <script id="equitypeerpace-snapshot-data" type="application/json">${safeJson}</script>
  <script>
  (function () {
    'use strict';

    var rawEl = document.getElementById('equitypeerpace-snapshot-data');
    if (!rawEl) return;
    var DATA = JSON.parse(rawEl.textContent || '{}');
    if (!DATA || !Array.isArray(DATA.peers) || DATA.peers.length === 0) return;

    var SVG_NS = 'http://www.w3.org/2000/svg';
    var ORDERED_DRIFT_METRICS = ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings', 'gross_npa', 'net_npa', 'inventory_days'];
    var LOWER_BETTER_METRICS = { borrowings: true, gross_npa: true, net_npa: true, inventory_days: true };
    var GUIDANCE_METRIC_LABELS = {
      sales: 'Sales / Revenue',
      opm: 'OPM / NIM %',
      ebitda: 'EBITDA',
      net_profit: 'Net Profit (PAT)',
      eps: 'EPS',
      capex: 'Capex',
      borrowings: 'Borrowings / Debt',
      gross_npa: 'Gross NPA %',
      net_npa: 'Net NPA %',
      inventory_days: 'Inventory Days',
    };
    var GUIDANCE_SOURCE_LABELS = {
      concall: 'Concall',
      presentation: 'Presentation',
      business_update: 'Business Update',
      quarterly_report: 'Quarterly Report',
      annual_report: 'Annual Report',
      exchange_filing: 'Exchange Filing',
      other: 'Disclosure',
    };
    function fmtGuidanceMetricLabel(m) {
      return GUIDANCE_METRIC_LABELS[m] || String(m || '').replace(/_/g, ' ').toUpperCase();
    }
    function fmtGuidanceSourceLabel(t) {
      return GUIDANCE_SOURCE_LABELS[t] || t || '';
    }
    function fmtSpeakerText(obj) {
      if (!obj) return 'Management';
      if (obj.speakerName) {
        return obj.speakerDesignation ? obj.speakerName + ' (' + obj.speakerDesignation + ')' : obj.speakerName;
      }
      return obj.speaker || 'Management';
    }

    function el(tag, attrs, text) {
      var node = document.createElement(tag);
      if (attrs) {
        Object.keys(attrs).forEach(function (k) {
          var v = attrs[k];
          if (v === undefined || v === null) return;
          if (k === 'className') node.className = v;
          else if (k === 'style' && typeof v === 'object') {
            Object.keys(v).forEach(function (sk) { node.style[sk] = v[sk]; });
          } else if (k.indexOf('on') === 0 && typeof v === 'function') {
            node.addEventListener(k.slice(2).toLowerCase(), v);
          } else {
            node.setAttribute(k, String(v));
          }
        });
      }
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }

    function svgEl(tag, attrs, text) {
      var node = document.createElementNS(SVG_NS, tag);
      if (attrs) {
        Object.keys(attrs).forEach(function (k) {
          if (attrs[k] !== undefined && attrs[k] !== null) {
            node.setAttribute(k, String(attrs[k]));
          }
        });
      }
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }

    function clear(node) {
      while (node && node.firstChild) node.removeChild(node.firstChild);
    }

    function safeUrl(u) {
      if (!u || typeof u !== 'string') return null;
      return /^https?:\\/\\//i.test(u) ? u : null;
    }

    // Number & Date formatters (Indian grouping)
    function fmtInrNum(v, decimals) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      try {
        return Number(v).toLocaleString('en-IN', {
          minimumFractionDigits: decimals || 0,
          maximumFractionDigits: decimals || 0,
        });
      } catch (e) {
        return Number(v).toFixed(decimals || 0);
      }
    }
    function fmtCr(v, dec) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var sign = v < 0 ? '-' : '';
      return sign + '₹' + fmtInrNum(Math.abs(v), dec || 0) + ' Cr';
    }
    function fmtPrice(v, dec) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var sign = v < 0 ? '-' : '';
      return sign + '₹' + fmtInrNum(Math.abs(v), dec === undefined ? 1 : dec);
    }
    function fmtPct(v, dec, signed) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var sign = signed && v > 0 ? '+' : '';
      return sign + Number(v).toFixed(dec === undefined ? 1 : dec) + '%';
    }
    function fmtMult(v) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      return Number(v).toFixed(1) + 'x';
    }
    function fmtMetricVal(v, unit, fair) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      if (fair) return fmtPct(v, 1, true);
      if (unit === 'INR') return fmtPrice(v, 1);
      if (unit === 'Cr') return fmtCr(v, 0);
      if (unit === '%') return fmtPct(v, 1, false);
      if (unit === 'days') return fmtInrNum(v, 0) + ' d';
      if (unit === 'count') return fmtInrNum(Math.round(v), 0);
      return fmtMult(v);
    }
    function fmtAxisTick(v, unit, fair) {
      if (!isFinite(v)) return '';
      if (fair) return (v > 0 ? '+' : '') + Math.round(v) + '%';
      if (unit === '%') return Math.round(v) + '%';
      if (unit === 'x') return Math.round(v) + 'x';
      if (unit === 'days') return Math.round(v) + 'd';
      if (Math.abs(v) >= 1000000) return (v / 1000000).toFixed(1) + 'M';
      if (Math.abs(v) >= 10000) return (v / 1000).toFixed(0) + 'k';
      if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1) + 'k';
      return String(Math.round(v));
    }
    var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    function fmtShortDate(iso) {
      if (!iso || iso.length < 7) return iso || '';
      var parts = iso.split('-');
      var m = parseInt(parts[1], 10) - 1;
      return (MONTHS[m] || '') + " '" + parts[0].slice(-2);
    }
    function fmtFullDate(iso) {
      if (!iso || iso.length < 10) return iso || '';
      var parts = iso.split('-');
      var m = parseInt(parts[1], 10) - 1;
      return parseInt(parts[2], 10) + ' ' + (MONTHS[m] || '') + ' ' + parts[0];
    }

    function computeWindowForTimeframe(tf) {
      var ts = DATA.timeline.timestamps || [];
      var n = ts.length;
      if (n <= 1) return { start: 0, end: Math.max(0, n - 1) };
      if (tf === 'max' || tf === '5y') return { start: 0, end: n - 1 };
      var quarterMs = (365.25 / 4) * 24 * 60 * 60 * 1000;
      var pastQuarters = tf === '1y' ? 4 : 13;
      var anchorIdx = DATA.timeline.latestHistoricalIndex || (n - 1);
      var anchorMs = ts[anchorIdx];
      var startCutoff = anchorMs - pastQuarters * quarterMs;
      var endCutoff = anchorMs + 4 * quarterMs;
      var start = 0;
      for (var i = 0; i < n; i++) {
        if (ts[i] >= startCutoff) { start = i; break; }
      }
      var end = anchorIdx;
      for (var j = anchorIdx; j < n; j++) {
        if (ts[j] <= endCutoff) { end = j; } else { break; }
      }
      return { start: start, end: end };
    }

    // Reactive Display-Only State
    var initWin = computeWindowForTimeframe(DATA.meta.initialTimeframe || '3y');
    var state = {
      timeframe: DATA.meta.initialTimeframe || '3y',
      zoomStart: initWin.start,
      zoomEnd: initWin.end,
      fairComparison: !!DATA.meta.initialFairComparison,
      multiYAxis: !!DATA.meta.initialMultiYAxis,
      showGuidanceOverlay: !!DATA.meta.initialShowGuidanceOverlay,
      focalTicker: DATA.meta.initialFocalTicker || DATA.peers[0].ticker,
      soloTicker: DATA.meta.initialSoloTicker || null,
      hiddenSet: new Set(DATA.meta.initialHiddenTickers || []),
      hoveredIdx: null,
      driftVisible: new Set(ORDERED_DRIFT_METRICS),
      guidanceTab: 'ranges',
      finSection: 'quarters',
      drawerEntry: null,
    };

    var peerByTicker = {};
    DATA.peers.forEach(function (p) { peerByTicker[p.ticker] = p; });

    function getVisiblePeers() {
      if (state.soloTicker && DATA.peers.length > 1 && peerByTicker[state.soloTicker]) {
        return [peerByTicker[state.soloTicker]];
      }
      var list = DATA.peers.filter(function (p) { return !state.hiddenSet.has(p.ticker); });
      return list.length > 0 ? list : [DATA.peers[0]];
    }

    // Static Header & Footer metadata
    var snapDateStr = (function () {
      try {
        return new Date(DATA.exportedAt).toLocaleDateString('en-IN', {
          day: 'numeric', month: 'short', year: 'numeric',
        });
      } catch (e) { return String(DATA.exportedAt).slice(0, 10); }
    })();
    var headerMeta = document.getElementById('snap-header-meta');
    headerMeta.appendChild(el('span', null, 'Read-Only Snapshot · ' + DATA.peers.length + (DATA.peers.length === 1 ? ' Peer' : ' Peers')));
    headerMeta.appendChild(el('span', { className: 'snap-meta-date' }, ' · ' + snapDateStr));
    document.getElementById('snap-footer-left').textContent =
      'EquityPeerPace Read-Only Snapshot · ' + DATA.meta.tickers.join(', ') + ' · Captured ' + snapDateStr;

    // Tooltip positioning helper
    var tooltipEl = document.getElementById('floating-tooltip');
    function hideTooltip() { tooltipEl.style.display = 'none'; }
    function showTooltip(clientX, clientY, buildFn) {
      clear(tooltipEl);
      buildFn(tooltipEl);
      if (!tooltipEl.firstChild) { hideTooltip(); return; }
      tooltipEl.style.display = 'block';
      var rect = tooltipEl.getBoundingClientRect();
      var x = clientX + 16;
      var y = clientY - 12;
      if (x + rect.width > window.innerWidth - 12) x = clientX - rect.width - 16;
      if (y + rect.height > window.innerHeight - 12) y = window.innerHeight - rect.height - 12;
      if (y < 12) y = 12;
      if (x < 12) x = 12;
      tooltipEl.style.left = x + 'px';
      tooltipEl.style.top = y + 'px';
    }

    // Render Display Controls Bar
    function renderControls() {
      var visPeers = getVisiblePeers();
      var isSingle = visPeers.length === 1;
      var effFair = !isSingle && state.fairComparison;
      var useMultiY = !isSingle && !effFair && state.multiYAxis;

      document.getElementById('charts-subtitle').textContent =
        'Weekly aligned timeline · ' +
        (isSingle
          ? (state.soloTicker ? 'Solo view (' + state.soloTicker + ') · actual values' : 'Single-stock view · actual values')
          : effFair
            ? 'Indexed to 0% at zoomed window start'
            : useMultiY
              ? 'Independent Y-axis per peer (auto-fit to pane height)'
              : 'Absolute values (shared Y-axis)') +
        ' · ' +
        (DATA.meta.reportingLagDays > 0
          ? 'Quarterly results offset +' + DATA.meta.reportingLagDays + 'd announcement lag'
          : 'Quarterly results aligned to quarter-end');

      // Timeframe buttons
      var tfGroup = document.getElementById('tf-group');
      clear(tfGroup);
      ['1y', '3y', '5y', 'max'].forEach(function (tf) {
        var btn = el('button', {
          type: 'button',
          className: 'seg-btn' + (state.timeframe === tf ? ' active' : ''),
          'aria-pressed': String(state.timeframe === tf),
          'data-testid': 'snap-tf-' + tf,
          onClick: function () {
            state.timeframe = tf;
            var w = computeWindowForTimeframe(tf);
            state.zoomStart = w.start;
            state.zoomEnd = w.end;
            renderControls();
            renderAllPanes();
          },
        }, tf.toUpperCase());
        tfGroup.appendChild(btn);
      });

      // Fair Comparison toggle
      var btnFair = document.getElementById('btn-fair');
      clear(btnFair);
      btnFair.disabled = isSingle;
      btnFair.className = 'toggle-btn' + (effFair ? ' active-blue' : '');
      btnFair.setAttribute('aria-pressed', String(effFair));
      btnFair.appendChild(el('span', null, 'Fair Comparison (0% Indexed)'));
      btnFair.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', opacity: '0.9' } }, isSingle ? 'AUTO' : effFair ? 'ON' : 'OFF'));
      btnFair.onclick = function () {
        if (isSingle) return;
        state.fairComparison = !state.fairComparison;
        if (state.fairComparison) state.multiYAxis = false;
        renderControls();
        renderAllPanes();
      };

      // Multi Y-Axis toggle
      var btnMulti = document.getElementById('btn-multi-y');
      clear(btnMulti);
      btnMulti.disabled = isSingle;
      btnMulti.className = 'toggle-btn' + (useMultiY ? ' active-indigo' : '');
      btnMulti.setAttribute('aria-pressed', String(useMultiY));
      btnMulti.appendChild(el('span', null, 'Multi Y-Axis (Fit Peers)'));
      btnMulti.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', opacity: '0.9' } }, isSingle ? '1-AXIS' : useMultiY ? 'ON' : 'OFF'));
      btnMulti.onclick = function () {
        if (isSingle) return;
        if (state.fairComparison) {
          state.fairComparison = false;
          state.multiYAxis = true;
        } else {
          state.multiYAxis = !state.multiYAxis;
        }
        renderControls();
        renderAllPanes();
      };

      // Guidance Overlay toggle
      var btnGuid = document.getElementById('btn-guid-overlay');
      if (DATA.meta.hasAnyGuidance) {
        btnGuid.style.display = 'inline-flex';
        clear(btnGuid);
        btnGuid.className = 'toggle-btn' + (state.showGuidanceOverlay ? ' active-soft' : '');
        btnGuid.setAttribute('aria-pressed', String(state.showGuidanceOverlay));
        btnGuid.appendChild(el('span', null, 'Guidance Overlay: ' + (state.showGuidanceOverlay ? 'On' : 'Off')));
        btnGuid.onclick = function () {
          state.showGuidanceOverlay = !state.showGuidanceOverlay;
          renderControls();
          renderAllPanes();
        };
      } else {
        btnGuid.style.display = 'none';
      }

      // Solo dropdown
      var soloWrap = document.getElementById('solo-wrap');
      clear(soloWrap);
      if (DATA.peers.length > 1) {
        soloWrap.appendChild(el('label', { for: 'snap-solo-sel', style: { fontSize: '12px', color: 'var(--text-muted)' } }, 'Solo:'));
        var sel = el('select', {
          id: 'snap-solo-sel',
          className: 'clean-select',
          onChange: function (e) {
            state.soloTicker = e.target.value || null;
            if (state.soloTicker) state.focalTicker = state.soloTicker;
            renderControls();
            renderAllPanes();
          },
        });
        sel.appendChild(el('option', { value: '' }, 'All Peers'));
        DATA.peers.forEach(function (p) {
          var opt = el('option', { value: p.ticker }, p.ticker);
          if (state.soloTicker === p.ticker) opt.selected = true;
          sel.appendChild(opt);
        });
        soloWrap.appendChild(sel);
      }

      // Peer Legend Row
      var legendRow = document.getElementById('peer-legend-row');
      clear(legendRow);
      legendRow.appendChild(el('span', { style: { fontSize: '12px', color: 'var(--text-muted)', fontWeight: '500' } }, state.soloTicker ? 'Solo Stock:' : 'Toggle Series:'));
      DATA.peers.forEach(function (p) {
        var isHidden = state.soloTicker ? p.ticker !== state.soloTicker : state.hiddenSet.has(p.ticker);
        var btn = el('button', {
          type: 'button',
          className: 'peer-legend-btn' + (isHidden ? ' is-hidden' : ''),
          'aria-pressed': String(!isHidden),
          onClick: function () {
            if (state.soloTicker) {
              state.soloTicker = state.soloTicker === p.ticker ? null : p.ticker;
            } else {
              if (state.hiddenSet.has(p.ticker)) {
                state.hiddenSet.delete(p.ticker);
              } else if (DATA.peers.length - state.hiddenSet.size > 1) {
                state.hiddenSet.add(p.ticker);
              }
            }
            renderControls();
            renderAllPanes();
          },
        });
        btn.appendChild(el('span', { className: 'swatch-line', style: { backgroundColor: p.color } }));
        btn.appendChild(el('span', null, p.ticker));
        legendRow.appendChild(btn);
      });

      // Timeline Zoom Bar
      var zoomBar = document.getElementById('zoom-bar');
      clear(zoomBar);
      var total = DATA.timeline.dates.length;
      if (total > 2) {
        var minGap = Math.min(8, total - 1);
        zoomBar.appendChild(el('span', { style: { fontWeight: '600', color: 'var(--text-secondary)' } }, 'Timeline Window:'));
        var rangeLabel = el('span', { className: 'mono', style: { color: 'var(--text)', fontWeight: '600' } },
          fmtFullDate(DATA.timeline.dates[state.zoomStart]) + ' → ' + fmtFullDate(DATA.timeline.dates[state.zoomEnd]));
        zoomBar.appendChild(rangeLabel);

        var sliders = el('div', { className: 'zoom-sliders' });
        var startInput = el('input', {
          type: 'range',
          min: 0,
          max: total - 1 - minGap,
          value: state.zoomStart,
          'aria-label': 'Zoom start week',
          onInput: function (e) {
            var v = parseInt(e.target.value, 10);
            if (v > state.zoomEnd - minGap) v = state.zoomEnd - minGap;
            state.zoomStart = Math.max(0, v);
            rangeLabel.textContent = fmtFullDate(DATA.timeline.dates[state.zoomStart]) + ' → ' + fmtFullDate(DATA.timeline.dates[state.zoomEnd]);
            renderAllPanes();
          },
        });
        var endInput = el('input', {
          type: 'range',
          min: minGap,
          max: total - 1,
          value: state.zoomEnd,
          'aria-label': 'Zoom end week',
          onInput: function (e) {
            var v = parseInt(e.target.value, 10);
            if (v < state.zoomStart + minGap) v = state.zoomStart + minGap;
            state.zoomEnd = Math.min(total - 1, v);
            rangeLabel.textContent = fmtFullDate(DATA.timeline.dates[state.zoomStart]) + ' → ' + fmtFullDate(DATA.timeline.dates[state.zoomEnd]);
            renderAllPanes();
          },
        });
        var startWrap = el('div', { className: 'zoom-slider-item' });
        startWrap.appendChild(el('span', { style: { fontSize: '11px', flexShrink: '0' } }, 'Start'));
        startWrap.appendChild(startInput);
        var endWrap = el('div', { className: 'zoom-slider-item' });
        endWrap.appendChild(el('span', { style: { fontSize: '11px', flexShrink: '0' } }, 'End'));
        endWrap.appendChild(endInput);
        sliders.appendChild(startWrap);
        sliders.appendChild(endWrap);
        zoomBar.appendChild(sliders);

        zoomBar.appendChild(el('button', {
          type: 'button',
          className: 'toggle-btn',
          style: { height: '26px', padding: '0 10px', fontSize: '11px' },
          onClick: function () {
            state.timeframe = 'max';
            state.zoomStart = 0;
            state.zoomEnd = total - 1;
            renderControls();
            renderAllPanes();
          },
        }, 'Reset Zoom'));
      }

      // Quick-Jump Pane Strip
      var jumpStrip = document.getElementById('pane-jump-strip');
      clear(jumpStrip);
      DATA.panes.forEach(function (pane, idx) {
        var link = el('a', {
          href: '#snap-pane-' + idx,
          className: 'pane-jump-link',
        });
        link.appendChild(el('span', { className: 'mono', style: { color: '#94A3B8' } }, String(idx + 1).padStart(2, '0')));
        link.appendChild(el('span', null, pane.shortLabel));
        jumpStrip.appendChild(link);
      });
    }

    // Store active crosshair updater hooks across all stacked panes
    var crosshairUpdaters = [];

    function setSyncedHover(localIdx, clientX, clientY, sourcePane) {
      state.hoveredIdx = localIdx;
      crosshairUpdaters.forEach(function (fn) { fn(localIdx); });
      if (localIdx === null || !sourcePane) {
        hideTooltip();
        return;
      }
      var globalIdx = state.zoomStart + localIdx;
      var dateStr = DATA.timeline.dates[globalIdx];
      var visPeers = getVisiblePeers();
      var isSingle = visPeers.length === 1;
      var effFair = !isSingle && state.fairComparison;

      showTooltip(clientX, clientY, function (box) {
        var head = el('div', { className: 'tt-head' });
        head.appendChild(el('span', null, fmtFullDate(dateStr)));
        head.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)', fontWeight: '500' } }, sourcePane.shortLabel));
        box.appendChild(head);

        visPeers.forEach(function (p) {
          var rawArr = sourcePane.rawSeriesByTicker[p.ticker] || [];
          var rawVal = rawArr[globalIdx];
          var plotVal = rawVal;
          if (effFair && rawVal !== null && rawVal !== undefined) {
            var base = findFirstNonNull(rawArr, state.zoomStart, state.zoomEnd);
            plotVal = (base !== null && base !== 0) ? ((rawVal - base) / Math.abs(base)) * 100 : null;
          }
          if (plotVal === null || plotVal === undefined) return;
          var row = el('div', { className: 'tt-row' });
          var left = el('span', { className: 'tt-left' });
          left.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color } }));
          left.appendChild(el('span', { className: 'mono' }, p.ticker));
          var right = el('span', { className: 'tt-val' }, fmtMetricVal(plotVal, sourcePane.unit, effFair));
          row.appendChild(left);
          row.appendChild(right);
          box.appendChild(row);
          if (effFair && rawVal !== null && rawVal !== undefined) {
            box.appendChild(el('div', { className: 'tt-sub', style: { textAlign: 'right', marginTop: '-2px', marginBottom: '2px' } },
              'Actual: ' + fmtMetricVal(rawVal, sourcePane.unit, false)));
          }
        });

        // Show guidance marker note if present at this date
        if (state.showGuidanceOverlay && sourcePane.hasGuidanceSeries) {
          visPeers.forEach(function (p) {
            var gSeries = sourcePane.guidanceByTicker[p.ticker];
            var marker = gSeries && gSeries.markers && gSeries.markers[globalIdx];
            if (!marker) return;
            var gBox = el('div', {
              style: {
                marginTop: '6px',
                paddingTop: '6px',
                borderTop: '1px dashed var(--border-strong)',
                fontSize: '11px',
              },
            });
            gBox.appendChild(el('div', { style: { fontWeight: '700', color: p.color } },
              p.ticker + ' Guidance · ' + marker.periodLabel + ' (' + marker.verdict.replace('_', '-') + ')'));
            gBox.appendChild(el('div', { className: 'mono', style: { color: 'var(--text-secondary)' } },
              'Low ' + fmtMetricVal(marker.low, sourcePane.unit, false) +
              ' · Mid ' + fmtMetricVal(marker.mid, sourcePane.unit, false) +
              ' · High ' + fmtMetricVal(marker.high, sourcePane.unit, false)));
            box.appendChild(gBox);
          });
        }
      });
    }

    function findFirstNonNull(arr, start, end) {
      for (var i = start; i <= end; i++) {
        var v = arr[i];
        if (typeof v === 'number' && isFinite(v)) return v;
      }
      return null;
    }

    function computeNiceDomain(minVal, maxVal) {
      if (!isFinite(minVal) || !isFinite(maxVal)) return [0, 100];
      if (minVal === maxVal) {
        var pad = Math.abs(minVal) * 0.1 || 5;
        return [minVal - pad, maxVal + pad];
      }
      var span = maxVal - minVal;
      var pad2 = span * 0.09;
      return [minVal - pad2, maxVal + pad2];
    }

    function renderAllPanes() {
      var stack = document.getElementById('pane-stack');
      clear(stack);
      crosshairUpdaters = [];

      var visPeers = getVisiblePeers();
      var isSingle = visPeers.length === 1;
      var effFair = !isSingle && state.fairComparison;
      var useMultiY = !isSingle && !effFair && state.multiYAxis;
      var sliceLen = Math.max(1, state.zoomEnd - state.zoomStart + 1);
      var containerWidth = Math.max(320, stack.clientWidth || 1100);

      DATA.panes.forEach(function (pane, paneIdx) {
        var card = el('div', {
          id: 'snap-pane-' + paneIdx,
          className: 'card pane-card',
          'data-testid': 'snap-pane-' + paneIdx,
          'data-pane-metric': pane.metric,
        });

        var head = el('div', { className: 'card-header' });
        var leftHead = el('div', { style: { display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' } });
        var titleWrap = el('div', { className: 'pane-title' });
        titleWrap.appendChild(el('span', { className: 'pane-idx' }, String(paneIdx + 1).padStart(2, '0')));
        titleWrap.appendChild(el('span', null, pane.label));
        leftHead.appendChild(titleWrap);
        leftHead.appendChild(el('span', { className: 'pane-subtitle' },
          effFair ? 'Relative % change from window start' :
          useMultiY ? 'Independent peer-scaled Y-axes' :
          pane.isStepSeries ? 'Reported period actuals' : 'Weekly close'));
        head.appendChild(leftHead);
        card.appendChild(head);

        if (pane.derivationNote) {
          var noteEl = el('div', {
            style: {
              padding: '6px 14px',
              borderBottom: '1px solid var(--border)',
              background: 'rgba(245, 158, 11, 0.08)',
              fontSize: '11px',
              lineHeight: '1.35',
              color: 'var(--muted)',
            },
          });
          noteEl.appendChild(el('strong', { style: { color: 'var(--text)' } }, "How it's derived: "));
          noteEl.appendChild(document.createTextNode(pane.derivationNote));
          card.appendChild(noteEl);
        }

        var wrap = el('div', { className: 'chart-wrap' });
        card.appendChild(wrap);
        stack.appendChild(card);

        // Compute plotted series per visible peer
        var seriesByTicker = {};
        var guidancePlotByTicker = {};
        var anyPoint = false;
        var globalMin = Infinity;
        var globalMax = -Infinity;
        var domainByTicker = {};

        visPeers.forEach(function (p) {
          var rawArr = pane.rawSeriesByTicker[p.ticker] || [];
          var base = effFair ? findFirstNonNull(rawArr, state.zoomStart, state.zoomEnd) : null;
          var plotted = new Array(sliceLen);
          var pMin = Infinity;
          var pMax = -Infinity;

          for (var i = 0; i < sliceLen; i++) {
            var rv = rawArr[state.zoomStart + i];
            if (typeof rv === 'number' && isFinite(rv)) {
              var pv = effFair ? (base && base !== 0 ? ((rv - base) / Math.abs(base)) * 100 : null) : rv;
              plotted[i] = pv;
              if (pv !== null && isFinite(pv)) {
                anyPoint = true;
                if (pv < pMin) pMin = pv;
                if (pv > pMax) pMax = pv;
                if (pv < globalMin) globalMin = pv;
                if (pv > globalMax) globalMax = pv;
              }
            } else {
              plotted[i] = null;
            }
          }
          seriesByTicker[p.ticker] = plotted;

          // Guidance lines if toggled on
          if (state.showGuidanceOverlay && pane.hasGuidanceSeries && pane.guidanceByTicker[p.ticker]) {
            var gs = pane.guidanceByTicker[p.ticker];
            var gLow = new Array(sliceLen);
            var gMid = new Array(sliceLen);
            var gHigh = new Array(sliceLen);
            for (var j = 0; j < sliceLen; j++) {
              var gi = state.zoomStart + j;
              ['low', 'mid', 'high'].forEach(function (k) {
                var gv = gs[k][gi];
                var dest = k === 'low' ? gLow : k === 'mid' ? gMid : gHigh;
                if (typeof gv === 'number' && isFinite(gv)) {
                  var gpv = effFair ? (base && base !== 0 ? ((gv - base) / Math.abs(base)) * 100 : null) : gv;
                  dest[j] = gpv;
                  if (gpv !== null && isFinite(gpv)) {
                    anyPoint = true;
                    if (gpv < pMin) pMin = gpv;
                    if (gpv > pMax) pMax = gpv;
                    if (gpv < globalMin) globalMin = gpv;
                    if (gpv > globalMax) globalMax = gpv;
                  }
                } else {
                  dest[j] = null;
                }
              });
            }
            guidancePlotByTicker[p.ticker] = { low: gLow, mid: gMid, high: gHigh, markers: gs.markers || {} };
          }
          domainByTicker[p.ticker] = computeNiceDomain(pMin, pMax);
        });

        if (!anyPoint) {
          wrap.appendChild(el('div', { className: 'chart-empty' }, 'No reported data points for ' + pane.shortLabel + ' in the selected peer basket or timeframe.'));
          return;
        }

        var sharedDomain = computeNiceDomain(globalMin, globalMax);
        var svgW = Math.max(300, wrap.clientWidth - 20 || containerWidth - 24);
        var svgH = pane.metric === 'stock_price' ? 260 : 200;
        var multiRightPad = useMultiY && visPeers.length > 1 ? 56 : 20;
        var padL = 56;
        var padR = multiRightPad;
        var padT = 12;
        var padB = 26;
        var plotW = Math.max(120, svgW - padL - padR);
        var plotH = Math.max(90, svgH - padT - padB);

        var xFor = function (localI) {
          if (sliceLen <= 1) return padL;
          return padL + (localI / (sliceLen - 1)) * plotW;
        };
        var yFor = function (val, ticker) {
          var dom = useMultiY ? (domainByTicker[ticker] || sharedDomain) : sharedDomain;
          var span = dom[1] - dom[0] || 1;
          return padT + (1 - (val - dom[0]) / span) * plotH;
        };

        var svg = svgEl('svg', {
          class: 'chart-svg',
          viewBox: '0 0 ' + svgW + ' ' + svgH,
          width: svgW,
          height: svgH,
          role: 'img',
          'aria-label': pane.label + ' line chart',
        });

        // Horizontal Gridlines & Left Y-Axis ticks
        var leftTicker = visPeers[0].ticker;
        var leftDom = useMultiY ? domainByTicker[leftTicker] : sharedDomain;
        var leftAxisColor = useMultiY ? visPeers[0].color : '#64748B';
        var tickSteps = 4;
        for (var t = 0; t <= tickSteps; t++) {
          var frac = t / tickSteps;
          var ty = padT + (1 - frac) * plotH;
          var tv = leftDom[0] + frac * (leftDom[1] - leftDom[0]);
          if (!useMultiY) {
            svg.appendChild(svgEl('line', {
              x1: padL, y1: ty, x2: padL + plotW, y2: ty,
              stroke: '#E2E8F0', 'stroke-dasharray': '3 3', 'stroke-width': 1,
            }));
          }
          svg.appendChild(svgEl('text', {
            x: padL - 8, y: ty + 3.5, 'text-anchor': 'end',
            fill: leftAxisColor, 'font-size': 10.5, 'font-family': 'IBM Plex Mono, monospace',
          }, fmtAxisTick(tv, pane.unit, effFair)));
        }

        // Right Y-Axis ticks when Multi-Y is active with 2+ peers
        if (useMultiY && visPeers.length > 1) {
          var rightPeer = visPeers[1];
          var rightDom = domainByTicker[rightPeer.ticker] || sharedDomain;
          for (var rt = 0; rt <= tickSteps; rt++) {
            var rFrac = rt / tickSteps;
            var rty = padT + (1 - rFrac) * plotH;
            var rtv = rightDom[0] + rFrac * (rightDom[1] - rightDom[0]);
            svg.appendChild(svgEl('text', {
              x: padL + plotW + 8, y: rty + 3.5, 'text-anchor': 'start',
              fill: rightPeer.color, 'font-size': 10.5, 'font-family': 'IBM Plex Mono, monospace',
            }, fmtAxisTick(rtv, pane.unit, false)));
          }
        }

        // X-Axis ticks
        svg.appendChild(svgEl('line', {
          x1: padL, y1: padT + plotH, x2: padL + plotW, y2: padT + plotH,
          stroke: '#CBD5E1', 'stroke-width': 1,
        }));
        var xTickCount = Math.min(7, Math.max(2, Math.floor(plotW / 115)));
        for (var xi = 0; xi < xTickCount; xi++) {
          var lIdx = Math.round((xi / (xTickCount - 1)) * (sliceLen - 1));
          var lx = xFor(lIdx);
          svg.appendChild(svgEl('text', {
            x: lx, y: svgH - 7, 'text-anchor': xi === 0 ? 'start' : xi === xTickCount - 1 ? 'end' : 'middle',
            fill: '#64748B', 'font-size': 10.5, 'font-family': 'IBM Plex Mono, monospace',
          }, fmtShortDate(DATA.timeline.dates[state.zoomStart + lIdx])));
        }

        // 0% Baseline in Fair Comparison mode
        if (effFair && sharedDomain[0] <= 0 && sharedDomain[1] >= 0) {
          var zeroY = yFor(0, leftTicker);
          svg.appendChild(svgEl('line', {
            x1: padL, y1: zeroY, x2: padL + plotW, y2: zeroY,
            stroke: '#94A3B8', 'stroke-dasharray': '4 4', 'stroke-width': 1.25,
          }));
        }

        // Latest Reported Vertical Boundary when forward guidance extends timeline
        var histBoundaryLocal = DATA.timeline.latestHistoricalIndex - state.zoomStart;
        if (state.showGuidanceOverlay && pane.hasGuidanceSeries && histBoundaryLocal > 0 && histBoundaryLocal < sliceLen - 1) {
          var bx = xFor(histBoundaryLocal);
          svg.appendChild(svgEl('line', {
            x1: bx, y1: padT, x2: bx, y2: padT + plotH,
            stroke: '#94A3B8', 'stroke-dasharray': '3 3', 'stroke-width': 1,
          }));
          svg.appendChild(svgEl('text', {
            x: bx + 4, y: padT + 11, fill: '#64748B', 'font-size': 9.5, 'font-family': 'IBM Plex Mono, monospace',
          }, 'Latest Reported'));
        }

        function buildPathD(arr, ticker) {
          var parts = [];
          var penDown = false;
          for (var i = 0; i < arr.length; i++) {
            var v = arr[i];
            if (typeof v === 'number' && isFinite(v)) {
              var x = xFor(i).toFixed(1);
              var y = yFor(v, ticker).toFixed(1);
              parts.push((penDown ? 'L' : 'M') + x + ',' + y);
              penDown = true;
            }
          }
          return parts.join(' ');
        }

        // Draw Peer Series Paths & Reported Dots
        visPeers.forEach(function (p) {
          var arr = seriesByTicker[p.ticker];
          var d = buildPathD(arr, p.ticker);
          var isFocal = state.focalTicker === p.ticker;
          if (d) {
            svg.appendChild(svgEl('path', {
              d: d, fill: 'none', stroke: p.color,
              'stroke-width': isFocal ? 2.3 : 1.7,
              'stroke-linejoin': 'round', 'stroke-linecap': 'round',
            }));
          }
          if (pane.isStepSeries) {
            var dotsMap = pane.actualDotsByTicker[p.ticker] || {};
            for (var i = 0; i < sliceLen; i++) {
              var gIdx = state.zoomStart + i;
              if (dotsMap[gIdx] && typeof arr[i] === 'number' && isFinite(arr[i])) {
                svg.appendChild(svgEl('circle', {
                  cx: xFor(i), cy: yFor(arr[i], p.ticker),
                  r: isFocal ? 3.5 : 2.8, fill: p.color, stroke: '#FFFFFF', 'stroke-width': 1.3,
                }));
              }
            }
          }
        });

        // Draw Guidance Overlay Dashed Lines & Clickable Markers
        if (state.showGuidanceOverlay && pane.hasGuidanceSeries) {
          visPeers.forEach(function (p) {
            var gp = guidancePlotByTicker[p.ticker];
            if (!gp) return;
            var dHigh = buildPathD(gp.high, p.ticker);
            var dLow = buildPathD(gp.low, p.ticker);
            var dMid = buildPathD(gp.mid, p.ticker);
            if (dHigh) svg.appendChild(svgEl('path', { d: dHigh, fill: 'none', stroke: p.color, 'stroke-opacity': 0.6, 'stroke-width': 1.25, 'stroke-dasharray': '3 3' }));
            if (dLow) svg.appendChild(svgEl('path', { d: dLow, fill: 'none', stroke: p.color, 'stroke-opacity': 0.6, 'stroke-width': 1.25, 'stroke-dasharray': '2 4' }));
            if (dMid) svg.appendChild(svgEl('path', { d: dMid, fill: 'none', stroke: p.color, 'stroke-opacity': 0.95, 'stroke-width': 1.9, 'stroke-dasharray': '6 3' }));

            Object.keys(gp.markers).forEach(function (gIdxStr) {
              var gIdx = parseInt(gIdxStr, 10);
              var lIdx = gIdx - state.zoomStart;
              if (lIdx < 0 || lIdx >= sliceLen) return;
              var midVal = gp.mid[lIdx];
              if (typeof midVal !== 'number' || !isFinite(midVal)) return;
              var marker = gp.markers[gIdx];
              var strokeColor = marker.isHistorical
                ? (marker.verdict === 'beat' ? '#15803D' : marker.verdict === 'missed' ? '#DC2626' : '#1D4ED8')
                : p.color;
              var dot = svgEl('circle', {
                cx: xFor(lIdx), cy: yFor(midVal, p.ticker), r: 5,
                fill: marker.isHistorical ? p.color : '#FFFFFF',
                stroke: strokeColor, 'stroke-width': 2,
                style: 'cursor:pointer',
              });
              dot.addEventListener('click', function (ev) {
                ev.stopPropagation();
                openTrailDrawer(marker.ticker, marker.entryId);
              });
              svg.appendChild(dot);
            });
          });
        }

        // Crosshair overlay line + active dots group
        var crosshairLine = svgEl('line', {
          x1: 0, y1: padT, x2: 0, y2: padT + plotH,
          stroke: '#94A3B8', 'stroke-width': 1, 'stroke-dasharray': '3 3',
          style: 'display:none; pointer-events:none;',
        });
        svg.appendChild(crosshairLine);
        var hoverDotsG = svgEl('g', { style: 'pointer-events:none;' });
        svg.appendChild(hoverDotsG);

        crosshairUpdaters.push(function (localI) {
          clear(hoverDotsG);
          if (localI === null || localI < 0 || localI >= sliceLen) {
            crosshairLine.style.display = 'none';
            return;
          }
          var cx = xFor(localI);
          crosshairLine.setAttribute('x1', cx);
          crosshairLine.setAttribute('x2', cx);
          crosshairLine.style.display = '';
          visPeers.forEach(function (p) {
            var v = seriesByTicker[p.ticker][localI];
            if (typeof v === 'number' && isFinite(v)) {
              hoverDotsG.appendChild(svgEl('circle', {
                cx: cx, cy: yFor(v, p.ticker), r: 4.5,
                fill: p.color, stroke: '#FFFFFF', 'stroke-width': 1.8,
              }));
            }
          });
        });

        // Transparent interactive hover capture rect
        var hitRect = svgEl('rect', {
          x: padL, y: padT, width: plotW, height: plotH,
          fill: 'transparent', style: 'cursor:crosshair;',
        });
        hitRect.addEventListener('mousemove', function (ev) {
          var rect = svg.getBoundingClientRect();
          var relX = ((ev.clientX - rect.left) / (rect.width || 1)) * svgW;
          var norm = Math.max(0, Math.min(1, (relX - padL) / plotW));
          var lIdx = Math.round(norm * (sliceLen - 1));
          setSyncedHover(lIdx, ev.clientX, ev.clientY, pane);
        });
        hitRect.addEventListener('mouseleave', function () {
          setSyncedHover(null, 0, 0, null);
        });
        svg.appendChild(hitRect);

        wrap.appendChild(svg);
      });
    }

    // Section 2: Side-by-Side Peer Matrix & Radar
    function renderPeerMatrixAndRadar() {
      var wrap = document.getElementById('matrix-table-wrap');
      clear(wrap);
      var tbl = el('table', { className: 'data-table' });
      var thead = el('thead');
      var hr = el('tr');
      ['Company', 'Mkt Cap', 'CMP (₹)', 'P/E', 'TTM Sales', 'TTM OPM', 'TTM PAT', 'ROCE / ROE'].forEach(function (col) {
        hr.appendChild(el('th', null, col));
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      var tbody = el('tbody');
      DATA.peers.forEach(function (p) {
        var tr = el('tr', {
          className: 'clickable' + (state.focalTicker === p.ticker ? ' is-focal' : ''),
          onClick: function () {
            state.focalTicker = p.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });
        var tdName = el('td');
        var nameWrap = el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } });
        nameWrap.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color } }));
        nameWrap.appendChild(el('span', { className: 'mono', style: { fontWeight: '700', color: 'var(--text)' } }, p.ticker));
        nameWrap.appendChild(el('span', { style: { color: 'var(--text-muted)', fontSize: '12px', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis' } }, p.companyName));
        tdName.appendChild(nameWrap);
        tr.appendChild(tdName);
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(p.marketCapCr, 0)));
        tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '700', color: 'var(--text)' } }, fmtPrice(p.currentPrice, 1)));
        tr.appendChild(el('td', { className: 'mono' }, fmtMult(p.stockPE)));
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(p.ttmSales, 0)));
        tr.appendChild(el('td', { className: 'mono' }, fmtPct(p.ttmOpm, 1, false)));
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(p.ttmPat, 0)));
        var rr = (p.rocePct !== null ? Math.round(p.rocePct) + '%' : '—') + ' / ' + (p.roePct !== null ? Math.round(p.roePct) + '%' : '—');
        tr.appendChild(el('td', { className: 'mono' }, rr));
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);

      // Radar Legend
      var rLegend = document.getElementById('radar-legend');
      clear(rLegend);
      DATA.peers.forEach(function (p) {
        var isF = state.focalTicker === p.ticker;
        var btn = el('button', {
          type: 'button',
          className: 'toggle-btn' + (isF ? ' active-soft' : ''),
          style: { height: '26px', padding: '0 8px', fontSize: '11px' },
          onClick: function () {
            state.focalTicker = p.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });
        btn.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color, width: '8px', height: '8px' } }));
        btn.appendChild(el('span', { className: 'mono' }, p.ticker));
        rLegend.appendChild(btn);
      });

      // Radar SVG (4-axis normalized 0-100)
      var rWrap = document.getElementById('radar-svg-wrap');
      clear(rWrap);
      var axes = (DATA.radar && DATA.radar.axes) || [];
      if (axes.length === 4 && DATA.radar.hasAnyMetricData) {
        var svgW = 340;
        var svgH = 270;
        var cx = svgW / 2;
        var cy = svgH / 2;
        var maxR = 84;
        var angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI]; // Top, Right, Bottom, Left
        var svg = svgEl('svg', { viewBox: '0 0 ' + svgW + ' ' + svgH, width: svgW, height: svgH, class: 'chart-svg', style: 'max-width:340px;' });

        // Rings (25, 50, 75, 100)
        [25, 50, 75, 100].forEach(function (pct) {
          var r = (pct / 100) * maxR;
          var pts = angles.map(function (a) { return (cx + Math.cos(a) * r).toFixed(1) + ',' + (cy + Math.sin(a) * r).toFixed(1); }).join(' ');
          svg.appendChild(svgEl('polygon', { points: pts, fill: 'none', stroke: '#E2E8F0', 'stroke-width': 1 }));
          svg.appendChild(svgEl('text', {
            x: cx + r * 0.72 + 4, y: cy - r * 0.72 + 4,
            fill: '#94A3B8', 'font-size': 9, 'font-family': 'IBM Plex Mono, monospace',
          }, String(pct)));
        });

        // Axis spokes & labels
        axes.forEach(function (axis, idx) {
          var a = angles[idx];
          var x2 = cx + Math.cos(a) * maxR;
          var y2 = cy + Math.sin(a) * maxR;
          svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: x2, y2: y2, stroke: '#E2E8F0', 'stroke-width': 1 }));
          var lx = cx + Math.cos(a) * (maxR + 18);
          var ly = cy + Math.sin(a) * (maxR + 16);
          var anchor = idx === 1 ? 'start' : idx === 3 ? 'end' : 'middle';
          var dy = idx === 0 ? -2 : idx === 2 ? 9 : 4;
          var lbl = svgEl('text', {
            x: lx, y: ly + dy, 'text-anchor': anchor,
            fill: '#334155', 'font-size': 11, 'font-weight': '600',
            style: 'cursor:pointer;',
          }, axis.shortLabel);
          lbl.addEventListener('mousemove', function (ev) {
            showRadarAxisTooltip(axis, ev.clientX, ev.clientY);
          });
          lbl.addEventListener('mouseleave', hideTooltip);
          svg.appendChild(lbl);
        });

        // Peer polygons
        DATA.peers.forEach(function (p) {
          var isF = state.focalTicker === p.ticker;
          var pts = axes.map(function (axis, idx) {
            var scoreMap = axis.scoresByTicker || axis.scoreByTicker || {};
            var score = scoreMap[p.ticker];
            var r = (typeof score === 'number' && isFinite(score) ? score / 100 : 0) * maxR;
            return (cx + Math.cos(angles[idx]) * r).toFixed(1) + ',' + (cy + Math.sin(angles[idx]) * r).toFixed(1);
          }).join(' ');
          var poly = svgEl('polygon', {
            points: pts,
            fill: p.color,
            'fill-opacity': isF ? 0.22 : 0.07,
            stroke: p.color,
            'stroke-width': isF ? 2.4 : 1.5,
          });
          svg.appendChild(poly);
        });

        // Interactive hover hit targets on each axis vertex
        axes.forEach(function (axis, idx) {
          var a = angles[idx];
          var hit = svgEl('circle', {
            cx: cx + Math.cos(a) * (maxR * 0.6),
            cy: cy + Math.sin(a) * (maxR * 0.6),
            r: 28, fill: 'transparent', style: 'cursor:pointer;',
          });
          hit.addEventListener('mousemove', function (ev) { showRadarAxisTooltip(axis, ev.clientX, ev.clientY); });
          hit.addEventListener('mouseleave', hideTooltip);
          svg.appendChild(hit);
        });

        rWrap.appendChild(svg);
      } else {
        rWrap.appendChild(el('div', { className: 'chart-empty' }, 'Insufficient metrics to plot peer radar.'));
      }

      // 4-Axis Leader Footer
      var leaders = document.getElementById('radar-leaders');
      clear(leaders);
      axes.forEach(function (axis) {
        var isGrowth = axis.axisKey === 'revenue_growth' || axis.axisKey === 'eps_growth';
        var bestT = null;
        var bestV = null;
        DATA.peers.forEach(function (p) {
          var v = axis.rawByTicker[p.ticker];
          if (typeof v === 'number' && isFinite(v) && (bestV === null || v > bestV)) {
            bestV = v; bestT = p.ticker;
          }
        });
        var row = el('div', { className: 'radar-leader-row' });
        row.appendChild(el('span', { style: { color: 'var(--text-muted)' } }, axis.shortLabel));
        var valWrap = el('span', { className: 'mono', style: { color: 'var(--text)' } });
        if (bestT !== null && bestV !== null) {
          valWrap.appendChild(el('span', { style: { color: 'var(--text-muted)', marginRight: '5px' } }, bestT));
          valWrap.appendChild(el('strong', null, fmtPct(bestV, 1, isGrowth)));
        } else {
          valWrap.textContent = '—';
        }
        row.appendChild(valWrap);
        leaders.appendChild(row);
      });
    }

    function showRadarAxisTooltip(axis, clientX, clientY) {
      var isGrowth = axis.axisKey === 'revenue_growth' || axis.axisKey === 'eps_growth';
      showTooltip(clientX, clientY, function (box) {
        var head = el('div', { className: 'tt-head' });
        head.appendChild(el('span', null, axis.axisLabel || axis.shortLabel));
        head.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)' } }, '0–100'));
        box.appendChild(head);
        DATA.peers.forEach(function (p) {
          var raw = axis.rawByTicker[p.ticker];
          var scoreMap = axis.scoresByTicker || axis.scoreByTicker || {};
          var score = scoreMap[p.ticker];
          var row = el('div', { className: 'tt-row' });
          var left = el('span', { className: 'tt-left' });
          left.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color } }));
          left.appendChild(el('span', { className: 'mono' }, p.ticker));
          var right = el('span', { className: 'tt-val' },
            (typeof raw === 'number' ? fmtPct(raw, 1, isGrowth) : '—') +
            ' (' + (typeof score === 'number' ? Math.round(score) + '/100' : '—') + ')');
          row.appendChild(left);
          row.appendChild(right);
          box.appendChild(row);
        });
      });
    }

    // Section 3: Management Guidance (Read-Only)
    function fmtGuidanceUnitVal(v, metric, valueType) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      if (valueType === 'growth_pct') return fmtPct(v, 1, true);
      if (valueType === 'days' || metric === 'inventory_days') return fmtInrNum(v, 0) + 'd';
      if (valueType === 'margin_pct' || metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') return fmtPct(v, 1, false);
      if (valueType === 'eps_inr' || metric === 'eps') return fmtPrice(v, 1);
      return fmtCr(v, 0);
    }

    function renderGuidanceSection() {
      var cardsWrap = document.getElementById('guidance-peer-cards');
      clear(cardsWrap);
      DATA.peers.forEach(function (p) {
        var pg = DATA.guidanceByTicker[p.ticker];
        var isSel = state.focalTicker === p.ticker;
        var btn = el('button', {
          type: 'button',
          className: 'peer-card-btn' + (isSel ? ' selected' : ''),
          onClick: function () {
            state.focalTicker = p.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });
        var top = el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } });
        var left = el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } });
        left.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color } }));
        left.appendChild(el('span', { className: 'mono', style: { fontWeight: '700', fontSize: '12.5px' } }, p.ticker));
        top.appendChild(left);
        var tier = pg && pg.heatmap ? pg.heatmap.reliabilityTier : 'Unrated';
        top.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)' } },
          tier === 'Unrated' ? 'No 4Q Data' : tier + ' (' + pg.heatmap.withinOrBeatPct + '%)'));
        btn.appendChild(top);
        btn.appendChild(el('div', { style: { fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, p.companyName));
        cardsWrap.appendChild(btn);
      });

      var wb = document.getElementById('guidance-workbench');
      clear(wb);
      var activePeer = peerByTicker[state.focalTicker] || DATA.peers[0];
      var pg = DATA.guidanceByTicker[activePeer.ticker];
      if (!pg) return;

      // Top Credibility Strip (Read-Only)
      var topStrip = el('div', { className: 'card-header' });
      var metaLeft = el('div');
      var h3 = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '8px' } });
      h3.appendChild(el('strong', { style: { fontSize: '15px' } }, pg.companyName));
      h3.appendChild(el('span', { className: 'mono', style: { fontSize: '12px', color: 'var(--text-muted)' } }, pg.ticker));
      if (pg.horizonLabel) h3.appendChild(el('span', { style: { fontSize: '12px', color: 'var(--text-muted)' } }, '· Horizon ' + pg.horizonLabel));
      metaLeft.appendChild(h3);
      var cred = pg.credibility;
      var metCount = (cred ? cred.beatCount + cred.inRangeCount : 0);
      var evalCount = (cred ? cred.evaluatedCount : 0);
      metaLeft.appendChild(el('div', { style: { fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' } },
        'Style: ' + (cred ? cred.managementStyle : 'Unrated') +
        ' · Past Delivery: ' + (evalCount > 0 ? metCount + '/' + evalCount + ' Met or Beat' : 'Not evaluated yet') +
        ' · Entries: ' + pg.entries.length));
      topStrip.appendChild(metaLeft);
      wb.appendChild(topStrip);

      // 4-Quarter Reliability Heatmap (Read-Only)
      var hmSection = el('div', { style: { padding: '16px', borderBottom: '1px solid var(--border)' } });
      hmSection.appendChild(el('div', { style: { fontSize: '13.5px', fontWeight: '700', marginBottom: '10px' } },
        '4-Quarter Guidance Reliability Heatmap — ' + pg.ticker));
      var hmScroll = el('div', { className: 'table-scroll' });
      var hmGrid = el('div', { className: 'heatmap-grid', style: { minWidth: '720px' } });
      hmGrid.appendChild(el('div', { style: { fontSize: '11.5px', fontWeight: '600', color: 'var(--text-muted)' } }, 'Metric'));
      pg.heatmap.quarters.forEach(function (q) {
        hmGrid.appendChild(el('div', { className: 'mono', style: { fontSize: '11.5px', fontWeight: '700', color: 'var(--text-secondary)' } }, q.quarterLabel));
      });
      hmGrid.appendChild(el('div', { style: { fontSize: '11.5px', fontWeight: '600', color: 'var(--text-muted)', textAlign: 'right' } }, '4Q Hit Rate'));

      pg.heatmap.rows.forEach(function (row) {
        hmGrid.appendChild(el('div', { style: { fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' } }, row.label));
        row.cells.forEach(function (cell) {
          var isEval = cell.status !== 'untracked' && cell.entryId;
          var cls = 'hm-cell' + (isEval ? ' clickable ' + cell.status : '');
          var box = el('div', {
            className: cls,
            onClick: isEval ? function () { openTrailDrawer(pg.ticker, cell.entryId); } : undefined,
          });
          if (isEval && cell.resolvedRange) {
            var topLine = el('div', { style: { display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '11px' } });
            var verdictLabel = cell.status === 'beat' ? 'Beat' : cell.status === 'missed' ? 'Missed' : 'In Range';
            if (cell.guidanceBasis === 'estimated') verdictLabel += ' · Est.';
            topLine.appendChild(el('span', null, verdictLabel));
            topLine.appendChild(el('span', { className: 'mono' }, fmtPct(cell.variancePct, 1, true)));
            box.appendChild(topLine);
            box.appendChild(el('div', { className: 'mono', style: { fontSize: '10.5px', marginTop: '3px', opacity: '0.88' } },
              'Act ' + fmtGuidanceUnitVal(cell.actual, row.metric) + ' / ' +
              fmtGuidanceUnitVal(cell.resolvedRange.low, row.metric) + '–' +
              fmtGuidanceUnitVal(cell.resolvedRange.high, row.metric)));
          } else {
            box.appendChild(el('span', { style: { textAlign: 'center', color: '#94A3B8' } }, '—'));
          }
          hmGrid.appendChild(box);
        });
        var hitPct = row.evaluatedCount > 0 ? Math.round(((row.inRangeCount + row.beatCount) / row.evaluatedCount) * 100) : null;
        var hitText = row.evaluatedCount > 0 ? (row.inRangeCount + row.beatCount) + '/' + row.evaluatedCount + ' (' + hitPct + '%)' : '—';
        hmGrid.appendChild(el('div', { className: 'mono', style: { fontSize: '12px', fontWeight: '700', textAlign: 'right', color: row.evaluatedCount > 0 ? 'var(--emerald)' : '#94A3B8' } }, hitText));
      });
      hmScroll.appendChild(hmGrid);
      hmSection.appendChild(hmScroll);
      wb.appendChild(hmSection);

      // 4-Quarter Guidance Drift Trend Chart (Interactive Metric Toggles + SVG Line Chart)
      var driftSec = el('div', { style: { padding: '16px', borderBottom: '1px solid var(--border)' }, 'data-testid': 'snap-drift-section' });
      var driftHead = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' } });
      var dTitleWrap = el('div');
      var dTitle = el('div', { style: { fontSize: '13.5px', fontWeight: '700' } }, 'Guidance Drift Trend — ' + pg.ticker + ' (Last 4 Quarters)');
      if (pg.drift.overallAvgDriftPct !== null) {
        dTitle.appendChild(el('span', { className: 'mono', style: { fontSize: '12px', fontWeight: '600', marginLeft: '8px', color: pg.drift.overallAvgDriftPct > 0 ? 'var(--emerald)' : pg.drift.overallAvgDriftPct < 0 ? 'var(--red)' : 'var(--text-muted)' } },
          '· Avg Delta: ' + fmtPct(pg.drift.overallAvgDriftPct, 1, true)));
      }
      dTitleWrap.appendChild(dTitle);
      dTitleWrap.appendChild(el('div', { style: { fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' } },
        'Percentage delta between reported actuals and management midpoint · Above 0% = beat (conservative), below 0% = miss'));
      driftHead.appendChild(dTitleWrap);

      var toggleGroup = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } });
      var activeDriftMetrics = (pg.drift && Array.isArray(pg.drift.activeMetrics) && pg.drift.activeMetrics.length > 0)
        ? pg.drift.activeMetrics
        : ['sales', 'opm', 'net_profit', 'eps'];
      activeDriftMetrics.forEach(function (m) {
        var s = pg.drift.summaries[m];
        if (!s) return;
        var isOn = state.driftVisible.has(m);
        var btn = el('button', {
          type: 'button',
          className: 'toggle-btn' + (isOn ? ' active-dark' : ''),
          style: { height: '28px', padding: '0 10px', fontSize: '11.5px' },
          'data-testid': 'snap-drift-toggle-' + m,
          'aria-pressed': String(isOn),
          onClick: function () {
            if (state.driftVisible.has(m)) {
              if (state.driftVisible.size <= 1) return;
              state.driftVisible.delete(m);
            } else {
              state.driftVisible.add(m);
            }
            renderGuidanceSection();
          },
        });
        btn.appendChild(el('span', { className: 'swatch', style: { backgroundColor: s.color, width: '8px', height: '8px' } }));
        btn.appendChild(el('span', null, s.shortLabel));
        if (s.avgDriftPct !== null) {
          btn.appendChild(el('span', { className: 'mono', style: { fontSize: '10.5px', opacity: '0.85' } }, fmtPct(s.avgDriftPct, 1, true)));
        }
        toggleGroup.appendChild(btn);
      });
      driftHead.appendChild(toggleGroup);
      driftSec.appendChild(driftHead);

      if (pg.drift.totalEvaluatedPoints > 0) {
        var driftWrap = el('div', { style: { width: '100%' }, 'data-testid': 'snap-drift-chart' });
        driftSec.appendChild(driftWrap);
        renderDriftSvg(driftWrap, pg.drift);
      } else {
        driftSec.appendChild(el('div', {
          style: { padding: '20px', textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)', background: '#F8FAFC', border: '1px dashed var(--border-strong)', borderRadius: '6px' },
        }, 'No quarterly guidance midpoints were recorded for ' + pg.ticker + ' in this snapshot.'));
      }
      wb.appendChild(driftSec);

      // Read-Only Guidance Tabs (Ranges | Unit Drivers | Q1->Q4 Revision Matrix)
      var gTabs = el('div', { className: 'tab-bar' });
      [
        { id: 'ranges', label: 'Ranges & Promise vs. Delivery (' + pg.entries.length + ')' },
        { id: 'drivers', label: 'Unit Drivers & Attribution (' + pg.drivers.length + ')' },
        { id: 'revisions', label: 'Q1→Q4 Revision Trail Matrix' },
      ].forEach(function (t) {
        gTabs.appendChild(el('button', {
          type: 'button',
          className: 'tab-btn' + (state.guidanceTab === t.id ? ' active' : ''),
          onClick: function () { state.guidanceTab = t.id; renderGuidanceSection(); },
        }, t.label));
      });
      wb.appendChild(gTabs);

      var tabContent = el('div', { className: 'table-scroll' });
      if (state.guidanceTab === 'ranges') {
        if (pg.entries.length === 0) {
          tabContent.appendChild(el('div', { className: 'chart-empty' }, 'No structured guidance ranges recorded for ' + pg.ticker + ' in this snapshot.'));
        } else {
          var rt = el('table', { className: 'data-table' });
          var rth = el('thead');
          var rhr = el('tr');
          ['Period', 'Parameter', 'Phrasing', 'Low / Mid / High', 'Actual', 'Verdict', 'Trail'].forEach(function (c) { rhr.appendChild(el('th', null, c)); });
          rth.appendChild(rhr);
          rt.appendChild(rth);
          var rtb = el('tbody');
          pg.entries.forEach(function (entry) {
            var tr = el('tr');
            var latestRev = (entry.revisions && entry.revisions.length > 0) ? entry.revisions[entry.revisions.length - 1] : null;
            tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '600', color: 'var(--text)' } }, entry.periodLabel + ' (' + entry.frequency + ')'));
            var tdParam = el('td');
            tdParam.appendChild(el('div', { style: { fontWeight: '600', color: 'var(--text)' } }, fmtGuidanceMetricLabel(entry.metric)));
            tdParam.appendChild(el('div', { style: { fontSize: '11px', color: entry.guidanceBasis === 'estimated' ? '#B45309' : 'var(--text-muted)' } },
              entry.guidanceBasis === 'estimated' ? 'Estimated' : 'Direct'));
            tr.appendChild(tdParam);
            var tdPhrase = el('td', { style: { color: 'var(--text-muted)', maxWidth: '280px' } });
            tdPhrase.appendChild(el('div', null, entry.currentRange.rawPhrase || '—'));
            if (entry.derivationBasis) {
              tdPhrase.appendChild(el('div', { style: { fontSize: '11px', color: '#B45309', marginTop: '2px' } }, 'Basis: ' + entry.derivationBasis));
            }
            if (latestRev) {
              tdPhrase.appendChild(el('div', { style: { fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' } },
                fmtSpeakerText(latestRev) + ' · ' + fmtGuidanceSourceLabel(latestRev.sourceType)));
            }
            tr.appendChild(tdPhrase);
            tr.appendChild(el('td', { className: 'mono' },
              fmtGuidanceUnitVal(entry.currentRange.low, entry.metric, entry.valueType) + ' / ' +
              fmtGuidanceUnitVal(entry.currentRange.mid, entry.metric, entry.valueType) + ' / ' +
              fmtGuidanceUnitVal(entry.currentRange.high, entry.metric, entry.valueType)));
            tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '600', color: 'var(--text)' } },
              entry.evaluatedActual !== null ? fmtGuidanceUnitVal(entry.evaluatedActual, entry.metric) : '—'));
            var vCls = entry.evaluatedVerdict === 'beat' ? 'text-pos' : entry.evaluatedVerdict === 'missed' ? 'text-neg' : 'text-blue';
            var vText = entry.evaluatedVerdict === 'beat' ? 'Beat' : entry.evaluatedVerdict === 'missed' ? 'Missed' : entry.evaluatedVerdict === 'in_range' ? 'In-Range' : 'Forward';
            if (entry.evaluatedVariancePct !== null) vText += ' (' + fmtPct(entry.evaluatedVariancePct, 1, true) + ')';
            tr.appendChild(el('td', { className: 'mono ' + vCls, style: { fontWeight: '700' } }, vText));
            var tdAct = el('td');
            tdAct.appendChild(el('button', {
              type: 'button',
              className: 'toggle-btn',
              style: { height: '26px', padding: '0 9px', fontSize: '11px' },
              onClick: function () { openTrailDrawer(pg.ticker, entry.id); },
            }, 'Trail (' + entry.revisions.length + ')'));
            tr.appendChild(tdAct);
            rtb.appendChild(tr);
          });
          rt.appendChild(rtb);
          tabContent.appendChild(rt);
        }
      } else if (state.guidanceTab === 'drivers') {
        if (pg.drivers.length === 0) {
          tabContent.appendChild(el('div', { className: 'chart-empty' }, 'No unit drivers recorded for ' + pg.ticker + ' in this snapshot.'));
        } else {
          var dt = el('table', { className: 'data-table' });
          var dth = el('thead');
          var dhr = el('tr');
          ['Driver', 'Guided Range', 'Metrics', 'Source'].forEach(function (c) { dhr.appendChild(el('th', null, c)); });
          dth.appendChild(dhr);
          dt.appendChild(dth);
          var dtb = el('tbody');
          pg.drivers.forEach(function (drv) {
            var tr = el('tr');
            tr.appendChild(el('td', { style: { fontWeight: '600', color: 'var(--text)' } }, drv.driverName));
            tr.appendChild(el('td', { className: 'mono' }, drv.guidedRangeText));
            tr.appendChild(el('td', null, (drv.targetMetrics || []).join(', ')));
            var tdSrc = el('td');
            var cleanU = safeUrl(drv.sourceUrl);
            if (cleanU) {
              tdSrc.appendChild(el('a', { href: cleanU, target: '_blank', rel: 'noopener noreferrer', className: 'ext-link' }, drv.sourceTitle || drv.sourceDate));
            } else {
              tdSrc.textContent = (drv.speaker ? drv.speaker + ' · ' : '') + (drv.sourceTitle || drv.sourceDate || '—');
            }
            tr.appendChild(tdSrc);
            dtb.appendChild(tr);
          });
          dt.appendChild(dtb);
          tabContent.appendChild(dt);
        }
      } else {
        if (pg.revisionMatrixColumns.length === 0) {
          tabContent.appendChild(el('div', { className: 'chart-empty' }, 'No Q1→Q4 revision history recorded for ' + pg.ticker + '.'));
        } else {
          var mt = el('table', { className: 'data-table' });
          var mth = el('thead');
          var mhr = el('tr');
          mhr.appendChild(el('th', null, 'Target'));
          pg.revisionMatrixColumns.forEach(function (c) { mhr.appendChild(el('th', null, c)); });
          mth.appendChild(mhr);
          mt.appendChild(mth);
          var mtb = el('tbody');
          pg.entries.forEach(function (entry) {
            var tr = el('tr');
            tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '600', color: 'var(--text)' } }, entry.periodLabel + ' · ' + entry.metric.toUpperCase()));
            pg.revisionMatrixColumns.forEach(function (col) {
              var rev = (entry.revisions || []).find(function (r) { return r.asOfQuarter === col; });
              tr.appendChild(el('td', { className: 'mono' }, rev ? (rev.low + '–' + rev.high + ' (' + rev.direction + ')') : '—'));
            });
            mtb.appendChild(tr);
          });
          mt.appendChild(mtb);
          tabContent.appendChild(mt);
        }
      }
      wb.appendChild(tabContent);
    }

    function renderDriftSvg(container, drift) {
      clear(container);
      var activeVals = [];
      drift.points.forEach(function (pt) {
        ORDERED_DRIFT_METRICS.forEach(function (m) {
          if (!state.driftVisible.has(m)) return;
          var v = pt[m];
          if (typeof v === 'number' && isFinite(v)) activeVals.push(v);
        });
      });
      var maxAbs = activeVals.reduce(function (acc, v) { return Math.max(acc, Math.abs(v)); }, 0);
      var yBound = Math.max(10, Math.ceil((maxAbs * 1.2) / 10) * 10);
      var yTicks = [-yBound, -yBound / 2, 0, yBound / 2, yBound];

      var svgW = Math.max(320, container.clientWidth || 1050);
      var svgH = 220;
      var padL = 52;
      var padR = 32;
      var padT = 14;
      var padB = 28;
      var plotW = Math.max(120, svgW - padL - padR);
      var plotH = Math.max(90, svgH - padT - padB);
      var n = drift.points.length;

      var xFor = function (i) {
        if (n <= 1) return padL + plotW / 2;
        return padL + 16 + (i / (n - 1)) * (plotW - 32);
      };
      var yFor = function (v) {
        return padT + (1 - (v + yBound) / (2 * yBound)) * plotH;
      };

      var svg = svgEl('svg', { viewBox: '0 0 ' + svgW + ' ' + svgH, width: svgW, height: svgH, class: 'chart-svg' });

      yTicks.forEach(function (tv) {
        var ty = yFor(tv);
        svg.appendChild(svgEl('line', {
          x1: padL, y1: ty, x2: padL + plotW, y2: ty,
          stroke: tv === 0 ? '#64748B' : '#E2E8F0',
          'stroke-dasharray': tv === 0 ? '4 4' : '3 3',
          'stroke-width': tv === 0 ? 1.5 : 1,
        }));
        svg.appendChild(svgEl('text', {
          x: padL - 8, y: ty + 3.5, 'text-anchor': 'end',
          fill: '#64748B', 'font-size': 10.5, 'font-family': 'IBM Plex Mono, monospace',
        }, (tv > 0 ? '+' : '') + tv + '%'));
      });

      drift.points.forEach(function (pt, idx) {
        svg.appendChild(svgEl('text', {
          x: xFor(idx), y: svgH - 7, 'text-anchor': 'middle',
          fill: '#475569', 'font-size': 11, 'font-family': 'IBM Plex Mono, monospace',
        }, pt.shortLabel));
      });

      var activeMetrics = (drift && Array.isArray(drift.activeMetrics) && drift.activeMetrics.length > 0)
        ? drift.activeMetrics
        : ORDERED_DRIFT_METRICS;
      activeMetrics.forEach(function (m) {
        if (!state.driftVisible.has(m)) return;
        var summary = drift.summaries[m];
        if (!summary) return;
        var dParts = [];
        var pen = false;
        drift.points.forEach(function (pt, idx) {
          var v = pt[m];
          if (typeof v === 'number' && isFinite(v)) {
            dParts.push((pen ? 'L' : 'M') + xFor(idx).toFixed(1) + ',' + yFor(v).toFixed(1));
            pen = true;
          }
        });
        if (dParts.length > 0) {
          svg.appendChild(svgEl('path', {
            d: dParts.join(' '), fill: 'none', stroke: summary.color, 'stroke-width': 2.2,
          }));
        }
        drift.points.forEach(function (pt, idx) {
          var v = pt[m];
          if (typeof v !== 'number' || !isFinite(v)) return;
          var dot = svgEl('circle', {
            cx: xFor(idx), cy: yFor(v), r: 4.5,
            fill: '#FFFFFF', stroke: summary.color, 'stroke-width': 2,
            style: 'cursor:pointer;',
          });
          dot.addEventListener('mousemove', function (ev) {
            showTooltip(ev.clientX, ev.clientY, function (box) {
              var head = el('div', { className: 'tt-head' });
              head.appendChild(el('span', null, pt.quarterLabel));
              head.appendChild(el('span', { style: { fontSize: '11px', color: 'var(--text-muted)', fontWeight: '500' } }, 'Actual vs. Midpoint'));
              box.appendChild(head);
              activeMetrics.forEach(function (mm) {
                if (!state.driftVisible.has(mm)) return;
                var det = pt.details && pt.details[mm];
                if (!det) return;
                var sm = drift.summaries[mm];
                if (!sm) return;
                var lowerBetter = !!LOWER_BETTER_METRICS[mm];
                var favorable = lowerBetter ? det.driftPct < 0 : det.driftPct > 0;
                var unfavorable = lowerBetter ? det.driftPct > 0 : det.driftPct < 0;
                var row = el('div', { className: 'tt-row' });
                var l = el('span', { className: 'tt-left' });
                l.appendChild(el('span', { className: 'swatch', style: { backgroundColor: sm.color } }));
                l.appendChild(el('span', null, sm.shortLabel + (det.guidanceBasis === 'estimated' ? ' · Est.' : '')));
                var r = el('span', { className: 'tt-val ' + (favorable ? 'text-pos' : unfavorable ? 'text-neg' : '') }, fmtPct(det.driftPct, 1, true));
                row.appendChild(l); row.appendChild(r);
                box.appendChild(row);
                box.appendChild(el('div', { className: 'tt-sub' },
                  'Mid: ' + fmtGuidanceUnitVal(det.guidedMid, mm) + ' · Act: ' + fmtGuidanceUnitVal(det.actual, mm)));
              });
            });
          });
          dot.addEventListener('mouseleave', hideTooltip);
          svg.appendChild(dot);
        });
      });

      container.appendChild(svg);
    }

    // Section 4: Screener-Style Financial Statements (Read-Only)
    function renderFinancials() {
      var peerTabs = document.getElementById('fin-peer-tabs');
      clear(peerTabs);
      DATA.peers.forEach(function (p) {
        var btn = el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(state.focalTicker === p.ticker),
          className: 'seg-btn' + (state.focalTicker === p.ticker ? ' active' : ''),
          onClick: function () {
            state.focalTicker = p.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });
        btn.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color, width: '8px', height: '8px', marginRight: '6px' } }));
        btn.appendChild(el('span', { className: 'mono' }, p.ticker));
        peerTabs.appendChild(btn);
      });

      var card = document.getElementById('fin-card');
      clear(card);
      var active = DATA.financialsByTicker[state.focalTicker] || DATA.financialsByTicker[DATA.peers[0].ticker];
      if (!active) return;

      // Company Header + Top Ratios
      var head = el('div', { className: 'card-header' });
      var left = el('div');
      left.appendChild(el('strong', { style: { fontSize: '15px' } }, active.companyName));
      left.appendChild(el('span', { style: { fontSize: '12px', color: 'var(--text-muted)', marginLeft: '8px' } }, '· ' + active.sourceType));
      head.appendChild(left);
      var cleanScreener = safeUrl(active.screenerUrl);
      if (cleanScreener) {
        head.appendChild(el('a', { href: cleanScreener, target: '_blank', rel: 'noopener noreferrer', className: 'ext-link', style: { fontSize: '12px' } }, 'View source on Screener.in ↗'));
      }
      card.appendChild(head);

      var rStrip = el('div', { className: 'ratios-strip' });
      var r = active.topRatios || {};
      [
        ['Market Cap', fmtCr(r.marketCapCr, 0)],
        ['Current Price', fmtPrice(r.currentPrice, 1)],
        ['Stock P/E', fmtMult(r.stockPE)],
        ['Book Value', fmtPrice(r.bookValue, 0)],
        ['ROCE', fmtPct(r.rocePct, 1, false)],
        ['ROE', fmtPct(r.roePct, 1, false)],
      ].forEach(function (pair) {
        var item = el('div');
        item.appendChild(el('div', { className: 'ratio-item-label' }, pair[0]));
        item.appendChild(el('div', { className: 'ratio-item-val' }, pair[1]));
        rStrip.appendChild(item);
      });
      card.appendChild(rStrip);

      // Statement Section Tabs
      var secTabs = el('div', { className: 'tab-bar' });
      var sections = [
        { key: 'quarters', label: 'Quarterly Results' },
        { key: 'profitLoss', label: 'Profit & Loss' },
        { key: 'balanceSheet', label: 'Balance Sheet' },
        { key: 'cashFlow', label: 'Cash Flows' },
        { key: 'ratios', label: 'Ratios' },
        { key: 'shareholdingQuarterly', label: 'Shareholding' },
      ];
      sections.forEach(function (sec) {
        secTabs.appendChild(el('button', {
          type: 'button',
          className: 'tab-btn' + (state.finSection === sec.key ? ' active' : ''),
          'data-testid': 'snap-fin-tab-' + sec.key,
          onClick: function () { state.finSection = sec.key; renderFinancials(); },
        }, sec.label));
      });
      card.appendChild(secTabs);

      var tableData = active[state.finSection];
      var scrollWrap = el('div', { className: 'table-scroll' });
      if (!tableData || !tableData.rows || tableData.rows.length === 0) {
        scrollWrap.appendChild(el('div', { className: 'chart-empty' }, 'No rows available for this statement section.'));
      } else {
        var projCols = state.finSection === 'profitLoss' ? (active.projectedColumns || []) : [];
        var tbl = el('table', { className: 'data-table' });
        var thead = el('thead');
        var hr = el('tr');
        hr.appendChild(el('th', { className: 'sticky-col' }, 'Line Item'));
        tableData.columns.forEach(function (col) { hr.appendChild(el('th', { className: 'mono' }, col)); });
        projCols.forEach(function (pc) {
          hr.appendChild(el('th', { className: 'mono', style: { color: 'var(--accent-dark)', background: '#EFF6FF' } }, pc.horizonLabel + ' (Guided)'));
        });
        thead.appendChild(hr);
        tbl.appendChild(thead);

        var tbody = el('tbody');
        tableData.rows.forEach(function (row) {
          var tr = el('tr');
          tr.appendChild(el('td', {
            className: 'sticky-col',
            style: { fontWeight: row.isStrong ? '700' : '400', color: row.isStrong ? 'var(--text)' : 'var(--text-secondary)' },
          }, row.label));
          tableData.columns.forEach(function (_col, cIdx) {
            var rawText = (row.rawValues && row.rawValues[cIdx]) || '';
            var val = row.values && row.values[cIdx];
            var display = rawText || (typeof val === 'number' ? (row.isPercent ? fmtPct(val, 1, false) : fmtInrNum(val, 0)) : '—');
            tr.appendChild(el('td', { className: 'mono', style: { fontWeight: row.isStrong ? '600' : '400' } }, display));
          });
          projCols.forEach(function (pc) {
            var lower = (row.label || '').toLowerCase();
            var rng = null;
            var isPct = false;
            var isEps = false;
            if (lower.indexOf('sales') >= 0 || lower.indexOf('revenue') >= 0) rng = pc.sales;
            else if (lower.indexOf('operating profit') >= 0 || lower.indexOf('financing profit') >= 0) rng = pc.operatingProfit;
            else if (lower.indexOf('opm') >= 0 || lower.indexOf('financing margin') >= 0) { rng = pc.opmPct; isPct = true; }
            else if (lower.indexOf('net profit') >= 0) rng = pc.netProfit;
            else if (lower.indexOf('eps') >= 0) { rng = pc.eps; isEps = true; }
            var txt = '—';
            if (rng && rng.mid !== null) {
              var fmtOne = function (x) { return isPct ? fmtPct(x, 1, false) : isEps ? fmtPrice(x, 1) : fmtInrNum(Math.round(x), 0); };
              txt = rng.low !== null && rng.high !== null && rng.low !== rng.high
                ? fmtOne(rng.low) + '–' + fmtOne(rng.high)
                : fmtOne(rng.mid);
            }
            tr.appendChild(el('td', { className: 'mono', style: { color: 'var(--accent-dark)', background: '#F8FBFF', fontWeight: '600' } }, txt));
          });
          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        scrollWrap.appendChild(tbl);
      }
      card.appendChild(scrollWrap);
    }

    // Read-Only Revision Trail Drawer
    var drawerBackdrop = document.getElementById('trail-drawer');
    function closeTrailDrawer() {
      state.drawerEntry = null;
      drawerBackdrop.classList.remove('open');
    }
    function openTrailDrawer(ticker, entryId) {
      var pg = DATA.guidanceByTicker[ticker];
      if (!pg) return;
      var entry = (pg.entries || []).find(function (e) { return e.id === entryId; });
      if (!entry) return;
      state.drawerEntry = { ticker: ticker, entry: entry };

      document.getElementById('drawer-title').textContent =
        ticker + ' · ' + entry.periodLabel + ' (' + fmtGuidanceMetricLabel(entry.metric) + ')' +
        (entry.guidanceBasis === 'estimated' ? ' · Estimated' : ' · Direct');
      document.getElementById('drawer-sub').textContent =
        'Read-Only Revision Trail · Current Range: ' +
        fmtGuidanceUnitVal(entry.currentRange.low, entry.metric, entry.valueType) + ' – ' +
        fmtGuidanceUnitVal(entry.currentRange.high, entry.metric, entry.valueType) +
        ' (Mid: ' + fmtGuidanceUnitVal(entry.currentRange.mid, entry.metric, entry.valueType) + ')';

      var body = document.getElementById('drawer-body');
      clear(body);

      if (entry.derivationBasis) {
        var basisBox = el('div', { className: 'rev-item', style: { background: '#FFFBEB', borderColor: '#FDE68A' } });
        basisBox.appendChild(el('div', { style: { fontWeight: '700', marginBottom: '4px', color: '#92400E' } }, 'Derivation Basis (Estimated)'));
        basisBox.appendChild(el('div', { style: { fontSize: '12px', color: '#78350F' } }, entry.derivationBasis));
        body.appendChild(basisBox);
      }

      if (entry.evaluatedActual !== null) {
        var summaryBox = el('div', { className: 'rev-item', style: { background: '#FFFFFF' } });
        summaryBox.appendChild(el('div', { style: { fontWeight: '700', marginBottom: '4px' } }, 'Promise vs. Delivery'));
        summaryBox.appendChild(el('div', { className: 'mono' },
          'Actual: ' + fmtGuidanceUnitVal(entry.evaluatedActual, entry.metric) +
          ' · Verdict: ' + entry.evaluatedVerdict.replace('_', '-').toUpperCase() +
          (entry.evaluatedVariancePct !== null ? ' (' + fmtPct(entry.evaluatedVariancePct, 1, true) + ' vs Mid)' : '')));
        body.appendChild(summaryBox);
      }

      body.appendChild(el('div', { style: { fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)' } },
        'Chronological Revisions (' + (entry.revisions || []).length + ')'));

      (entry.revisions || []).forEach(function (rev) {
        var card = el('div', { className: 'rev-item' });
        var rTop = el('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '8px', fontWeight: '700' } });
        rTop.appendChild(el('span', { className: 'mono' }, rev.asOfQuarter + ' · ' + rev.reportedDate + (rev.guidanceBasis === 'estimated' ? ' · Est.' : '')));
        rTop.appendChild(el('span', { className: 'mono', style: { color: 'var(--accent-dark)' } }, rev.direction));
        card.appendChild(rTop);
        card.appendChild(el('div', { className: 'mono', style: { marginTop: '4px', fontWeight: '600' } },
          'Low ' + fmtGuidanceUnitVal(rev.low, entry.metric, entry.valueType) +
          ' · Mid ' + fmtGuidanceUnitVal(rev.mid, entry.metric, entry.valueType) +
          ' · High ' + fmtGuidanceUnitVal(rev.high, entry.metric, entry.valueType)));
        if (rev.derivationBasis) {
          card.appendChild(el('div', { style: { marginTop: '4px', fontSize: '11.5px', color: '#B45309' } }, 'Basis: ' + rev.derivationBasis));
        }
        if (rev.quote) {
          card.appendChild(el('div', { style: { marginTop: '6px', color: 'var(--text-secondary)', fontStyle: 'italic' } }, '"' + rev.quote + '"'));
        }
        var srcRow = el('div', { style: { marginTop: '6px', fontSize: '11.5px', color: 'var(--text-muted)' } });
        var srcTypeLabel = fmtGuidanceSourceLabel(rev.sourceType);
        srcRow.appendChild(el('span', null, fmtSpeakerText(rev) + ' · ' + (srcTypeLabel ? srcTypeLabel + ' · ' : '') + (rev.sourceTitle || '')));
        var cleanU = safeUrl(rev.sourceUrl);
        if (cleanU) {
          srcRow.appendChild(el('span', null, ' · '));
          srcRow.appendChild(el('a', { href: cleanU, target: '_blank', rel: 'noopener noreferrer', className: 'ext-link' }, 'Source ↗'));
        }
        card.appendChild(srcRow);
        body.appendChild(card);
      });

      drawerBackdrop.classList.add('open');
    }

    document.getElementById('drawer-close-btn').addEventListener('click', closeTrailDrawer);
    drawerBackdrop.addEventListener('click', function (ev) {
      if (ev.target === drawerBackdrop) closeTrailDrawer();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && state.drawerEntry) closeTrailDrawer();
    });

    // Initial render & responsive redraw on resize
    renderControls();
    renderAllPanes();
    renderPeerMatrixAndRadar();
    renderGuidanceSection();
    renderFinancials();

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        renderAllPanes();
        renderGuidanceSection();
      }, 120);
    });
  })();
  </script>
</body>
</html>`;
}
