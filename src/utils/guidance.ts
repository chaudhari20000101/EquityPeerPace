import type {
  ChartGuidanceMarkerMeta,
  CompanyPeerData,
  CrossPeerScorecardMetricCell,
  CrossPeerScorecardRow,
  ForwardValuationHorizon,
  ForwardValuationRange,
  GuidanceArchiveSnapshot,
  GuidanceBasis,
  GuidanceCredibilitySummary,
  GuidanceDriftMetricDetail,
  GuidanceDriftMetricSummary,
  GuidanceDriftQuarterPoint,
  GuidanceDriftSeriesData,
  GuidanceDriverReference,
  GuidanceFrequency,
  GuidanceHeatmapCell,
  GuidanceHeatmapMetricRow,
  GuidanceHeatmapQuarterSummary,
  GuidanceMetric,
  GuidanceOrigin,
  GuidancePeriodEntry,
  GuidanceRange,
  GuidanceReliabilityHeatmapData,
  GuidanceRevisionDirection,
  GuidanceRevisionSnapshot,
  GuidanceSourceType,
  GuidanceValueType,
  GuidanceVerdict,
  HeatmapQuarterStatus,
  ManagementGuidance,
  ManagementStyle,
  MetricKey,
  MetricUnit,
  PeerForwardValuationSummary,
  ProjectedPeriodColumn,
  ProjectedRangeValue,
  ReliabilityTier,
} from '../types/financial.ts';
import {
  applyReportingLag,
  computeTrailingEvEbitda,
  findRowByKeywords,
  getLatestBorrowingsCr,
  getLatestTtmBaseline,
  isBankOrFinancePeer,
  parsePeriodEndMs,
  type AlignedChartRow,
} from './valuation.ts';

export const GUIDANCE_STORAGE_KEY = 'equitypeerpace:guidance:v2';
export const LEGACY_GUIDANCE_STORAGE_KEYS = [
  'peerpace:guidance:v2',
  'peerlens:guidance:v2',
] as const;
export const LEGACY_GUIDANCE_STORAGE_KEY = LEGACY_GUIDANCE_STORAGE_KEYS[0];
export const GUIDANCE_SCHEMA_VERSION = 2;

const ROUND2 = (v: number): number => Math.round(v * 100) / 100;
const ROUND1 = (v: number): number => Math.round(v * 10) / 10;

export interface GuidanceMetricMetadata {
  metric: GuidanceMetric;
  label: string;
  shortLabel: string;
  group: 'Core P&L' | 'Capital & Balance Sheet' | 'Asset Quality & Efficiency';
  defaultValueType: GuidanceValueType;
  allowedValueTypes: GuidanceValueType[];
  defaultFrequency: GuidanceFrequency;
  lowerIsBetter: boolean;
  unit: MetricUnit;
  color: string;
}

export const CORE_GUIDANCE_METRICS: readonly GuidanceMetric[] = [
  'sales',
  'opm',
  'net_profit',
  'eps',
] as const;

export const ALL_GUIDANCE_METRICS: readonly GuidanceMetric[] = [
  'sales',
  'opm',
  'ebitda',
  'net_profit',
  'eps',
  'capex',
  'borrowings',
  'gross_npa',
  'net_npa',
  'inventory_days',
] as const;

export const GUIDANCE_METRIC_META: Record<GuidanceMetric, GuidanceMetricMetadata> = {
  sales: {
    metric: 'sales',
    label: 'Sales / Revenue',
    shortLabel: 'Sales',
    group: 'Core P&L',
    defaultValueType: 'growth_pct',
    allowedValueTypes: ['growth_pct', 'absolute_cr'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'Cr',
    color: '#2563EB',
  },
  opm: {
    metric: 'opm',
    label: 'OPM / NIM (%)',
    shortLabel: 'OPM %',
    group: 'Core P&L',
    defaultValueType: 'margin_pct',
    allowedValueTypes: ['margin_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: '%',
    color: '#059669',
  },
  ebitda: {
    metric: 'ebitda',
    label: 'EBITDA / Operating Profit',
    shortLabel: 'EBITDA',
    group: 'Core P&L',
    defaultValueType: 'absolute_cr',
    allowedValueTypes: ['absolute_cr', 'growth_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'Cr',
    color: '#0891B2',
  },
  net_profit: {
    metric: 'net_profit',
    label: 'Net Profit (PAT)',
    shortLabel: 'Net Profit',
    group: 'Core P&L',
    defaultValueType: 'growth_pct',
    allowedValueTypes: ['growth_pct', 'absolute_cr'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'Cr',
    color: '#D97706',
  },
  eps: {
    metric: 'eps',
    label: 'EPS (₹)',
    shortLabel: 'EPS',
    group: 'Core P&L',
    defaultValueType: 'eps_inr',
    allowedValueTypes: ['eps_inr', 'growth_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'INR',
    color: '#7C3AED',
  },
  capex: {
    metric: 'capex',
    label: 'Capex / CWIP',
    shortLabel: 'Capex',
    group: 'Capital & Balance Sheet',
    defaultValueType: 'absolute_cr',
    allowedValueTypes: ['absolute_cr', 'growth_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: false,
    unit: 'Cr',
    color: '#EA580C',
  },
  borrowings: {
    metric: 'borrowings',
    label: 'Borrowings / Debt',
    shortLabel: 'Borrowings',
    group: 'Capital & Balance Sheet',
    defaultValueType: 'absolute_cr',
    allowedValueTypes: ['absolute_cr', 'growth_pct'],
    defaultFrequency: 'yearly',
    lowerIsBetter: true,
    unit: 'Cr',
    color: '#DC2626',
  },
  gross_npa: {
    metric: 'gross_npa',
    label: 'Gross NPA (%)',
    shortLabel: 'GNPA %',
    group: 'Asset Quality & Efficiency',
    defaultValueType: 'margin_pct',
    allowedValueTypes: ['margin_pct'],
    defaultFrequency: 'quarterly',
    lowerIsBetter: true,
    unit: '%',
    color: '#E11D48',
  },
  net_npa: {
    metric: 'net_npa',
    label: 'Net NPA (%)',
    shortLabel: 'NNPA %',
    group: 'Asset Quality & Efficiency',
    defaultValueType: 'margin_pct',
    allowedValueTypes: ['margin_pct'],
    defaultFrequency: 'quarterly',
    lowerIsBetter: true,
    unit: '%',
    color: '#9333EA',
  },
  inventory_days: {
    metric: 'inventory_days',
    label: 'Inventory Days',
    shortLabel: 'Inv. Days',
    group: 'Asset Quality & Efficiency',
    defaultValueType: 'days',
    allowedValueTypes: ['days'],
    defaultFrequency: 'yearly',
    lowerIsBetter: true,
    unit: 'days',
    color: '#0D9488',
  },
};

export const GUIDANCE_SOURCE_LABELS: Record<GuidanceSourceType, string> = {
  concall: 'Concall',
  ppt: 'Investor PPT',
  business_update: 'Business Update',
  quarterly_report: 'Quarterly Report',
  annual_report: 'Annual Report',
  filing: 'Exchange Filing',
  analyst: 'Analyst Note',
};

export function isLowerBetterMetric(metric: GuidanceMetric): boolean {
  return Boolean(GUIDANCE_METRIC_META[metric]?.lowerIsBetter);
}

export function getGuidanceMetricLabel(metric: GuidanceMetric): string {
  return GUIDANCE_METRIC_META[metric]?.label ?? metric;
}

export function getGuidanceMetricShortLabel(metric: GuidanceMetric): string {
  return GUIDANCE_METRIC_META[metric]?.shortLabel ?? metric;
}

export function getGuidanceSourceLabel(sourceType: GuidanceSourceType): string {
  return GUIDANCE_SOURCE_LABELS[sourceType] ?? sourceType;
}

/**
 * Parses either structured speakerName/speakerDesignation or a legacy combined `speaker`
 * string (e.g. "P. Venkatesalu, MD & CEO" or "MD & CEO") into clean parts + formatted display.
 */
export function parseSpeakerAttribution(
  rawSpeaker?: string,
  explicitName?: string,
  explicitDesignation?: string,
): { speakerName: string; speakerDesignation: string; display: string } {
  let name = (explicitName ?? '').trim();
  let designation = (explicitDesignation ?? '').trim();
  const raw = (rawSpeaker ?? '').trim();

  if (!name && !designation && raw) {
    // Split parenthetical "Name (Designation)" or comma / dot / dash separators: "Name, Designation"
    const parenMatch = raw.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
    const sepMatch = !parenMatch ? raw.match(/^([^,·—–-]+?)\s*(?:,|·|—|–|\s-\s)\s*(.+)$/) : null;
    if (parenMatch) {
      name = parenMatch[1].trim();
      designation = parenMatch[2].trim();
    } else if (sepMatch) {
      name = sepMatch[1].trim();
      designation = sepMatch[2].trim();
    } else if (
      /^(?:md|ceo|cfo|coo|cto|cio|ed|chairman|promoter|management|director|president|vp|head|investor relations)/i.test(
        raw,
      )
    ) {
      designation = raw;
    } else {
      name = raw;
    }
  }

  const display =
    name && designation
      ? `${name} · ${designation}`
      : name || designation || raw || 'Management';

  return { speakerName: name, speakerDesignation: designation, display };
}

export function formatSpeakerAttribution(
  rawSpeaker?: string,
  explicitName?: string,
  explicitDesignation?: string,
): string {
  return parseSpeakerAttribution(rawSpeaker, explicitName, explicitDesignation).display;
}

/**
 * Detects Indian fiscal half-year labels ("H1 FY26", "H2 FY27E") and maps them onto their
 * ending quarter ("Sep 2025" / 2025-09-30 for H1; "Mar 2027" / 2027-03-31 for H2).
 */
export function normalizeHalfYearPeriodLabel(
  periodLabel: string,
): {
  isHalfYear: boolean;
  normalizedLabel: string;
  periodEndDate: string;
  halfLabel: string;
} | null {
  const clean = periodLabel.trim();
  const match = clean.match(/^H([12])\s*FY\s*'?(\d{2,4})E?$/i);
  if (!match) return null;
  const half = Number.parseInt(match[1], 10);
  const rawYear = Number.parseInt(match[2], 10);
  const fyYear = rawYear < 100 ? 2000 + rawYear : rawYear;
  const periodEndDate = half === 1 ? `${fyYear - 1}-09-30` : `${fyYear}-03-31`;
  const normalizedLabel = half === 1 ? `Sep ${fyYear - 1}` : `Mar ${fyYear}`;
  return {
    isHalfYear: true,
    normalizedLabel,
    periodEndDate,
    halfLabel: `H${half} FY${String(fyYear).slice(-2)}`,
  };
}

const QUALITATIVE_PHRASE_PATTERNS: { pattern: RegExp; low: number; high: number }[] = [
  { pattern: /\blow[\s-]+single[\s-]+digit/i, low: 2, high: 4 },
  { pattern: /\bmid(?:dle)?[\s-]+single[\s-]+digit/i, low: 5, high: 7 },
  { pattern: /\bhigh(?:er)?[\s-]+single[\s-]+digit/i, low: 7, high: 9 },
  { pattern: /\bsingle[\s-]+digit/i, low: 4, high: 8 },
  { pattern: /\blow(?:er)?[\s-]+(?:double[\s-]+digit|two[\s-]+digit)/i, low: 10, high: 13 },
  { pattern: /\bmid(?:dle)?[\s-]+(?:double[\s-]+digit|two[\s-]+digit)/i, low: 14, high: 17 },
  { pattern: /\bhigh(?:er)?[\s-]+(?:double[\s-]+digit|two[\s-]+digit)/i, low: 17, high: 22 },
  { pattern: /\b(?:double[\s-]+digit|two[\s-]+digit)/i, low: 10, high: 15 },
  { pattern: /\blow(?:er)?[\s-]+teens?\b/i, low: 11, high: 13 },
  { pattern: /\bmid[\s-]+teens?\b/i, low: 14, high: 16 },
  { pattern: /\bhigh(?:er)?[\s-]+teens?\b/i, low: 17, high: 19 },
  { pattern: /\bearly[\s-]+twenties\b/i, low: 20, high: 23 },
  { pattern: /\bmid[\s-]+twenties\b/i, low: 24, high: 26 },
  { pattern: /\bhigh[\s-]+twenties\b/i, low: 27, high: 29 },
  { pattern: /\bflat(?:tish)?\b/i, low: -1, high: 1 },
];

/**
 * Normalizes a Low/Mid/High triplet so low <= mid <= high with clean 2-decimal precision.
 */
export function normalizeGuidanceRange(
  lowInput: number,
  highInput: number,
  midInput?: number | null,
  rawPhrase?: string,
): GuidanceRange {
  const low = ROUND2(Math.min(lowInput, highInput));
  const high = ROUND2(Math.max(lowInput, highInput));
  const rawMid =
    typeof midInput === 'number' && Number.isFinite(midInput)
      ? Math.max(low, Math.min(high, midInput))
      : (low + high) / 2;
  const mid = ROUND2(rawMid);
  return {
    low,
    mid,
    high,
    ...(rawPhrase && rawPhrase.trim() ? { rawPhrase: rawPhrase.trim() } : {}),
  };
}

/**
 * Transparently converts qualitative Indian corporate guidance phrasing (e.g., "low double-digit",
 * "high single-digit", "mid-teens", "20-25%", "~18%") into an editable Low/Mid/High range while
 * retaining the original verbatim phrase.
 */
export function parseQualitativeGuidancePhrase(input: string): GuidanceRange | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1) Explicit numeric range: "20-25%", "14.5 to 16.5%", "18 - 22"
  const rangeMatch = trimmed.match(
    /(-?\d+(?:\.\d+)?)\s*%?\s*(?:to|–|—|-)\s*(-?\d+(?:\.\d+)?)\s*%?/i,
  );
  if (rangeMatch) {
    const a = Number.parseFloat(rangeMatch[1]);
    const b = Number.parseFloat(rangeMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      return normalizeGuidanceRange(a, b, null, trimmed);
    }
  }

  // 2) Qualitative standard phrases
  for (const entry of QUALITATIVE_PHRASE_PATTERNS) {
    if (entry.pattern.test(trimmed)) {
      return normalizeGuidanceRange(entry.low, entry.high, null, trimmed);
    }
  }

  // 3) Approximate single figure: "~20%", "around 15%", "approx 18%"
  const approxMatch = trimmed.match(/(?:~|around|approx\.?|nearly|about)\s*(-?\d+(?:\.\d+)?)\s*%?/i);
  if (approxMatch) {
    const center = Number.parseFloat(approxMatch[1]);
    if (Number.isFinite(center)) {
      const band = Math.abs(center) >= 10 ? 1 : 0.5;
      return normalizeGuidanceRange(center - band, center + band, center, trimmed);
    }
  }

  // 4) "20%+" / "at least 20%" / "above 18%"
  const floorMatch = trimmed.match(/(?:at least|above|over|min\.?)\s*(-?\d+(?:\.\d+)?)\s*%?|(-?\d+(?:\.\d+)?)\s*%\s*\+/i);
  if (floorMatch) {
    const floor = Number.parseFloat(floorMatch[1] ?? floorMatch[2]);
    if (Number.isFinite(floor)) {
      const spread = Math.abs(floor) >= 10 ? 3 : 1.5;
      return normalizeGuidanceRange(floor, floor + spread, floor + spread / 2, trimmed);
    }
  }

  // 5) Plain single number: "16%" or "16.5"
  const exactMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*%?$/);
  if (exactMatch) {
    const val = Number.parseFloat(exactMatch[1]);
    if (Number.isFinite(val)) {
      return normalizeGuidanceRange(val, val, val, trimmed);
    }
  }

  return null;
}

/**
 * Classifies how management revised a target range from a prior snapshot to a newer snapshot.
 */
export function classifyRevisionDirection(
  prev: Pick<GuidanceRange, 'low' | 'mid' | 'high'> | null,
  next: Pick<GuidanceRange, 'low' | 'mid' | 'high'>,
): GuidanceRevisionDirection {
  if (!prev) return 'initial';

  const midDelta = next.mid - prev.mid;
  const tol = Math.max(0.15, Math.abs(prev.mid) * 0.01);

  if (midDelta > tol) return 'raised';
  if (midDelta < -tol) return 'lowered';

  const prevSpread = Math.max(0, prev.high - prev.low);
  const nextSpread = Math.max(0, next.high - next.low);
  const spreadTol = Math.max(0.15, prevSpread * 0.08);

  if (prevSpread - nextSpread > spreadTol) return 'narrowed';
  if (nextSpread - prevSpread > spreadTol) return 'widened';
  return 'reiterated';
}

/**
 * Sorts revision snapshots chronologically and recomputes each snapshot's direction relative
 * to the immediately preceding snapshot.
 */
export function recomputeRevisionDirections(
  revisions: GuidanceRevisionSnapshot[],
): GuidanceRevisionSnapshot[] {
  const sorted = [...revisions].sort((a, b) =>
    a.reportedDate.localeCompare(b.reportedDate),
  );
  return sorted.map((rev, idx) => {
    const prev = idx > 0 ? sorted[idx - 1] : null;
    return {
      ...rev,
      direction: classifyRevisionDirection(prev, rev),
    };
  });
}

/**
 * Resolves Indian fiscal labels ("FY27E", "Q2 FY26", "Sep 2025", "Mar 2027") into canonical
 * ISO period-end dates (YYYY-MM-DD). Indian FY ends March 31 (e.g. FY27 = Apr 2026–Mar 2027).
 */
export function resolveGuidancePeriodDate(
  periodLabel: string,
  frequency: GuidanceFrequency,
): string {
  const clean = periodLabel.trim();

  // Direct ISO date
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  // Quarter of Indian FY: "Q1 FY27" -> Jun 2026, "Q2 FY27" -> Sep 2026, "Q3 FY27" -> Dec 2026, "Q4 FY27" -> Mar 2027
  const qFyMatch = clean.match(/^Q([1-4])\s*FY\s*'?(\d{2,4})E?$/i);
  if (qFyMatch) {
    const q = Number.parseInt(qFyMatch[1], 10);
    const rawYear = Number.parseInt(qFyMatch[2], 10);
    const fyYear = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (q === 1) return `${fyYear - 1}-06-30`;
    if (q === 2) return `${fyYear - 1}-09-30`;
    if (q === 3) return `${fyYear - 1}-12-31`;
    return `${fyYear}-03-31`;
  }

  // Half-year of Indian FY: "H1 FY26" -> Sep 2025 (2025-09-30), "H2 FY26" -> Mar 2026 (2026-03-31)
  const halfYear = normalizeHalfYearPeriodLabel(clean);
  if (halfYear) {
    return halfYear.periodEndDate;
  }

  // Annual Indian FY: "FY27E", "FY27", "FY 2027E"
  const fyMatch = clean.match(/^FY\s*'?(\d{2,4})E?$/i);
  if (fyMatch) {
    const rawYear = Number.parseInt(fyMatch[1], 10);
    const fyYear = rawYear < 100 ? 2000 + rawYear : rawYear;
    return `${fyYear}-03-31`;
  }

  // Screener month-year label: "Sep 2025", "Mar 2026", "Dec 2026"
  const parsedMs = parsePeriodEndMs(clean);
  if (parsedMs !== null) {
    return new Date(parsedMs).toISOString().slice(0, 10);
  }

  // Fallback: 1 year ahead for yearly, 1 quarter ahead for quarterly
  const now = new Date();
  const targetYear =
    frequency === 'yearly' ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  return `${targetYear}-03-31`;
}

/**
 * Formats an ISO period-end date as a clean Indian FY or Month-Year label if needed.
 */
export function toScreenerMonthYear(isoDate: string): string {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ms)) return isoDate;
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function getLatestHistoricalPriceDateMs(peer: CompanyPeerData): number {
  if (peer.weeklyPrices.length > 0) {
    return peer.weeklyPrices[peer.weeklyPrices.length - 1].timestamp;
  }
  return Date.now();
}

function getLatestReportedPeriodMs(
  peer: CompanyPeerData,
  frequency: GuidanceFrequency,
): number {
  const table =
    frequency === 'quarterly' ? peer.screener.quarters : peer.screener.profitLoss;
  let latest = 0;
  for (const col of table.columns) {
    const ms = parsePeriodEndMs(col);
    if (ms !== null && ms > latest) latest = ms;
  }
  return latest > 0 ? latest : getLatestHistoricalPriceDateMs(peer);
}

/**
 * Returns the Screener row keywords for each supported fundamental guidance metric.
 */
function getKeywordsForGuidanceMetric(metric: GuidanceMetric): string[] {
  switch (metric) {
    case 'sales':
      return ['sales', 'revenue'];
    case 'opm':
      return ['opm %', 'financing margin %'];
    case 'ebitda':
      return ['operating profit', 'financing profit'];
    case 'net_profit':
      return ['net profit'];
    case 'eps':
      return ['eps in rs', 'eps'];
    case 'capex':
      return ['cwip'];
    case 'gross_npa':
      return ['gross npa %'];
    case 'net_npa':
      return ['net npa %'];
    case 'inventory_days':
      return ['inventory days'];
    case 'borrowings':
      return ['borrowings'];
  }
}

/**
 * Selects the appropriate Screener table for a guidance metric & frequency.
 */
export function getScreenerTableForGuidanceMetric(
  peer: CompanyPeerData,
  metric: GuidanceMetric,
  frequency: GuidanceFrequency,
) {
  switch (metric) {
    case 'gross_npa':
    case 'net_npa':
      // Screener publishes Gross/Net NPA % in the quarterly results table (including Mar FY-end quarters)
      return peer.screener.quarters;
    case 'capex':
    case 'borrowings':
      return peer.screener.balanceSheet;
    case 'inventory_days':
      return peer.screener.ratios;
    default:
      return frequency === 'quarterly' ? peer.screener.quarters : peer.screener.profitLoss;
  }
}

/**
 * Looks up an exact reported Screener value for a given periodEndDate & frequency.
 */
export function lookupActualValueForPeriod(
  peer: CompanyPeerData,
  metric: GuidanceMetric,
  frequency: GuidanceFrequency,
  periodEndDate: string,
): number | null {
  const targetMs = Date.parse(`${periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return null;

  const table = getScreenerTableForGuidanceMetric(peer, metric, frequency);
  const row = findRowByKeywords(table, getKeywordsForGuidanceMetric(metric));
  if (!row) return null;

  let bestIdx = -1;
  let bestDiff = Infinity;
  const maxToleranceMs = 20 * 24 * 60 * 60 * 1000;

  for (let i = 0; i < table.columns.length; i++) {
    const colMs = parsePeriodEndMs(table.columns[i]);
    if (colMs === null) continue;
    const diff = Math.abs(colMs - targetMs);
    if (diff <= maxToleranceMs && diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }

  if (bestIdx < 0) return null;
  const val = row.values[bestIdx];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

/**
 * Converts a GuidancePeriodEntry into chart-native absolute units (₹ Cr for Sales/PAT,
 * % for OPM, ₹ for EPS). Supports YoY growth_pct chaining across multi-year horizons
 * (e.g. FY26E -> FY27E -> FY28E) and YoY same-quarter comparison for quarterly growth guidance.
 */
export function resolveEntryToAbsoluteRange(
  peer: CompanyPeerData,
  entry: GuidancePeriodEntry,
  allEntries: GuidancePeriodEntry[] = [],
): GuidanceRange | null {
  const { low, mid, high, rawPhrase } = entry.currentRange;

  if (
    entry.valueType === 'absolute_cr' ||
    entry.valueType === 'margin_pct' ||
    entry.valueType === 'eps_inr' ||
    entry.valueType === 'days'
  ) {
    return normalizeGuidanceRange(low, high, mid, rawPhrase);
  }

  // entry.valueType === 'growth_pct' -> anchor to prior year's same period (actual or chained prior guided year)
  const targetMs = Date.parse(`${entry.periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return null;

  const targetDate = new Date(targetMs);
  const priorYearIso = `${targetDate.getUTCFullYear() - 1}-${String(
    targetDate.getUTCMonth() + 1,
  ).padStart(2, '0')}-${String(targetDate.getUTCDate()).padStart(2, '0')}`;

  // 1) Try exact Screener actual from 1 year earlier
  const priorActual = lookupActualValueForPeriod(
    peer,
    entry.metric,
    entry.frequency,
    priorYearIso,
  );
  if (priorActual !== null && priorActual > 0) {
    return normalizeGuidanceRange(
      priorActual * (1 + low / 100),
      priorActual * (1 + high / 100),
      priorActual * (1 + mid / 100),
      rawPhrase,
    );
  }

  // 2) For multi-year forward guidance (e.g. FY28E after FY27E), chain from prior guided year's resolved range
  const priorEntry = allEntries.find(
    (e) =>
      e.id !== entry.id &&
      e.metric === entry.metric &&
      e.frequency === entry.frequency &&
      Math.abs(
        Date.parse(`${e.periodEndDate}T00:00:00Z`) - Date.parse(`${priorYearIso}T00:00:00Z`),
      ) <=
        25 * 24 * 60 * 60 * 1000,
  );

  if (priorEntry) {
    const priorResolved = resolveEntryToAbsoluteRange(
      peer,
      priorEntry,
      allEntries.filter((e) => e.id !== entry.id),
    );
    if (priorResolved && priorResolved.mid > 0) {
      return normalizeGuidanceRange(
        priorResolved.low * (1 + low / 100),
        priorResolved.high * (1 + high / 100),
        priorResolved.mid * (1 + mid / 100),
        rawPhrase,
      );
    }
  }

  // 3) Fallback to TTM / latest annual baseline (for nearest forward fiscal year when TTM is latest)
  const baseline = getLatestTtmBaseline(peer);
  let anchor: number | null = null;
  if (entry.frequency === 'yearly') {
    if (entry.metric === 'sales') anchor = baseline.sales;
    else if (entry.metric === 'ebitda') anchor = baseline.operatingProfit;
    else if (entry.metric === 'net_profit') anchor = baseline.netProfit;
    else if (entry.metric === 'eps') anchor = baseline.eps;
    else {
      const table = getScreenerTableForGuidanceMetric(peer, entry.metric, 'yearly');
      const row = findRowByKeywords(table, getKeywordsForGuidanceMetric(entry.metric));
      if (row) {
        for (let i = row.values.length - 1; i >= 0; i--) {
          const v = row.values[i];
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            anchor = v;
            break;
          }
        }
      }
    }
  } else {
    // Quarterly fallback: latest reported period from appropriate table
    const table = getScreenerTableForGuidanceMetric(peer, entry.metric, 'quarterly');
    const qRow = findRowByKeywords(table, getKeywordsForGuidanceMetric(entry.metric));
    if (qRow) {
      for (let i = qRow.values.length - 1; i >= 0; i--) {
        const v = qRow.values[i];
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          anchor = v;
          break;
        }
      }
    }
  }

  if (anchor === null || anchor <= 0) return null;

  // If target is >1.5 years ahead of latest reported FY and no intermediate year was guided, compound cleanly
  const latestReportedMs = getLatestReportedPeriodMs(peer, entry.frequency);
  const yearsAhead = Math.max(
    1,
    Math.min(3, Math.round((targetMs - latestReportedMs) / (365.25 * 24 * 60 * 60 * 1000))),
  );
  const exp = entry.frequency === 'yearly' ? yearsAhead : 1;

  return normalizeGuidanceRange(
    anchor * Math.pow(1 + low / 100, exp),
    anchor * Math.pow(1 + high / 100, exp),
    anchor * Math.pow(1 + mid / 100, exp),
    rawPhrase,
  );
}

/**
 * Evaluates a single guidance entry against reported Screener actuals (Promise vs. Delivery).
 */
export function evaluateEntryPromiseVsDelivery(
  peer: CompanyPeerData,
  entry: GuidancePeriodEntry,
  allEntries: GuidancePeriodEntry[] = [],
): {
  actual: number | null;
  resolvedRange: GuidanceRange | null;
  verdict: GuidanceVerdict;
  variancePct: number | null;
} {
  const resolvedRange = resolveEntryToAbsoluteRange(peer, entry, allEntries);
  const actual = lookupActualValueForPeriod(
    peer,
    entry.metric,
    entry.frequency,
    entry.periodEndDate,
  );

  if (actual === null || !resolvedRange) {
    return { actual, resolvedRange, verdict: 'pending', variancePct: null };
  }

  const isPctMetric =
    entry.metric === 'opm' || entry.metric === 'gross_npa' || entry.metric === 'net_npa';
  const tol = isPctMetric
    ? 0.05
    : entry.metric === 'inventory_days'
      ? 0.5
      : Math.max(0.05, Math.abs(resolvedRange.mid) * 0.002);

  const lowerBetter = isLowerBetterMetric(entry.metric);
  let verdict: GuidanceVerdict = 'in_range';
  if (lowerBetter) {
    if (actual < resolvedRange.low - tol) verdict = 'beat';
    else if (actual > resolvedRange.high + tol) verdict = 'missed';
  } else {
    if (actual > resolvedRange.high + tol) verdict = 'beat';
    else if (actual < resolvedRange.low - tol) verdict = 'missed';
  }

  const variancePct =
    resolvedRange.mid !== 0
      ? ROUND1(((actual - resolvedRange.mid) / Math.abs(resolvedRange.mid)) * 100)
      : null;

  return { actual, resolvedRange, verdict, variancePct };
}

/**
 * Computes management guidance credibility, Promise-vs-Delivery style (Conservative / Accurate /
 * Aggressive / Mixed / Unrated), and forward revision momentum for a company.
 */
export function computeGuidanceCredibility(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): GuidanceCredibilitySummary {
  if (!guidance || !Array.isArray(guidance.entries) || guidance.entries.length === 0) {
    return {
      evaluatedCount: 0,
      beatCount: 0,
      inRangeCount: 0,
      missedCount: 0,
      hitRatePct: null,
      managementStyle: 'Unrated',
      netRevisionTrend: 'none',
      latestSalesGrowthRange:
        guidance?.targets.salesGrowthPct != null
          ? normalizeGuidanceRange(
              guidance.targets.salesGrowthPct,
              guidance.targets.salesGrowthPct,
            )
          : null,
      latestSalesDirection: null,
    };
  }

  let beatCount = 0;
  let inRangeCount = 0;
  let missedCount = 0;

  // Evaluate historical entries (preferring up to most recent 4 quarterly + any past annual)
  const sortedEntries = [...guidance.entries].sort((a, b) =>
    a.periodEndDate.localeCompare(b.periodEndDate),
  );

  for (const entry of sortedEntries) {
    const evalResult = evaluateEntryPromiseVsDelivery(peer, entry, sortedEntries);
    if (evalResult.verdict === 'beat') beatCount++;
    else if (evalResult.verdict === 'in_range') inRangeCount++;
    else if (evalResult.verdict === 'missed') missedCount++;
  }

  const evaluatedCount = beatCount + inRangeCount + missedCount;
  const hitRatePct =
    evaluatedCount > 0 ? Math.round(((beatCount + inRangeCount) / evaluatedCount) * 100) : null;

  let managementStyle: ManagementStyle = 'Unrated';
  if (evaluatedCount > 0) {
    const beatShare = beatCount / evaluatedCount;
    const missShare = missedCount / evaluatedCount;
    const hitShare = (beatCount + inRangeCount) / evaluatedCount;

    if (beatShare >= 0.5 && missShare === 0) {
      managementStyle = 'Conservative';
    } else if (hitShare >= 0.75 && missShare <= 0.25) {
      managementStyle = 'Accurate';
    } else if (missShare >= 0.5) {
      managementStyle = 'Aggressive';
    } else {
      managementStyle = 'Mixed';
    }
  }

  // Forward revision momentum across future entries
  const forwardEntries = sortedEntries.filter((e) => !e.isHistorical);
  let raisedScore = 0;
  let loweredScore = 0;
  let hasRevisions = false;

  for (const entry of forwardEntries) {
    const orderedRevs = recomputeRevisionDirections(entry.revisions);
    const latestRev = orderedRevs[orderedRevs.length - 1];
    if (!latestRev) continue;
    if (orderedRevs.length > 1) hasRevisions = true;
    if (latestRev.direction === 'raised') raisedScore++;
    else if (latestRev.direction === 'lowered') loweredScore++;
  }

  let netRevisionTrend: GuidanceCredibilitySummary['netRevisionTrend'] = 'none';
  if (raisedScore > loweredScore) netRevisionTrend = 'raised';
  else if (loweredScore > raisedScore) netRevisionTrend = 'lowered';
  else if (hasRevisions || forwardEntries.length > 0) netRevisionTrend = 'steady';

  // Nearest forward Sales growth range for Peer Matrix display
  const forwardSalesGrowth = forwardEntries.find(
    (e) => e.metric === 'sales' && e.valueType === 'growth_pct',
  );
  const latestSalesRev = forwardSalesGrowth
    ? recomputeRevisionDirections(forwardSalesGrowth.revisions).slice(-1)[0] ?? null
    : null;

  const latestSalesGrowthRange = forwardSalesGrowth
    ? forwardSalesGrowth.currentRange
    : guidance.targets.salesGrowthPct != null
      ? normalizeGuidanceRange(guidance.targets.salesGrowthPct, guidance.targets.salesGrowthPct)
      : null;

  return {
    evaluatedCount,
    beatCount,
    inRangeCount,
    missedCount,
    hitRatePct,
    managementStyle,
    netRevisionTrend,
    latestSalesGrowthRange,
    latestSalesDirection: latestSalesRev?.direction ?? null,
  };
}

function formatShortQuarterLabel(quarterLabel: string): string {
  const m = quarterLabel.trim().match(/^([A-Za-z]{3})\s+(\d{4})/);
  if (m) return `${m[1]} '${m[2].slice(-2)}`;
  return quarterLabel.trim();
}

/**
 * Builds the 4-Quarter Guidance Reliability Heatmap for a company by aligning its last 4
 * reported Screener.in quarters against recorded quarterly guidance entries. Always shows
 * the 4 core P&L metrics (Sales, OPM %, Net Profit, EPS) and dynamically appends any of
 * the 6 expanded metrics (EBITDA, Capex, Borrowings, Gross NPA, Net NPA, Inventory Days)
 * when entries exist for the company.
 */
export function computeGuidanceReliabilityHeatmap(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): GuidanceReliabilityHeatmapData {
  // Extract the last 4 valid reported quarterly columns in chronological order
  const datedQuarters: { label: string; endMs: number; endDate: string }[] = [];
  for (const col of peer.screener.quarters.columns) {
    const ms = parsePeriodEndMs(col);
    if (ms === null) continue;
    datedQuarters.push({
      label: col.trim(),
      endMs: ms,
      endDate: new Date(ms).toISOString().slice(0, 10),
    });
  }
  const last4 = datedQuarters.slice(-4);

  const allEntries = Array.isArray(guidance?.entries) ? guidance.entries : [];
  const quarterlyEntries = allEntries.filter((e) => e.frequency === 'quarterly');
  const maxMatchDiffMs = 20 * 24 * 60 * 60 * 1000;

  // Always show the 4 core P&L metrics; dynamically append expanded metrics that have quarterly entries
  const activeHeatmapMetrics: GuidanceMetric[] = [...CORE_GUIDANCE_METRICS];
  for (const metric of ALL_GUIDANCE_METRICS) {
    if (activeHeatmapMetrics.includes(metric)) continue;
    if (quarterlyEntries.some((e) => e.metric === metric)) {
      activeHeatmapMetrics.push(metric);
    }
  }

  let totalEvaluated = 0;
  let totalInRange = 0;
  let totalBeat = 0;
  let totalMissed = 0;

  const quarterBuckets = last4.map((q) => ({
    quarterLabel: q.label,
    shortLabel: formatShortQuarterLabel(q.label),
    quarterEndDate: q.endDate,
    evaluatedCount: 0,
    inRangeCount: 0,
    beatCount: 0,
    missedCount: 0,
    pendingCount: 0,
  }));

  const rows: GuidanceHeatmapMetricRow[] = activeHeatmapMetrics.map((metric) => {
    const label = GUIDANCE_METRIC_META[metric].label;
    let rowEvaluated = 0;
    let rowInRange = 0;
    let rowBeat = 0;
    let rowMissed = 0;

    const cells: GuidanceHeatmapCell[] = last4.map((q, qIdx) => {
      // Find the matching quarterly entry for this (metric, quarter)
      let matchedEntry: GuidancePeriodEntry | null = null;
      let bestDiff = Infinity;
      for (const entry of quarterlyEntries) {
        if (entry.metric !== metric) continue;
        const entryMs = Date.parse(`${entry.periodEndDate}T00:00:00Z`);
        if (!Number.isFinite(entryMs)) continue;
        const diff = Math.abs(entryMs - q.endMs);
        if (diff <= maxMatchDiffMs && diff <= bestDiff) {
          bestDiff = diff;
          matchedEntry = entry;
        }
      }

      if (!matchedEntry) {
        return {
          metric,
          quarterLabel: q.label,
          quarterEndDate: q.endDate,
          status: 'untracked',
          entryId: null,
          valueType: null,
          guidedRange: null,
          resolvedRange: null,
          actual: null,
          variancePct: null,
        };
      }

      const evalRes = evaluateEntryPromiseVsDelivery(peer, matchedEntry, allEntries);
      const bucket = quarterBuckets[qIdx];

      if (evalRes.verdict === 'in_range') {
        rowEvaluated++;
        rowInRange++;
        totalEvaluated++;
        totalInRange++;
        bucket.evaluatedCount++;
        bucket.inRangeCount++;
      } else if (evalRes.verdict === 'beat') {
        rowEvaluated++;
        rowBeat++;
        totalEvaluated++;
        totalBeat++;
        bucket.evaluatedCount++;
        bucket.beatCount++;
      } else if (evalRes.verdict === 'missed') {
        rowEvaluated++;
        rowMissed++;
        totalEvaluated++;
        totalMissed++;
        bucket.evaluatedCount++;
        bucket.missedCount++;
      } else {
        bucket.pendingCount++;
      }

      return {
        metric,
        quarterLabel: q.label,
        quarterEndDate: q.endDate,
        status: evalRes.verdict,
        entryId: matchedEntry.id,
        valueType: matchedEntry.valueType,
        guidanceBasis: matchedEntry.guidanceBasis ?? 'direct',
        ...(matchedEntry.currentRange.rawPhrase
          ? { rawPhrase: matchedEntry.currentRange.rawPhrase }
          : {}),
        guidedRange: matchedEntry.currentRange,
        resolvedRange: evalRes.resolvedRange,
        actual: evalRes.actual,
        variancePct: evalRes.variancePct,
      };
    });

    return {
      metric,
      label,
      cells,
      evaluatedCount: rowEvaluated,
      inRangeCount: rowInRange,
      beatCount: rowBeat,
      missedCount: rowMissed,
    };
  });

  const quarters: GuidanceHeatmapQuarterSummary[] = quarterBuckets.map((b) => {
    let status: HeatmapQuarterStatus = 'untracked';
    if (b.evaluatedCount > 0) {
      if (b.missedCount === b.evaluatedCount) {
        status = 'missed';
      } else if (b.missedCount > 0) {
        status = 'mixed';
      } else if (b.beatCount > b.inRangeCount) {
        status = 'beat';
      } else {
        status = 'in_range';
      }
    } else if (b.pendingCount > 0) {
      status = 'pending';
    }

    return {
      quarterLabel: b.quarterLabel,
      shortLabel: b.shortLabel,
      quarterEndDate: b.quarterEndDate,
      status,
      evaluatedCount: b.evaluatedCount,
      inRangeCount: b.inRangeCount,
      beatCount: b.beatCount,
      missedCount: b.missedCount,
    };
  });

  const strictInRangePct =
    totalEvaluated > 0 ? Math.round((totalInRange / totalEvaluated) * 100) : null;
  const withinOrBeatPct =
    totalEvaluated > 0 ? Math.round(((totalInRange + totalBeat) / totalEvaluated) * 100) : null;

  let reliabilityTier: ReliabilityTier = 'Unrated';
  if (withinOrBeatPct !== null) {
    if (withinOrBeatPct >= 75) reliabilityTier = 'High';
    else if (withinOrBeatPct >= 50) reliabilityTier = 'Moderate';
    else reliabilityTier = 'Low';
  }

  return {
    quarters,
    rows,
    evaluatedCount: totalEvaluated,
    inRangeCount: totalInRange,
    beatCount: totalBeat,
    missedCount: totalMissed,
    strictInRangePct,
    withinOrBeatPct,
    reliabilityTier,
  };
}

/**
 * Computes the 4-quarter Guidance Drift series for a company:
 *   Drift (%) = ((Actual - GuidanceMidpoint) / |GuidanceMidpoint|) * 100
 * For standard higher-is-better metrics, positive drift = Conservative (beat midpoint).
 * For lower-is-better metrics (GNPA, NNPA, Inventory Days, Borrowings), negative drift = Conservative.
 */
export function computeGuidanceDriftSeries(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): GuidanceDriftSeriesData {
  const heatmap = computeGuidanceReliabilityHeatmap(peer, guidance);
  const activeMetrics: GuidanceMetric[] = heatmap.rows.map((r) => r.metric);

  const points: GuidanceDriftQuarterPoint[] = heatmap.quarters.map((q, qIdx) => {
    const point: GuidanceDriftQuarterPoint = {
      quarterLabel: q.quarterLabel,
      shortLabel: q.shortLabel,
      quarterEndDate: q.quarterEndDate,
      sales: null,
      opm: null,
      ebitda: null,
      net_profit: null,
      eps: null,
      capex: null,
      gross_npa: null,
      net_npa: null,
      inventory_days: null,
      borrowings: null,
      details: {},
    };

    for (const row of heatmap.rows) {
      const cell = row.cells[qIdx];
      if (!cell || cell.entryId === null || cell.actual === null || !cell.resolvedRange) {
        continue;
      }
      const mid = cell.resolvedRange.mid;
      const driftPct =
        mid !== 0 ? ROUND1(((cell.actual - mid) / Math.abs(mid)) * 100) : null;

      point[row.metric] = driftPct;
      const detail: GuidanceDriftMetricDetail = {
        metric: row.metric,
        entryId: cell.entryId,
        valueType: cell.valueType ?? 'absolute_cr',
        ...(cell.guidanceBasis ? { guidanceBasis: cell.guidanceBasis } : {}),
        ...(cell.rawPhrase ? { rawPhrase: cell.rawPhrase } : {}),
        guidedLow: cell.resolvedRange.low,
        guidedMid: mid,
        guidedHigh: cell.resolvedRange.high,
        actual: cell.actual,
        driftPct,
        verdict: cell.status === 'untracked' ? 'pending' : cell.status,
      };
      point.details[row.metric] = detail;
    }

    return point;
  });

  const allDrifts: number[] = [];
  const summaries = {} as Record<GuidanceMetric, GuidanceDriftMetricSummary>;

  for (const metric of ALL_GUIDANCE_METRICS) {
    const cfg = GUIDANCE_METRIC_META[metric];
    const metricDrifts = points
      .map((pt) => pt[metric])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    allDrifts.push(...metricDrifts);

    const avgDriftPct =
      metricDrifts.length > 0
        ? ROUND1(metricDrifts.reduce((sum, v) => sum + v, 0) / metricDrifts.length)
        : null;

    let bias: GuidanceDriftMetricSummary['bias'] = 'Unrated';
    if (avgDriftPct !== null) {
      if (cfg.lowerIsBetter) {
        if (avgDriftPct < -1.0) bias = 'Conservative';
        else if (avgDriftPct > 1.0) bias = 'Aggressive';
        else bias = 'Aligned';
      } else {
        if (avgDriftPct > 1.0) bias = 'Conservative';
        else if (avgDriftPct < -1.0) bias = 'Aggressive';
        else bias = 'Aligned';
      }
    }

    summaries[metric] = {
      metric,
      label: cfg.label,
      shortLabel: cfg.shortLabel,
      color: cfg.color,
      evaluatedQuarters: metricDrifts.length,
      avgDriftPct,
      bias,
    };
  }

  const overallAvgDriftPct =
    allDrifts.length > 0
      ? ROUND1(allDrifts.reduce((sum, v) => sum + v, 0) / allDrifts.length)
      : null;

  return {
    points,
    summaries,
    activeMetrics,
    totalEvaluatedPoints: allDrifts.length,
    overallAvgDriftPct,
  };
}

const SCORECARD_CORE_METRICS = ['sales', 'opm', 'ebitda', 'net_profit', 'eps'] as const;

/**
 * Builds an interactive cross-peer Promise-vs-Delivery scorecard summarizing each peer's
 * overall credibility, beat/in-range/miss breakdown across core metrics, average drift %,
 * revision momentum, and last-4-quarter delivery trail.
 */
export function buildCrossPeerGuidanceScorecard(
  peers: CompanyPeerData[],
  guidanceByTicker: Record<string, ManagementGuidance>,
): CrossPeerScorecardRow[] {
  return peers.map((peer) => {
    const guidance = guidanceByTicker[peer.ticker] ?? null;
    const cred = computeGuidanceCredibility(peer, guidance);
    const heatmap = computeGuidanceReliabilityHeatmap(peer, guidance);
    const drift = computeGuidanceDriftSeries(peer, guidance);

    const allEntries = Array.isArray(guidance?.entries)
      ? [...guidance.entries].sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))
      : [];

    const metricVerdicts: CrossPeerScorecardRow['metricVerdicts'] = {};

    for (const metric of SCORECARD_CORE_METRICS) {
      const metricEntries = allEntries.filter((e) => e.metric === metric);
      if (metricEntries.length === 0) continue;

      let evaluated = 0;
      let hits = 0;
      let missed = 0;
      let latestVerdict: GuidanceVerdict = 'pending';
      let latestEntryId: string | null = null;
      let latestPeriodLabel: string | null = null;

      for (const entry of metricEntries) {
        const res = evaluateEntryPromiseVsDelivery(peer, entry, allEntries);
        if (res.verdict === 'beat' || res.verdict === 'in_range') {
          evaluated++;
          hits++;
          latestVerdict = res.verdict;
          latestEntryId = entry.id;
          latestPeriodLabel = entry.periodLabel;
        } else if (res.verdict === 'missed') {
          evaluated++;
          missed++;
          latestVerdict = 'missed';
          latestEntryId = entry.id;
          latestPeriodLabel = entry.periodLabel;
        } else if (latestEntryId === null) {
          latestEntryId = entry.id;
          latestPeriodLabel = entry.periodLabel;
        }
      }

      const cell: CrossPeerScorecardMetricCell = {
        evaluated,
        hits,
        missed,
        latestVerdict,
        latestEntryId,
        latestPeriodLabel,
      };
      metricVerdicts[metric] = cell;
    }

    const quarterVerdicts: CrossPeerScorecardRow['quarterVerdicts'] = heatmap.quarters.map(
      (q, qIdx) => {
        let primaryEntryId: string | null = null;
        for (const row of heatmap.rows) {
          const cell = row.cells[qIdx];
          if (cell?.entryId) {
            primaryEntryId = cell.entryId;
            if (row.metric === 'sales' || row.metric === 'net_profit') break;
          }
        }
        return {
          quarterLabel: q.quarterLabel,
          shortLabel: q.shortLabel,
          quarterEndDate: q.quarterEndDate,
          status: q.status,
          hits: q.inRangeCount + q.beatCount,
          evaluated: q.evaluatedCount,
          primaryEntryId,
        };
      },
    );

    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      horizonLabel: guidance?.horizonLabel ?? null,
      evaluatedCount: cred.evaluatedCount,
      beatCount: cred.beatCount,
      inRangeCount: cred.inRangeCount,
      missedCount: cred.missedCount,
      hitRatePct: cred.hitRatePct,
      strictInRangePct: heatmap.strictInRangePct,
      avgDriftPct: drift.overallAvgDriftPct,
      managementStyle: cred.managementStyle,
      reliabilityTier: heatmap.reliabilityTier,
      netRevisionTrend: cred.netRevisionTrend,
      latestSalesRange: cred.latestSalesGrowthRange,
      metricVerdicts,
      quarterVerdicts,
    };
  });
}

/**
 * Generates up to 3 forward fiscal year Projected columns for the Screener Profit & Loss table
 * strictly from real extracted or analyst-entered guidance (returns [] when unguided).
 */
export function computeProjectedColumnsFromGuidance(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): ProjectedPeriodColumn[] {
  if (!guidance) return [];

  const baseline = getLatestTtmBaseline(peer);
  const basisNote = guidance.isUserCustomized
    ? 'Custom Analyst Guidance'
    : 'Extracted Management Guidance';

  const forwardYearlyEntries = (guidance.entries ?? [])
    .filter((e) => !e.isHistorical && e.frequency === 'yearly')
    .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate));

  // Group forward yearly entries by horizonLabel (capped at 3 forward years)
  const horizonMap = new Map<
    string,
    { periodEndDate: string; entries: GuidancePeriodEntry[] }
  >();

  for (const entry of forwardYearlyEntries) {
    const existing = horizonMap.get(entry.periodLabel);
    if (existing) {
      existing.entries.push(entry);
    } else if (horizonMap.size < 3) {
      horizonMap.set(entry.periodLabel, {
        periodEndDate: entry.periodEndDate,
        entries: [entry],
      });
    }
  }

  // Backward compatibility: if no structured yearly entries exist, check top-level targets
  if (horizonMap.size === 0) {
    const t = guidance.targets;
    const hasAnyTarget =
      t.salesGrowthPct !== null ||
      t.opmPct !== null ||
      t.netProfitGrowthPct !== null ||
      t.epsTarget !== null;
    if (!hasAnyTarget) return [];

    const fallbackDate = resolveGuidancePeriodDate(guidance.horizonLabel || 'FY27E', 'yearly');
    const syntheticEntries: GuidancePeriodEntry[] = [];
    if (t.salesGrowthPct !== null) {
      syntheticEntries.push({
        id: 'legacy-sales',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: guidance.horizonLabel || 'FY27E',
        periodEndDate: fallbackDate,
        valueType: 'growth_pct',
        currentRange: normalizeGuidanceRange(t.salesGrowthPct, t.salesGrowthPct),
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      });
    }
    if (t.opmPct !== null) {
      syntheticEntries.push({
        id: 'legacy-opm',
        metric: 'opm',
        frequency: 'yearly',
        periodLabel: guidance.horizonLabel || 'FY27E',
        periodEndDate: fallbackDate,
        valueType: 'margin_pct',
        currentRange: normalizeGuidanceRange(t.opmPct, t.opmPct),
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      });
    }
    if (t.netProfitGrowthPct !== null) {
      syntheticEntries.push({
        id: 'legacy-pat',
        metric: 'net_profit',
        frequency: 'yearly',
        periodLabel: guidance.horizonLabel || 'FY27E',
        periodEndDate: fallbackDate,
        valueType: 'growth_pct',
        currentRange: normalizeGuidanceRange(t.netProfitGrowthPct, t.netProfitGrowthPct),
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      });
    }
    if (t.epsTarget !== null) {
      syntheticEntries.push({
        id: 'legacy-eps',
        metric: 'eps',
        frequency: 'yearly',
        periodLabel: guidance.horizonLabel || 'FY27E',
        periodEndDate: fallbackDate,
        valueType: 'eps_inr',
        currentRange: normalizeGuidanceRange(t.epsTarget, t.epsTarget),
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      });
    }
    horizonMap.set(guidance.horizonLabel || 'FY27E', {
      periodEndDate: fallbackDate,
      entries: syntheticEntries,
    });
  }

  const columns: ProjectedPeriodColumn[] = [];
  const allEntries = guidance.entries ?? [];
  const emptyRange = (): ProjectedRangeValue => ({ low: null, mid: null, high: null });

  let prevSalesRange: ProjectedRangeValue = {
    low: baseline.sales,
    mid: baseline.sales,
    high: baseline.sales,
  };
  let prevOpRange: ProjectedRangeValue = {
    low: baseline.operatingProfit,
    mid: baseline.operatingProfit,
    high: baseline.operatingProfit,
  };
  let prevNpRange: ProjectedRangeValue = {
    low: baseline.netProfit,
    mid: baseline.netProfit,
    high: baseline.netProfit,
  };
  let prevEpsRange: ProjectedRangeValue = {
    low: baseline.eps,
    mid: baseline.eps,
    high: baseline.eps,
  };

  for (const [horizonLabel, group] of horizonMap.entries()) {
    const salesEntry = group.entries.find((e) => e.metric === 'sales') ?? null;
    const opmEntry = group.entries.find((e) => e.metric === 'opm') ?? null;
    const ebitdaEntry = group.entries.find((e) => e.metric === 'ebitda') ?? null;
    const patEntry = group.entries.find((e) => e.metric === 'net_profit') ?? null;
    const epsEntry = group.entries.find((e) => e.metric === 'eps') ?? null;

    // 1) Sales Range
    let sales: ProjectedRangeValue = emptyRange();
    let salesGrowthRange: ProjectedRangeValue = emptyRange();
    if (salesEntry) {
      if (salesEntry.valueType === 'growth_pct') {
        salesGrowthRange = {
          low: salesEntry.currentRange.low,
          mid: salesEntry.currentRange.mid,
          high: salesEntry.currentRange.high,
        };
        if (prevSalesRange.mid !== null && prevSalesRange.mid > 0) {
          sales = {
            low: Math.round((prevSalesRange.low ?? prevSalesRange.mid) * (1 + salesEntry.currentRange.low / 100)),
            mid: Math.round(prevSalesRange.mid * (1 + salesEntry.currentRange.mid / 100)),
            high: Math.round((prevSalesRange.high ?? prevSalesRange.mid) * (1 + salesEntry.currentRange.high / 100)),
          };
        }
      } else {
        const resolved = resolveEntryToAbsoluteRange(peer, salesEntry, allEntries);
        if (resolved) {
          sales = {
            low: Math.round(resolved.low),
            mid: Math.round(resolved.mid),
            high: Math.round(resolved.high),
          };
          if (prevSalesRange.mid && prevSalesRange.mid > 0) {
            salesGrowthRange = {
              low: ROUND1(((resolved.low - prevSalesRange.mid) / prevSalesRange.mid) * 100),
              mid: ROUND1(((resolved.mid - prevSalesRange.mid) / prevSalesRange.mid) * 100),
              high: ROUND1(((resolved.high - prevSalesRange.mid) / prevSalesRange.mid) * 100),
            };
          }
        }
      }
    } else if (prevSalesRange.mid !== null) {
      sales = { ...prevSalesRange };
    }

    // 2) OPM % & Operating Profit (EBITDA) Range
    let opmPct: ProjectedRangeValue = opmEntry
      ? {
          low: ROUND1(opmEntry.currentRange.low),
          mid: ROUND1(opmEntry.currentRange.mid),
          high: ROUND1(opmEntry.currentRange.high),
        }
      : baseline.opmPct !== null
        ? { low: baseline.opmPct, mid: baseline.opmPct, high: baseline.opmPct }
        : emptyRange();

    // 3) Operating Profit & Expenses (prefer explicit EBITDA guidance when present)
    let operatingProfit: ProjectedRangeValue = emptyRange();
    let expenses: ProjectedRangeValue = emptyRange();
    if (ebitdaEntry) {
      if (ebitdaEntry.valueType === 'growth_pct' && prevOpRange.mid !== null) {
        operatingProfit = {
          low: Math.round((prevOpRange.low ?? prevOpRange.mid) * (1 + ebitdaEntry.currentRange.low / 100)),
          mid: Math.round(prevOpRange.mid * (1 + ebitdaEntry.currentRange.mid / 100)),
          high: Math.round((prevOpRange.high ?? prevOpRange.mid) * (1 + ebitdaEntry.currentRange.high / 100)),
        };
      } else {
        const resolved = resolveEntryToAbsoluteRange(peer, ebitdaEntry, allEntries);
        if (resolved) {
          operatingProfit = {
            low: Math.round(resolved.low),
            mid: Math.round(resolved.mid),
            high: Math.round(resolved.high),
          };
        }
      }
      if (!opmEntry && sales.mid && sales.mid > 0 && operatingProfit.mid !== null) {
        opmPct = {
          low:
            sales.low && operatingProfit.low !== null
              ? ROUND1((operatingProfit.low / sales.low) * 100)
              : null,
          mid: ROUND1((operatingProfit.mid / sales.mid) * 100),
          high:
            sales.high && operatingProfit.high !== null
              ? ROUND1((operatingProfit.high / sales.high) * 100)
              : null,
        };
      }
      if (sales.mid !== null && operatingProfit.mid !== null) {
        expenses = {
          low:
            sales.low !== null && operatingProfit.low !== null
              ? Math.round(sales.low - operatingProfit.low)
              : null,
          mid: Math.round(sales.mid - operatingProfit.mid),
          high:
            sales.high !== null && operatingProfit.high !== null
              ? Math.round(sales.high - operatingProfit.high)
              : null,
        };
      }
    } else if (sales.mid !== null && opmPct.mid !== null) {
      operatingProfit = {
        low:
          sales.low !== null && opmPct.low !== null
            ? Math.round((sales.low * opmPct.low) / 100)
            : null,
        mid: Math.round((sales.mid * opmPct.mid) / 100),
        high:
          sales.high !== null && opmPct.high !== null
            ? Math.round((sales.high * opmPct.high) / 100)
            : null,
      };
      expenses = {
        low:
          sales.low !== null && operatingProfit.low !== null
            ? Math.round(sales.low - operatingProfit.low)
            : null,
        mid: Math.round(sales.mid - (operatingProfit.mid ?? 0)),
        high:
          sales.high !== null && operatingProfit.high !== null
            ? Math.round(sales.high - operatingProfit.high)
            : null,
      };
    }

    // 4) Net Profit Range
    let netProfit: ProjectedRangeValue = emptyRange();
    if (patEntry) {
      if (patEntry.valueType === 'growth_pct' && prevNpRange.mid !== null) {
        const baseL = prevNpRange.low ?? prevNpRange.mid;
        const baseH = prevNpRange.high ?? prevNpRange.mid;
        netProfit = {
          low: Math.round(baseL * (1 + patEntry.currentRange.low / 100)),
          mid: Math.round(prevNpRange.mid * (1 + patEntry.currentRange.mid / 100)),
          high: Math.round(baseH * (1 + patEntry.currentRange.high / 100)),
        };
      } else {
        const resolved = resolveEntryToAbsoluteRange(peer, patEntry, allEntries);
        if (resolved) {
          netProfit = {
            low: Math.round(resolved.low),
            mid: Math.round(resolved.mid),
            high: Math.round(resolved.high),
          };
        }
      }
    } else if (
      prevNpRange.mid !== null &&
      prevOpRange.mid !== null &&
      prevOpRange.mid > 0 &&
      operatingProfit.mid !== null
    ) {
      const ratioL =
        operatingProfit.low !== null && prevOpRange.low && prevOpRange.low > 0
          ? operatingProfit.low / prevOpRange.low
          : operatingProfit.mid / prevOpRange.mid;
      const ratioM = operatingProfit.mid / prevOpRange.mid;
      const ratioH =
        operatingProfit.high !== null && prevOpRange.high && prevOpRange.high > 0
          ? operatingProfit.high / prevOpRange.high
          : operatingProfit.mid / prevOpRange.mid;
      netProfit = {
        low: Math.round((prevNpRange.low ?? prevNpRange.mid) * ratioL),
        mid: Math.round(prevNpRange.mid * ratioM),
        high: Math.round((prevNpRange.high ?? prevNpRange.mid) * ratioH),
      };
    }

    // 5) EPS Range
    let eps: ProjectedRangeValue = emptyRange();
    if (epsEntry) {
      if (epsEntry.valueType === 'growth_pct' && prevEpsRange.mid !== null) {
        eps = {
          low: ROUND2((prevEpsRange.low ?? prevEpsRange.mid) * (1 + epsEntry.currentRange.low / 100)),
          mid: ROUND2(prevEpsRange.mid * (1 + epsEntry.currentRange.mid / 100)),
          high: ROUND2((prevEpsRange.high ?? prevEpsRange.mid) * (1 + epsEntry.currentRange.high / 100)),
        };
      } else {
        const resolved = resolveEntryToAbsoluteRange(peer, epsEntry, allEntries);
        if (resolved) {
          eps = {
            low: ROUND2(resolved.low),
            mid: ROUND2(resolved.mid),
            high: ROUND2(resolved.high),
          };
        }
      }
    } else if (
      prevEpsRange.mid !== null &&
      prevNpRange.mid !== null &&
      prevNpRange.mid !== 0 &&
      netProfit.mid !== null
    ) {
      eps = {
        low:
          netProfit.low !== null
            ? ROUND2((prevEpsRange.low ?? prevEpsRange.mid) * (netProfit.low / (prevNpRange.low || prevNpRange.mid)))
            : null,
        mid: ROUND2(prevEpsRange.mid * (netProfit.mid / prevNpRange.mid)),
        high:
          netProfit.high !== null
            ? ROUND2((prevEpsRange.high ?? prevEpsRange.mid) * (netProfit.high / (prevNpRange.high || prevNpRange.mid)))
            : null,
      };
    }

    // Latest revision direction across this horizon's entries (preferring non-initial raised/lowered updates)
    const entryDirections = [salesEntry, ebitdaEntry, patEntry, opmEntry, epsEntry]
      .filter((e): e is GuidancePeriodEntry => Boolean(e))
      .map((e) => recomputeRevisionDirections(e.revisions).slice(-1)[0]?.direction ?? null)
      .filter((d): d is GuidanceRevisionDirection => Boolean(d));

    const latestDirection: GuidanceRevisionDirection | null =
      entryDirections.find((d) => d === 'raised' || d === 'lowered') ??
      entryDirections.find((d) => d !== 'initial') ??
      entryDirections[0] ??
      null;

    columns.push({
      horizonLabel,
      periodEndDate: group.periodEndDate,
      basisNote,
      sales,
      expenses,
      operatingProfit,
      opmPct,
      netProfit,
      eps,
      salesGrowthRange,
      latestDirection,
    });

    if (sales.mid !== null) prevSalesRange = sales;
    if (operatingProfit.mid !== null) prevOpRange = operatingProfit;
    if (netProfit.mid !== null) prevNpRange = netProfit;
    if (eps.mid !== null) prevEpsRange = eps;
  }

  return columns;
}

/**
 * Computes Forward P/E and Forward EV/EBITDA multiples per guided forward FY horizon
 * using current Market Cap / CMP + Latest Borrowings (or guided debt) and cascading
 * forward projections derived from management guidance.
 */
export function computePeerForwardValuation(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): PeerForwardValuationSummary {
  const isBank = isBankOrFinancePeer(peer);
  const trailingEvEbitda = computeTrailingEvEbitda(peer);
  const mcapCr =
    peer.screener.topRatios.marketCapCr !== null &&
    Number.isFinite(peer.screener.topRatios.marketCapCr) &&
    peer.screener.topRatios.marketCapCr > 0
      ? peer.screener.topRatios.marketCapCr
      : null;
  const currentPrice =
    peer.latestPrice !== null && Number.isFinite(peer.latestPrice) && peer.latestPrice > 0
      ? peer.latestPrice
      : peer.screener.topRatios.currentPrice !== null &&
          Number.isFinite(peer.screener.topRatios.currentPrice) &&
          peer.screener.topRatios.currentPrice > 0
        ? peer.screener.topRatios.currentPrice
        : null;
  const latestBorrowings = getLatestBorrowingsCr(peer);
  const enterpriseValueCr =
    !isBank && mcapCr !== null ? ROUND2(mcapCr + Math.max(0, latestBorrowings ?? 0)) : null;

  const cols = computeProjectedColumnsFromGuidance(peer, guidance);
  if (cols.length === 0) {
    return {
      horizonLabel: null,
      forwardPe: null,
      forwardEvEbitda: null,
      trailingEvEbitda,
      marketCapCr: mcapCr,
      enterpriseValueCr,
      horizons: [],
    };
  }

  const normalizeMultipleRange = (
    rawA: number | null,
    rawMid: number | null,
    rawB: number | null,
    maxValid: number,
  ): ForwardValuationRange | null => {
    if (rawMid === null || !Number.isFinite(rawMid) || rawMid <= 0 || rawMid > maxValid) {
      return null;
    }
    const candidates = [rawA, rawMid, rawB].filter(
      (v): v is number => v !== null && Number.isFinite(v) && v > 0 && v <= maxValid,
    );
    const low = ROUND2(Math.min(...candidates, rawMid));
    const high = ROUND2(Math.max(...candidates, rawMid));
    return {
      low,
      mid: ROUND2(rawMid),
      high,
    };
  };

  const allEntries = guidance?.entries ?? [];
  const horizons: ForwardValuationHorizon[] = cols.map((col) => {
    // 1) Forward P/E: prefer Price / Guided EPS; fallback to Market Cap / Guided PAT
    let forwardPe: ForwardValuationRange | null = null;
    let peBasis = '';

    if (currentPrice !== null && col.eps.mid !== null && col.eps.mid > 0.05) {
      const midPe = currentPrice / col.eps.mid;
      const fromHighEps =
        col.eps.high !== null && col.eps.high > 0.05 ? currentPrice / col.eps.high : midPe;
      const fromLowEps =
        col.eps.low !== null && col.eps.low > 0.05 ? currentPrice / col.eps.low : midPe;
      forwardPe = normalizeMultipleRange(fromHighEps, midPe, fromLowEps, 500);
      if (forwardPe) {
        peBasis = `CMP ₹${ROUND1(currentPrice)} ÷ ${col.horizonLabel} EPS ₹${ROUND1(col.eps.mid)}`;
      }
    } else if (mcapCr !== null && col.netProfit.mid !== null && col.netProfit.mid > 0.5) {
      const midPe = mcapCr / col.netProfit.mid;
      const fromHighPat =
        col.netProfit.high !== null && col.netProfit.high > 0.5
          ? mcapCr / col.netProfit.high
          : midPe;
      const fromLowPat =
        col.netProfit.low !== null && col.netProfit.low > 0.5
          ? mcapCr / col.netProfit.low
          : midPe;
      forwardPe = normalizeMultipleRange(fromHighPat, midPe, fromLowPat, 500);
      if (forwardPe) {
        peBasis = `MCap ₹${Math.round(mcapCr)} Cr ÷ ${col.horizonLabel} PAT ₹${Math.round(col.netProfit.mid)} Cr`;
      }
    }

    // 2) Forward EV/EBITDA (non-bank peers only)
    let forwardEvEbitda: ForwardValuationRange | null = null;
    let evBasis = '';

    if (!isBank && mcapCr !== null && col.operatingProfit.mid !== null && col.operatingProfit.mid > 0) {
      // Check if management guided borrowings for this horizon; else use latest borrowings
      const debtEntry = allEntries.find(
        (e) =>
          !e.isHistorical &&
          e.metric === 'borrowings' &&
          e.periodLabel.toLowerCase() === col.horizonLabel.toLowerCase(),
      );
      const resolvedDebt = debtEntry
        ? resolveEntryToAbsoluteRange(peer, debtEntry, allEntries)?.mid ?? latestBorrowings ?? 0
        : latestBorrowings ?? 0;
      const horizonEv = Math.max(0, mcapCr + Math.max(0, resolvedDebt));
      const midEv = horizonEv / col.operatingProfit.mid;
      const fromHighEbitda =
        col.operatingProfit.high !== null && col.operatingProfit.high > 0
          ? horizonEv / col.operatingProfit.high
          : midEv;
      const fromLowEbitda =
        col.operatingProfit.low !== null && col.operatingProfit.low > 0
          ? horizonEv / col.operatingProfit.low
          : midEv;
      forwardEvEbitda = normalizeMultipleRange(fromHighEbitda, midEv, fromLowEbitda, 250);
      if (forwardEvEbitda) {
        evBasis = `EV ₹${Math.round(horizonEv)} Cr ÷ ${col.horizonLabel} EBITDA ₹${Math.round(col.operatingProfit.mid)} Cr`;
      }
    }

    const basisNote = [peBasis, evBasis].filter(Boolean).join(' · ') || col.basisNote;

    return {
      horizonLabel: col.horizonLabel,
      periodEndDate: col.periodEndDate,
      forwardPe,
      forwardEvEbitda,
      projectedEpsMid: col.eps.mid,
      projectedNetProfitMid: col.netProfit.mid,
      projectedEbitdaMid: col.operatingProfit.mid,
      basisNote,
    };
  });

  const primaryHorizon =
    horizons.find((h) => h.forwardPe !== null || h.forwardEvEbitda !== null) ?? horizons[0] ?? null;

  return {
    horizonLabel: primaryHorizon?.horizonLabel ?? null,
    forwardPe: primaryHorizon?.forwardPe ?? null,
    forwardEvEbitda: primaryHorizon?.forwardEvEbitda ?? null,
    trailingEvEbitda,
    marketCapCr: mcapCr,
    enterpriseValueCr,
    horizons,
  };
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

/**
 * Keeps top-level legacy `horizonLabel` and `targets` synchronized with the structured `entries`
 * so summary components and older payloads interoperate seamlessly.
 */
export function syncGuidanceSummaryFromEntries(
  guidance: ManagementGuidance,
): ManagementGuidance {
  const entries = (guidance.entries ?? []).map((entry) => {
    const normalizedRevs = (entry.revisions ?? []).map((rev) => {
      const parsedSpk = parseSpeakerAttribution(
        rev.speaker,
        rev.speakerName,
        rev.speakerDesignation,
      );
      return {
        ...rev,
        speaker: parsedSpk.display,
        ...(parsedSpk.speakerName ? { speakerName: parsedSpk.speakerName } : {}),
        ...(parsedSpk.speakerDesignation
          ? { speakerDesignation: parsedSpk.speakerDesignation }
          : {}),
        ...(rev.guidanceBasis ? { guidanceBasis: rev.guidanceBasis } : {}),
        ...(rev.derivationBasis?.trim()
          ? { derivationBasis: rev.derivationBasis.trim() }
          : {}),
      };
    });
    const orderedRevs = recomputeRevisionDirections(normalizedRevs);
    const latest = orderedRevs[orderedRevs.length - 1];
    const currentRange = latest
      ? normalizeGuidanceRange(
          latest.low,
          latest.high,
          latest.mid,
          latest.rawPhrase ?? entry.currentRange.rawPhrase,
        )
      : normalizeGuidanceRange(
          entry.currentRange.low,
          entry.currentRange.high,
          entry.currentRange.mid,
          entry.currentRange.rawPhrase,
        );
    const resolvedBasis: GuidanceBasis =
      entry.guidanceBasis ?? latest?.guidanceBasis ?? 'direct';
    const resolvedDerivation =
      entry.derivationBasis?.trim() || latest?.derivationBasis?.trim() || undefined;
    return {
      ...entry,
      periodEndDate:
        entry.periodEndDate || resolveGuidancePeriodDate(entry.periodLabel, entry.frequency),
      guidanceBasis: resolvedBasis,
      ...(resolvedDerivation ? { derivationBasis: resolvedDerivation } : {}),
      currentRange,
      revisions: orderedRevs,
    };
  });

  const normalizedDrivers = (guidance.drivers ?? []).map((drv) => {
    const parsedSpk = parseSpeakerAttribution(
      drv.speaker,
      drv.speakerName,
      drv.speakerDesignation,
    );
    return {
      ...drv,
      speaker: parsedSpk.display,
      ...(parsedSpk.speakerName ? { speakerName: parsedSpk.speakerName } : {}),
      ...(parsedSpk.speakerDesignation
        ? { speakerDesignation: parsedSpk.speakerDesignation }
        : {}),
    };
  });

  const forwardYearly = entries
    .filter((e) => !e.isHistorical && e.frequency === 'yearly')
    .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate));

  const nearestSales = forwardYearly.find((e) => e.metric === 'sales' && e.valueType === 'growth_pct');
  const nearestOpm = forwardYearly.find((e) => e.metric === 'opm');
  const nearestPat = forwardYearly.find((e) => e.metric === 'net_profit' && e.valueType === 'growth_pct');
  const nearestEps = forwardYearly.find((e) => e.metric === 'eps' && e.valueType === 'eps_inr');

  const uniqueHorizons = Array.from(new Set(forwardYearly.map((e) => e.periodLabel)));
  const horizonLabel =
    uniqueHorizons.length > 1
      ? `${uniqueHorizons[0]}–${uniqueHorizons[uniqueHorizons.length - 1]}`
      : uniqueHorizons[0] || guidance.horizonLabel || 'FY27E';

  return {
    ...guidance,
    horizonLabel,
    entries,
    drivers: normalizedDrivers,
    targets: {
      salesGrowthPct: nearestSales ? nearestSales.currentRange.mid : guidance.targets.salesGrowthPct,
      opmPct: nearestOpm ? nearestOpm.currentRange.mid : guidance.targets.opmPct,
      netProfitGrowthPct: nearestPat ? nearestPat.currentRange.mid : guidance.targets.netProfitGrowthPct,
      epsTarget: nearestEps ? nearestEps.currentRange.mid : guidance.targets.epsTarget,
    },
  };
}

/**
 * Normalizes any incoming ManagementGuidance object (including legacy v1 objects without entries/drivers)
 * into a clean v2 ManagementGuidance record.
 */
export function normalizeManagementGuidance(raw: ManagementGuidance): ManagementGuidance {
  const base: ManagementGuidance = {
    ticker: String(raw.ticker || '').toUpperCase().trim(),
    companyName: String(raw.companyName || raw.ticker || '').trim(),
    horizonLabel: String(raw.horizonLabel || 'FY27E').trim(),
    targets: {
      salesGrowthPct: raw.targets?.salesGrowthPct ?? null,
      opmPct: raw.targets?.opmPct ?? null,
      netProfitGrowthPct: raw.targets?.netProfitGrowthPct ?? null,
      epsTarget: raw.targets?.epsTarget ?? null,
    },
    entries: Array.isArray(raw.entries) ? raw.entries : [],
    drivers: Array.isArray(raw.drivers) ? raw.drivers : [],
    statements: Array.isArray(raw.statements) ? raw.statements : [],
    sources: Array.isArray(raw.sources) ? raw.sources : [],
    sourceSummary: String(raw.sourceSummary || 'Management commentary'),
    extractedAt: raw.extractedAt || new Date().toISOString(),
    isUserCustomized: Boolean(raw.isUserCustomized),
  };

  return syncGuidanceSummaryFromEntries(base);
}

/**
 * Non-destructively merges incoming guidance (from AI re-scan or external LLM import)
 * into an existing ManagementGuidance record so prior manual entries, revision trails,
 * and derivation notes are preserved rather than wiped out.
 */
export function mergeManagementGuidance(
  existing: ManagementGuidance | undefined,
  incoming: ManagementGuidance,
): ManagementGuidance {
  if (!existing) {
    return normalizeManagementGuidance(incoming);
  }

  const base = normalizeManagementGuidance(existing);
  const next = normalizeManagementGuidance(incoming);

  // 1) Merge entries by (metric, frequency, periodEndDate)
  const entryKey = (e: GuidancePeriodEntry) =>
    `${e.metric}::${e.frequency}::${e.periodEndDate}`;
  const revKey = (r: GuidanceRevisionSnapshot) =>
    `${r.reportedDate}::${r.asOfQuarter.toLowerCase().trim()}::${r.sourceType}`;

  const mergedEntryMap = new Map<string, GuidancePeriodEntry>();
  for (const e of base.entries) {
    mergedEntryMap.set(entryKey(e), {
      ...e,
      revisions: [...e.revisions],
      derivedFromDriverIds: [...e.derivedFromDriverIds],
    });
  }

  for (const inc of next.entries) {
    const key = entryKey(inc);
    const prev = mergedEntryMap.get(key);
    if (!prev) {
      mergedEntryMap.set(key, inc);
      continue;
    }

    // Merge revisions chronologically without duplicating same reportedDate+asOfQuarter+sourceType
    const revMap = new Map<string, GuidanceRevisionSnapshot>();
    for (const r of prev.revisions) {
      revMap.set(revKey(r), r);
    }
    for (const r of inc.revisions) {
      const rk = revKey(r);
      const existingRev = revMap.get(rk);
      if (!existingRev) {
        revMap.set(rk, r);
      } else {
        // Enrich existing snapshot with newly parsed structured fields if previously missing
        revMap.set(rk, {
          ...existingRev,
          ...r,
          id: existingRev.id,
          derivationBasis: r.derivationBasis || existingRev.derivationBasis,
          speakerName: r.speakerName || existingRev.speakerName,
          speakerDesignation: r.speakerDesignation || existingRev.speakerDesignation,
        });
      }
    }

    const mergedRevs = recomputeRevisionDirections(Array.from(revMap.values()));
    const latest = mergedRevs[mergedRevs.length - 1];
    const mergedDriverIds = Array.from(
      new Set([...prev.derivedFromDriverIds, ...inc.derivedFromDriverIds]),
    );

    mergedEntryMap.set(key, {
      ...prev,
      periodLabel: inc.periodLabel || prev.periodLabel,
      valueType: inc.valueType || prev.valueType,
      isHistorical: prev.isHistorical || inc.isHistorical,
      guidanceBasis:
        inc.guidanceBasis === 'direct' || prev.guidanceBasis === 'direct'
          ? inc.guidanceBasis ?? prev.guidanceBasis ?? 'direct'
          : 'estimated',
      derivationBasis: inc.derivationBasis || prev.derivationBasis,
      currentRange: latest
        ? normalizeGuidanceRange(
            latest.low,
            latest.high,
            latest.mid,
            latest.rawPhrase ?? inc.currentRange.rawPhrase ?? prev.currentRange.rawPhrase,
          )
        : inc.currentRange,
      derivedFromDriverIds: mergedDriverIds,
      revisions: mergedRevs,
    });
  }

  // 2) Merge drivers by normalized (driverName, sourceDate)
  const drvKey = (d: GuidanceDriverReference) =>
    `${d.driverName.toLowerCase().trim()}::${d.sourceDate}`;
  const driverMap = new Map<string, GuidanceDriverReference>();
  for (const d of base.drivers) {
    driverMap.set(drvKey(d), d);
  }
  for (const d of next.drivers) {
    const dk = drvKey(d);
    if (!driverMap.has(dk)) {
      driverMap.set(dk, d);
    }
  }

  // 3) Merge statements (deduped)
  const statements = Array.from(new Set([...next.statements, ...base.statements])).slice(0, 10);

  // 4) Merge sources (deduped by URL)
  const seenUrls = new Set<string>();
  const sources = [...next.sources, ...base.sources].filter((s) => {
    if (!s.url || seenUrls.has(s.url)) return false;
    seenUrls.add(s.url);
    return true;
  }).slice(0, 14);

  return normalizeManagementGuidance({
    ...base,
    companyName: next.companyName || base.companyName,
    sourceSummary: next.sourceSummary || base.sourceSummary,
    extractedAt: next.extractedAt || new Date().toISOString(),
    isUserCustomized: Boolean(base.isUserCustomized || next.isUserCustomized),
    entries: Array.from(mergedEntryMap.values()),
    drivers: Array.from(driverMap.values()),
    statements,
    sources,
  });
}

function resolveGuidanceOrigin(
  origin: GuidanceOrigin | undefined,
  fallback: GuidanceOrigin,
): GuidanceOrigin {
  if (origin === 'ai_web' || origin === 'manual' || origin === 'document') {
    return origin;
  }
  return fallback;
}

/**
 * Replaces only prior AI web-fetched guidance (`origin === 'ai_web'`), while preserving
 * all `manual` and `document` entries/drivers intact. Also returns the replaced prior AI
 * snapshot so the database can archive it before overwriting.
 */
export function replaceAiGuidancePreservingManual(
  existing: ManagementGuidance | null | undefined,
  incomingAi: ManagementGuidance,
  nowIso = new Date().toISOString(),
): {
  merged: ManagementGuidance;
  archivedAiSnapshot: GuidanceArchiveSnapshot | null;
} {
  const normalizedIncoming = normalizeManagementGuidance(incomingAi);
  const incomingEntries: GuidancePeriodEntry[] = normalizedIncoming.entries.map((entry) => ({
    ...entry,
    origin: 'ai_web',
  }));
  const incomingDrivers: GuidanceDriverReference[] = normalizedIncoming.drivers.map((driver) => ({
    ...driver,
    origin: 'ai_web',
  }));

  if (!existing) {
    return {
      merged: syncGuidanceSummaryFromEntries({
        ...normalizedIncoming,
        entries: incomingEntries,
        drivers: incomingDrivers,
        aiFetchedAt: normalizedIncoming.extractedAt || nowIso,
        extractedAt: normalizedIncoming.extractedAt || nowIso,
        isUserCustomized: false,
      }),
      archivedAiSnapshot: null,
    };
  }

  const normalizedExisting = normalizeManagementGuidance(existing);
  const defaultExistingOrigin: GuidanceOrigin = normalizedExisting.isUserCustomized
    ? 'manual'
    : 'ai_web';

  const priorAiEntries: GuidancePeriodEntry[] = [];
  const preservedManualEntries: GuidancePeriodEntry[] = [];
  for (const entry of normalizedExisting.entries) {
    const origin = resolveGuidanceOrigin(entry.origin, defaultExistingOrigin);
    if (origin === 'manual' || origin === 'document') {
      preservedManualEntries.push({ ...entry, origin });
    } else {
      priorAiEntries.push({ ...entry, origin: 'ai_web' });
    }
  }

  const priorAiDrivers: GuidanceDriverReference[] = [];
  const preservedManualDrivers: GuidanceDriverReference[] = [];
  for (const driver of normalizedExisting.drivers) {
    const origin = resolveGuidanceOrigin(driver.origin, defaultExistingOrigin);
    if (origin === 'manual' || origin === 'document') {
      preservedManualDrivers.push({ ...driver, origin });
    } else {
      priorAiDrivers.push({ ...driver, origin: 'ai_web' });
    }
  }

  const hasPriorAiContent =
    priorAiEntries.length > 0 ||
    priorAiDrivers.length > 0 ||
    normalizedExisting.statements.length > 0 ||
    normalizedExisting.sources.length > 0;

  const archivedAiSnapshot: GuidanceArchiveSnapshot | null = hasPriorAiContent
    ? {
        id: `gsnap-${normalizedExisting.ticker}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ticker: normalizedExisting.ticker,
        aiFetchedAt: normalizedExisting.aiFetchedAt ?? normalizedExisting.extractedAt ?? null,
        archivedAt: nowIso,
        entryCount: priorAiEntries.length,
        reason: 'pre_refetch_archive',
        horizonLabel: normalizedExisting.horizonLabel,
        sourceSummary: normalizedExisting.sourceSummary,
        entries: priorAiEntries,
        drivers: priorAiDrivers,
        statements: normalizedExisting.statements,
        sources: normalizedExisting.sources,
      }
    : null;

  const merged = syncGuidanceSummaryFromEntries({
    ...normalizedIncoming,
    ticker: normalizedExisting.ticker || normalizedIncoming.ticker,
    companyName: normalizedIncoming.companyName || normalizedExisting.companyName,
    entries: [...incomingEntries, ...preservedManualEntries],
    drivers: [...incomingDrivers, ...preservedManualDrivers],
    aiFetchedAt: normalizedIncoming.extractedAt || nowIso,
    extractedAt: normalizedIncoming.extractedAt || nowIso,
    isUserCustomized: preservedManualEntries.length > 0 || preservedManualDrivers.length > 0,
  });

  return { merged, archivedAiSnapshot };
}

/**
 * Restores an archived AI guidance snapshot while keeping all current manual and document entries.
 */
export function restoreAiGuidanceSnapshot(
  current: ManagementGuidance | null | undefined,
  snapshot: GuidanceArchiveSnapshot,
  nowIso = new Date().toISOString(),
): ManagementGuidance {
  const restoredAsAi: ManagementGuidance = {
    ticker: snapshot.ticker,
    companyName: current?.companyName || snapshot.ticker,
    horizonLabel: snapshot.horizonLabel || current?.horizonLabel || 'FY27E',
    targets: {
      salesGrowthPct: null,
      opmPct: null,
      netProfitGrowthPct: null,
      epsTarget: null,
    },
    entries: snapshot.entries.map((e) => ({ ...e, origin: 'ai_web' as const })),
    drivers: snapshot.drivers.map((d) => ({ ...d, origin: 'ai_web' as const })),
    statements: snapshot.statements ?? [],
    sources: snapshot.sources ?? [],
    sourceSummary: snapshot.sourceSummary || current?.sourceSummary || 'Restored AI guidance snapshot',
    extractedAt: snapshot.aiFetchedAt || nowIso,
    aiFetchedAt: snapshot.aiFetchedAt || nowIso,
  };

  return replaceAiGuidancePreservingManual(current, restoredAsAi, nowIso).merged;
}

export interface GuidanceExportBundle {
  schemaVersion: number;
  exportedAt: string;
  guidanceByTicker: Record<string, ManagementGuidance>;
}

export function loadStoredGuidanceMap(): Record<string, ManagementGuidance> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(GUIDANCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      const { guidanceByTicker } = parseImportedGuidancePayload(parsed);
      return guidanceByTicker;
    }
    // Seamless one-time migration from legacy storage keys (peerpace:guidance:v2 -> peerlens:guidance:v2)
    for (const legacyKey of LEGACY_GUIDANCE_STORAGE_KEYS) {
      const legacyRaw = window.localStorage.getItem(legacyKey);
      if (!legacyRaw) continue;
      const legacyParsed = JSON.parse(legacyRaw) as unknown;
      const { guidanceByTicker } = parseImportedGuidancePayload(legacyParsed);
      saveStoredGuidanceMap(guidanceByTicker);
      return guidanceByTicker;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveStoredGuidanceMap(
  guidanceByTicker: Record<string, ManagementGuidance>,
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const bundle: GuidanceExportBundle = {
      schemaVersion: GUIDANCE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      guidanceByTicker,
    };
    window.localStorage.setItem(GUIDANCE_STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function createGuidanceExportJson(
  guidanceByTicker: Record<string, ManagementGuidance>,
): string {
  const bundle: GuidanceExportBundle = {
    schemaVersion: GUIDANCE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    guidanceByTicker,
  };
  return JSON.stringify(bundle, null, 2);
}

/**
 * Validates and parses an imported JSON payload (either a GuidanceExportBundle or a direct
 * Record<ticker, ManagementGuidance> map). Throws a clear user-facing error on invalid JSON.
 */
export function parseImportedGuidancePayload(input: unknown): {
  guidanceByTicker: Record<string, ManagementGuidance>;
  importedCount: number;
} {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid JSON structure: expected an EquityPeerPace guidance backup object.');
  }

  const obj = input as Record<string, unknown>;
  const candidateMap =
    obj.guidanceByTicker && typeof obj.guidanceByTicker === 'object' && !Array.isArray(obj.guidanceByTicker)
      ? (obj.guidanceByTicker as Record<string, unknown>)
      : obj;

  const result: Record<string, ManagementGuidance> = {};
  let importedCount = 0;

  for (const [rawKey, value] of Object.entries(candidateMap)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const item = value as Partial<ManagementGuidance>;
    const ticker = String(item.ticker || rawKey).toUpperCase().trim();
    if (!/^[A-Z0-9&-]{1,20}$/.test(ticker)) continue;
    if (!item.targets && !Array.isArray(item.entries) && !Array.isArray(item.drivers)) continue;

    result[ticker] = normalizeManagementGuidance({
      ...(item as ManagementGuidance),
      ticker,
    });
    importedCount++;
  }

  if (importedCount === 0) {
    throw new Error('No valid company guidance records were found in the imported JSON.');
  }

  return { guidanceByTicker: result, importedCount };
}
