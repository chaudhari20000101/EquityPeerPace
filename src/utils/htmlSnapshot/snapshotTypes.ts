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
} from '../../types/financial.ts';
import type {
  PeerRadarMatrixResult,
  RadarMatrixPillarWeights,
} from '../peerRadarMatrix.ts';
import type { ThesisNotesMap } from '../researchThesis.ts';
import type { SnapshotMatrixExtendedPayload } from './snapshotMatrixPayload.ts';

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
  radarWeights?: Partial<RadarMatrixPillarWeights> | null;
  thesisNotes?: ThesisNotesMap;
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
  radarMatrix: PeerRadarMatrixResult;
  matrixExtended?: SnapshotMatrixExtendedPayload;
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
