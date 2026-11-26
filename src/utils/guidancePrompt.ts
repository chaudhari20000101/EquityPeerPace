import type {
  CompanyPeerData,
  GuidanceDriverReference,
  GuidanceDriverSector,
  GuidanceFrequency,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
  GuidanceSourceCitation,
  GuidanceSourceType,
  GuidanceValueType,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  normalizeGuidanceRange,
  normalizeManagementGuidance,
  parseQualitativeGuidancePhrase,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from './guidance.ts';
import {
  findRowByKeywords,
  getLatestTtmBaseline,
  parsePeriodEndMs,
} from './valuation.ts';

export interface PeerPromptQuarterRow {
  period: string;
  sales: number | null;
  opmPct: number | null;
  netProfit: number | null;
  eps: number | null;
}

export interface PeerPromptContext {
  ticker: string;
  companyName: string;
  latestPrice: number | null;
  ttmSalesCr: number | null;
  ttmOpmPct: number | null;
  ttmNetProfitCr: number | null;
  ttmEps: number | null;
  latestFyLabel: string | null;
  recentQuarters: PeerPromptQuarterRow[];
  targetForwardYears: string[];
}

export interface ParsedCompanyGuidanceSummary {
  ticker: string;
  companyName: string;
  matchedLoadedPeer: boolean;
  historicalEntryCount: number;
  forwardEntryCount: number;
  revisionCount: number;
  driverCount: number;
  sourceCount: number;
  horizonLabel: string;
}

export interface ParsedExternalGuidanceResult {
  guidanceByTicker: Record<string, ManagementGuidance>;
  importedCount: number;
  summaries: ParsedCompanyGuidanceSummary[];
  warnings: string[];
}

function isSafeHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[₹,%]/g, '').replace(/,/g, '').trim();
    if (!cleaned) return null;
    const n = Number.parseFloat(cleaned);
    if (Number.isFinite(n)) return Math.round(n * 100) / 100;
  }
  return null;
}

function sanitizeTickerToken(raw: unknown): string {
  return String(raw ?? '')
    .toUpperCase()
    .trim()
    .replace(/\.(NS|BO)$/i, '');
}

function isValidTickerToken(ticker: string): boolean {
  return /^[A-Z0-9&-]{1,20}$/.test(ticker);
}

function coerceMetric(raw: unknown): GuidanceMetric | null {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'sales' || s === 'revenue' || s === 'topline' || s === 'top_line' || s === 'income') {
    return 'sales';
  }
  if (
    s === 'opm' ||
    s === 'opm_pct' ||
    s === 'opm %' ||
    s === 'ebitda_margin' ||
    s === 'ebitda margin' ||
    s === 'operating_margin' ||
    s === 'margin'
  ) {
    return 'opm';
  }
  if (
    s === 'net_profit' ||
    s === 'net profit' ||
    s === 'pat' ||
    s === 'profit_after_tax' ||
    s === 'net_income'
  ) {
    return 'net_profit';
  }
  if (s === 'eps' || s === 'diluted_eps' || s === 'eps_inr') {
    return 'eps';
  }
  return null;
}

function coerceFrequency(raw: unknown, periodLabel: string): GuidanceFrequency {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'quarterly' || s === 'quarter' || s === 'q') return 'quarterly';
  if (s === 'yearly' || s === 'annual' || s === 'fy' || s === 'year') return 'yearly';
  if (/^Q[1-4]|^(Jan|Feb|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}/i.test(periodLabel.trim())) {
    return 'quarterly';
  }
  return 'yearly';
}

function coerceValueType(raw: unknown, metric: GuidanceMetric): GuidanceValueType {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'growth_pct' || s === 'absolute_cr' || s === 'margin_pct' || s === 'eps_inr') {
    return s;
  }
  if (s.includes('growth') || s.includes('yoy')) return 'growth_pct';
  if (s.includes('margin') || s.includes('opm') || s.includes('ebitda')) return 'margin_pct';
  if (s.includes('abs') || s.includes('cr') || s.includes('crore')) return 'absolute_cr';
  if (s.includes('eps') || s.includes('inr') || s.includes('rs')) return 'eps_inr';
  if (metric === 'opm') return 'margin_pct';
  if (metric === 'eps') return 'eps_inr';
  return 'growth_pct';
}

function coerceSourceType(raw: unknown): GuidanceSourceType {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'concall' || s === 'ppt' || s === 'business_update' || s === 'filing' || s === 'analyst') {
    return s;
  }
  if (s.includes('present') || s.includes('ppt') || s.includes('deck') || s.includes('slide')) {
    return 'ppt';
  }
  if (s.includes('update')) return 'business_update';
  if (s.includes('fil') || s.includes('exchange') || s.includes('bse') || s.includes('nse')) {
    return 'filing';
  }
  if (s.includes('analyst') || s.includes('broker') || s.includes('report')) {
    return 'analyst';
  }
  return 'concall';
}

function coerceSectorType(raw: unknown): GuidanceDriverSector {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'retail' || s === 'manufacturing' || s === 'it_banks' || s === 'general') {
    return s;
  }
  if (s.includes('retail') || s.includes('store') || s.includes('sssg')) return 'retail';
  if (s.includes('manuf') || s.includes('chem') || s.includes('ems') || s.includes('capex')) {
    return 'manufacturing';
  }
  if (s.includes('it') || s.includes('bank') || s.includes('nbfc') || s.includes('nim')) {
    return 'it_banks';
  }
  return 'general';
}

function coerceIsoDate(raw: unknown, fallbackDate: string): string {
  const s = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return fallbackDate;
}

function inferIsHistorical(
  peer: CompanyPeerData | undefined,
  periodEndDate: string,
  frequency: GuidanceFrequency,
): boolean {
  const targetMs = Date.parse(`${periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return false;

  if (peer) {
    const table =
      frequency === 'quarterly' ? peer.screener.quarters : peer.screener.profitLoss;
    let maxReportedMs = 0;
    for (const col of table.columns) {
      const ms = parsePeriodEndMs(col);
      if (ms !== null && ms > maxReportedMs) maxReportedMs = ms;
    }
    if (maxReportedMs > 0) {
      return targetMs <= maxReportedMs + 15 * 24 * 60 * 60 * 1000;
    }
  }

  return targetMs <= Date.now();
}

/**
 * Extracts exact Screener TTM baselines, last 4 reported quarters, and next 3 forward Indian FY labels
 * from a loaded peer so external LLM prompts stay 100% grounded without making any API calls.
 */
export function extractPeerPromptContext(peer: CompanyPeerData): PeerPromptContext {
  const baseline = getLatestTtmBaseline(peer);
  const qTable = peer.screener.quarters;
  const salesRow = findRowByKeywords(qTable, ['sales', 'revenue']);
  const opmRow = findRowByKeywords(qTable, ['opm %', 'financing margin %']);
  const npRow = findRowByKeywords(qTable, ['net profit']);
  const epsRow = findRowByKeywords(qTable, ['eps in rs', 'eps']);

  const datedIndices: number[] = [];
  for (let i = 0; i < qTable.columns.length; i++) {
    if (parsePeriodEndMs(qTable.columns[i]) !== null) {
      datedIndices.push(i);
    }
  }

  const recentQuarters: PeerPromptQuarterRow[] = datedIndices.slice(-4).map((idx) => ({
    period: qTable.columns[idx].trim(),
    sales: salesRow?.values[idx] ?? null,
    opmPct: opmRow?.values[idx] ?? null,
    netProfit: npRow?.values[idx] ?? null,
    eps: epsRow?.values[idx] ?? null,
  }));

  const fyCols = peer.screener.profitLoss.columns.filter((c) => parsePeriodEndMs(c) !== null);
  const latestFyLabel = fyCols.length > 0 ? fyCols[fyCols.length - 1].trim() : null;
  const maxFyMs =
    fyCols.length > 0
      ? Math.max(...fyCols.map((c) => parsePeriodEndMs(c) ?? 0))
      : 0;
  const baseFyYear =
    maxFyMs > 0 ? new Date(maxFyMs).getUTCFullYear() : new Date().getUTCFullYear();

  const toFyLabel = (year: number) => `FY${String(year).slice(-2)}E`;
  const targetForwardYears = [
    toFyLabel(baseFyYear + 1),
    toFyLabel(baseFyYear + 2),
    toFyLabel(baseFyYear + 3),
  ];

  return {
    ticker: peer.ticker,
    companyName: peer.companyName,
    latestPrice: peer.latestPrice,
    ttmSalesCr: baseline.sales,
    ttmOpmPct: baseline.opmPct,
    ttmNetProfitCr: baseline.netProfit,
    ttmEps: baseline.eps,
    latestFyLabel,
    recentQuarters,
    targetForwardYears,
  };
}

function formatPeerContextBlock(ctx: PeerPromptContext): string {
  const baselineParts = [
    ctx.ttmSalesCr != null ? `TTM Sales: ₹${ctx.ttmSalesCr.toLocaleString('en-IN')} Cr` : null,
    ctx.ttmOpmPct != null ? `TTM OPM: ${ctx.ttmOpmPct}%` : null,
    ctx.ttmNetProfitCr != null ? `TTM PAT: ₹${ctx.ttmNetProfitCr.toLocaleString('en-IN')} Cr` : null,
    ctx.ttmEps != null ? `TTM EPS: ₹${ctx.ttmEps}` : null,
    ctx.latestFyLabel ? `Latest Reported FY: ${ctx.latestFyLabel}` : null,
  ].filter(Boolean);

  const quartersLine =
    ctx.recentQuarters.length > 0
      ? ctx.recentQuarters
          .map(
            (q) =>
              `${q.period} (Sales: ${q.sales ?? 'N/A'} Cr, OPM: ${q.opmPct ?? 'N/A'}%, PAT: ${q.netProfit ?? 'N/A'} Cr)`,
          )
          .join(' | ')
      : 'Not available';

  return [
    `Company: ${ctx.companyName} (NSE/BSE Ticker: ${ctx.ticker})`,
    `Screener Baseline: ${baselineParts.length > 0 ? baselineParts.join(' · ') : 'Not provided'}`,
    `Last 4 Reported Quarters (use exact labels for historical Promise vs. Delivery): ${quartersLine}`,
    `Forward Target Fiscal Years (up to 3Y): ${ctx.targetForwardYears.join(', ')}`,
  ].join('\n');
}

function buildSchemaSpecification(exampleTickers: { ticker: string; companyName: string; forwardYears: string[]; sampleQuarter: string }[]): string {
  const exampleEntries = exampleTickers
    .map(({ ticker, companyName, forwardYears, sampleQuarter }) => {
      const fy1 = forwardYears[0] ?? 'FY26E';
      const fy2 = forwardYears[1] ?? 'FY27E';
      return `    "${ticker}": {
      "ticker": "${ticker}",
      "companyName": "${companyName}",
      "horizonLabel": "${fy1}–${fy2}",
      "sourceSummary": "Q3 FY26 Concall & Investor Presentation",
      "statements": [
        "Concise factual management quote or guidance takeaway with quarter reference."
      ],
      "sources": [
        { "title": "Q3 FY26 Earnings Call Transcript / Presentation", "url": "https://..." }
      ],
      "entries": [
        {
          "metric": "sales",
          "frequency": "quarterly",
          "periodLabel": "${sampleQuarter}",
          "valueType": "growth_pct",
          "low": 15,
          "mid": 17.5,
          "high": 20,
          "rawPhrase": "mid-to-high teens revenue growth",
          "isHistorical": true,
          "revisions": [
            {
              "asOfQuarter": "Q1 FY26",
              "reportedDate": "2025-08-08",
              "low": 15,
              "mid": 17.5,
              "high": 20,
              "rawPhrase": "mid-to-high teens revenue growth",
              "speaker": "MD & CEO",
              "sourceType": "concall",
              "sourceTitle": "Q1 FY26 Earnings Call Transcript",
              "sourceUrl": "https://...",
              "quote": "Verbatim or close factual quote of management commentary."
            }
          ]
        },
        {
          "metric": "sales",
          "frequency": "yearly",
          "periodLabel": "${fy1}",
          "valueType": "growth_pct",
          "low": 20,
          "mid": 22.5,
          "high": 25,
          "rawPhrase": "20-25% revenue growth",
          "isHistorical": false,
          "revisions": [
            {
              "asOfQuarter": "Q1 FY26",
              "reportedDate": "2025-08-08",
              "low": 18,
              "mid": 20,
              "high": 22,
              "rawPhrase": "around 20% growth",
              "speaker": "MD & CEO",
              "sourceType": "concall",
              "sourceTitle": "Q1 FY26 Concall",
              "sourceUrl": "https://...",
              "quote": "Initial outlook for ${fy1}."
            },
            {
              "asOfQuarter": "Q3 FY26",
              "reportedDate": "2026-02-06",
              "low": 20,
              "mid": 22.5,
              "high": 25,
              "rawPhrase": "20-25% revenue growth",
              "speaker": "MD & CEO",
              "sourceType": "concall",
              "sourceTitle": "Q3 FY26 Concall",
              "sourceUrl": "https://...",
              "quote": "Raised ${fy1} revenue growth runway after strong festive traction."
            }
          ]
        },
        {
          "metric": "opm",
          "frequency": "yearly",
          "periodLabel": "${fy1}",
          "valueType": "margin_pct",
          "low": 15.0,
          "mid": 15.8,
          "high": 16.5,
          "rawPhrase": "15% to 16.5% EBITDA / OPM margin",
          "isHistorical": false,
          "revisions": [
            {
              "asOfQuarter": "Q3 FY26",
              "reportedDate": "2026-02-06",
              "low": 15.0,
              "mid": 15.8,
              "high": 16.5,
              "rawPhrase": "15% to 16.5% EBITDA margin",
              "speaker": "CFO",
              "sourceType": "concall",
              "sourceTitle": "Q3 FY26 Concall",
              "sourceUrl": "https://...",
              "quote": "Operating leverage expected to hold OPM within 15-16.5%."
            }
          ]
        }
      ],
      "drivers": [
        {
          "sectorType": "retail",
          "driverName": "Store Additions / Capex / Order Book / Deal TCV",
          "guidedRangeText": "Exact guided driver range (e.g. 200-240 stores or ₹1,200 Cr capex at 2x asset turn)",
          "targetMetrics": ["sales", "opm"],
          "derivationNote": "Explain concisely how this operational driver feeds Revenue, OPM, or PAT.",
          "speaker": "MD / CFO",
          "sourceType": "concall",
          "sourceDate": "2026-02-06",
          "sourceTitle": "Q3 FY26 Earnings Call / Investor PPT",
          "sourceUrl": "https://..."
        }
      ]
    }`;
    })
    .join(',\n');

  return `{
  "schemaVersion": 2,
  "guidanceByTicker": {
${exampleEntries}
  }
}`;
}

const CORE_RESEARCH_RULES = `Research & Extraction Rules:
1. USE LIVE WEB SEARCH: Search recent earnings call transcripts (concalls), investor presentations, quarterly business updates, exchange filings (NSE/BSE), and credible management interviews.
2. STRICTLY VERIFIABLE ONLY: Never fabricate guidance numbers or stock price targets. If management does not guide a metric directly (e.g., PAT or EPS), either omit that entry OR derive a transparent range ONLY when explicit unit drivers justify it (and clearly document the derivation in "drivers" and "quote").
3. PAST 4 QUARTERS + FUTURE UP TO 3 YEARS:
   - Include past guidance (matching the exact "Last 4 Reported Quarters" labels above, with "isHistorical": true) wherever management gave prior commentary so we can evaluate Promise vs. Delivery against Screener actuals.
   - Include forward guidance for up to the next 3 fiscal years (e.g., FY26E, FY27E, FY28E, with "isHistorical": false).
4. QUALITATIVE TO LOW / MID / HIGH RANGES:
   - Indian managements often speak qualitatively ("low double-digit", "high single-digit", "mid-teens", "20-25%").
   - Convert transparently to numeric "low", "mid", and "high" bounds AND preserve management's exact words in "rawPhrase" (e.g., low single-digit = 2-4, high single-digit = 7-9, low double-digit = 10-13, mid-teens = 14-16, high-teens = 17-19).
5. Q1 → Q4 GUIDANCE REVISION TRAIL:
   - For each forward period entry, include 1 to 4 chronological snapshots in "revisions" tracking how management revised THAT SAME target period across consecutive quarters (e.g., Q1 → Q2 → Q3 → Q4) so EquityPeerPace can automatically compute Raised / Lowered / Narrowed / Reiterated trails.
6. SECTOR UNIT DRIVER ATTRIBUTION ("drivers"):
   - Capture the explicit operational drivers management guides that feed Sales, OPM, or PAT:
     • Retail: store additions, SSSG % (like-for-like), revenue/sq.ft, retail area expansion
     • Manufacturing / Chemicals / EMS: capex ₹ Cr, asset turn, capacity ramp-up, order book
     • IT / Banks / NBFCs: deal TCV, credit growth %, NIM %, credit cost
   - Include speaker ("who said"), sourceType ("concall" | "ppt" | "business_update" | "filing" | "analyst"), sourceDate (YYYY-MM-DD), sourceTitle, and sourceUrl whenever available.
7. ALLOWED FIELD ENUMS:
   - metric: "sales" | "opm" | "net_profit" | "eps"
   - frequency: "quarterly" | "yearly"
   - valueType: "growth_pct" (YoY % growth) | "margin_pct" (OPM %) | "absolute_cr" (₹ Cr) | "eps_inr" (₹)
   - sourceType: "concall" | "ppt" | "business_update" | "filing" | "analyst"
   - sectorType: "retail" | "manufacturing" | "it_banks" | "general"
8. OUTPUT FORMAT:
   - Return ONLY a single valid JSON object inside a \`\`\`json ... \`\`\` code block matching the schema below (no trailing commas, no comments inside JSON).`;

/**
 * Generates a ready-to-paste web-search LLM research prompt for a single loaded stock.
 */
export function buildSingleStockGuidancePrompt(peer: CompanyPeerData): string {
  const ctx = extractPeerPromptContext(peer);
  const sampleQuarter =
    ctx.recentQuarters[ctx.recentQuarters.length - 1]?.period ?? 'Sep 2025';
  const schema = buildSchemaSpecification([
    {
      ticker: ctx.ticker,
      companyName: ctx.companyName,
      forwardYears: ctx.targetForwardYears,
      sampleQuarter,
    },
  ]);

  return `You are an institutional Indian equity research analyst with live web search access.
Find and structure verifiable management guidance for the following NSE/BSE-listed stock so I can import it directly into my EquityPeerPace guidance tracker.

=== TARGET COMPANY CONTEXT (from Screener.in) ===
${formatPeerContextBlock(ctx)}

=== INSTRUCTIONS ===
${CORE_RESEARCH_RULES}

=== REQUIRED JSON OUTPUT FORMAT ===
\`\`\`json
${schema}
\`\`\``;
}

/**
 * Generates a single consolidated web-search LLM prompt covering all loaded peer stocks at once.
 */
export function buildBatchPeersGuidancePrompt(peers: CompanyPeerData[]): string {
  if (peers.length === 0) return '';
  if (peers.length === 1) return buildSingleStockGuidancePrompt(peers[0]);

  const contexts = peers.map(extractPeerPromptContext);
  const peerBlocks = contexts
    .map((ctx, idx) => `[${idx + 1}/${contexts.length}]\n${formatPeerContextBlock(ctx)}`)
    .join('\n\n');

  const schemaExamples = contexts.slice(0, 2).map((ctx) => ({
    ticker: ctx.ticker,
    companyName: ctx.companyName,
    forwardYears: ctx.targetForwardYears,
    sampleQuarter:
      ctx.recentQuarters[ctx.recentQuarters.length - 1]?.period ?? 'Sep 2025',
  }));
  const tickerList = contexts.map((c) => c.ticker).join(', ');
  const schema = buildSchemaSpecification(schemaExamples);

  return `You are an institutional Indian equity research analyst with live web search access.
Find and structure verifiable management guidance for ALL ${contexts.length} Indian NSE/BSE peer companies below (${tickerList}) so I can batch-import them directly into my EquityPeerPace guidance tracker.

=== TARGET PEER BASKET CONTEXT (from Screener.in) ===
${peerBlocks}

=== INSTRUCTIONS ===
${CORE_RESEARCH_RULES}
9. BATCH COVERAGE: Include a separate key inside "guidanceByTicker" for EACH of the ${contexts.length} tickers (${tickerList}). Use the exact ticker symbols as keys.

=== REQUIRED JSON OUTPUT FORMAT (include all ${contexts.length} tickers under "guidanceByTicker") ===
\`\`\`json
${schema}
\`\`\``;
}

/**
 * Extracts and parses a JSON payload from raw text returned by an external LLM, tolerating
 * markdown ```json ... ``` fences, conversational preamble/outro text, and UTF-8 BOMs.
 */
export function extractRawJsonFromLlmText(rawText: string): unknown {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    throw new Error('Paste JSON output or upload a .json file first.');
  }

  // 1) Try direct JSON parse first
  try {
    return JSON.parse(cleaned) as unknown;
  } catch {
    // Fall through to resilient extraction
  }

  // 2) Try all fenced code blocks (preferring ```json blocks)
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  const fencedCandidates: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(cleaned)) !== null) {
    const inner = match[1]?.trim();
    if (inner) fencedCandidates.push(inner);
  }

  let lastParseError: string | null = null;
  for (const candidate of fencedCandidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch (err) {
      lastParseError = err instanceof Error ? err.message : 'Invalid JSON inside code block';
    }
  }

  // 3) Slice between outermost { ... } or [ ... ]
  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');
  let start = -1;
  let end = -1;

  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    start = firstBrace;
    end = cleaned.lastIndexOf('}');
  } else if (firstBracket !== -1) {
    start = firstBracket;
    end = cleaned.lastIndexOf(']');
  }

  if (start !== -1 && end > start) {
    const sliced = cleaned.slice(start, end + 1);
    try {
      return JSON.parse(sliced) as unknown;
    } catch (err) {
      lastParseError = err instanceof Error ? err.message : 'Malformed JSON payload';
    }
  }

  throw new Error(
    lastParseError
      ? `Could not parse valid JSON (${lastParseError}). Make sure the full JSON response was copied without truncation.`
      : 'No valid JSON object was found. Copy the complete ```json ... ``` block from your LLM response.',
  );
}

function normalizeExternalCompanyObject(
  rawObj: Record<string, unknown>,
  resolvedTicker: string,
  matchedPeer: CompanyPeerData | undefined,
  warnings: string[],
): ManagementGuidance {
  const todayIso = new Date().toISOString().slice(0, 10);
  const companyName =
    typeof rawObj.companyName === 'string' && rawObj.companyName.trim()
      ? rawObj.companyName.trim().slice(0, 120)
      : matchedPeer?.companyName || resolvedTicker;

  // 1) Sources
  const rawSources = Array.isArray(rawObj.sources) ? rawObj.sources : [];
  const seenUrls = new Set<string>();
  const sources: GuidanceSourceCitation[] = [];
  for (const src of rawSources) {
    if (!src || typeof src !== 'object') continue;
    const rec = src as Record<string, unknown>;
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    if (!isSafeHttpUrl(url) || seenUrls.has(url)) continue;
    seenUrls.add(url);
    const fallbackTitle = new URL(url).hostname;
    const title =
      typeof rec.title === 'string' && rec.title.trim()
        ? rec.title.trim().slice(0, 120)
        : fallbackTitle;
    sources.push({ title, url });
    if (sources.length >= 12) break;
  }

  const defaultSourceUrl = sources[0]?.url;
  const sourceSummary =
    typeof rawObj.sourceSummary === 'string' && rawObj.sourceSummary.trim()
      ? rawObj.sourceSummary.trim().slice(0, 220)
      : 'Imported via External LLM Research';

  // 2) Unit Drivers
  const rawDrivers = Array.isArray(rawObj.drivers) ? rawObj.drivers : [];
  const drivers: GuidanceDriverReference[] = [];
  rawDrivers.forEach((rawDrv, idx) => {
    if (!rawDrv || typeof rawDrv !== 'object') return;
    const drv = rawDrv as Record<string, unknown>;
    const driverName = String(drv.driverName ?? drv.name ?? '').trim();
    const guidedRangeText = String(
      drv.guidedRangeText ?? drv.range ?? drv.value ?? '',
    ).trim();
    if (!driverName || !guidedRangeText) return;

    const rawMetrics = Array.isArray(drv.targetMetrics)
      ? drv.targetMetrics
      : typeof drv.targetMetric === 'string'
        ? [drv.targetMetric]
        : ['sales'];
    const targetMetrics = rawMetrics
      .map(coerceMetric)
      .filter((m): m is GuidanceMetric => m !== null);

    const safeUrl = isSafeHttpUrl(drv.sourceUrl)
      ? drv.sourceUrl.trim()
      : defaultSourceUrl;

    const id =
      typeof drv.id === 'string' && drv.id.trim()
        ? drv.id.trim()
        : `drv-ext-${resolvedTicker}-${idx}-${driverName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}`;

    drivers.push({
      id,
      sectorType: coerceSectorType(drv.sectorType ?? drv.sector),
      driverName: driverName.slice(0, 100),
      guidedRangeText: guidedRangeText.slice(0, 140),
      targetMetrics: targetMetrics.length > 0 ? targetMetrics : ['sales'],
      derivationNote: String(
        drv.derivationNote ?? drv.note ?? 'Operational driver supporting top-line / margin trajectory.',
      )
        .trim()
        .slice(0, 280),
      speaker: String(drv.speaker ?? 'Management').trim().slice(0, 80),
      sourceType: coerceSourceType(drv.sourceType),
      sourceDate: coerceIsoDate(drv.sourceDate, todayIso),
      sourceTitle: String(drv.sourceTitle ?? sourceSummary).trim().slice(0, 120),
      ...(safeUrl ? { sourceUrl: safeUrl } : {}),
    });
  });

  // 3) Guidance Period Entries (supports both currentRange:{low,mid,high} and flat low/mid/high)
  const rawEntries = Array.isArray(rawObj.entries) ? rawObj.entries : [];
  const entries: GuidancePeriodEntry[] = [];
  rawEntries.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    const metric = coerceMetric(item.metric);
    const periodLabel = String(item.periodLabel ?? item.period ?? '').trim();
    if (!metric || !periodLabel) {
      warnings.push(`${resolvedTicker}: skipped entry #${idx + 1} (missing valid metric or periodLabel).`);
      return;
    }

    const frequency = coerceFrequency(item.frequency, periodLabel);
    const valueType = coerceValueType(item.valueType, metric);
    const periodEndDate =
      typeof item.periodEndDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.periodEndDate.trim())
        ? item.periodEndDate.trim()
        : resolveGuidancePeriodDate(periodLabel, frequency);

    const nestedRange =
      item.currentRange && typeof item.currentRange === 'object'
        ? (item.currentRange as Record<string, unknown>)
        : null;

    const rawPhraseCandidate =
      (typeof nestedRange?.rawPhrase === 'string' && nestedRange.rawPhrase.trim()) ||
      (typeof item.rawPhrase === 'string' && item.rawPhrase.trim()) ||
      undefined;
    const rawPhrase = rawPhraseCandidate ? rawPhraseCandidate.slice(0, 120) : undefined;

    let low = toFiniteNumberOrNull(nestedRange?.low ?? item.low);
    let mid = toFiniteNumberOrNull(nestedRange?.mid ?? item.mid);
    let high = toFiniteNumberOrNull(nestedRange?.high ?? item.high);

    if (low === null && high === null && mid === null && rawPhrase) {
      const parsedPhrase = parseQualitativeGuidancePhrase(rawPhrase);
      if (parsedPhrase) {
        low = parsedPhrase.low;
        mid = parsedPhrase.mid;
        high = parsedPhrase.high;
      }
    }

    // Parse revision snapshots first so if top-level low/high were omitted, latest revision supplies them
    const rawRevs = Array.isArray(item.revisions) ? item.revisions : [];
    const sanitizedRevs: GuidanceRevisionSnapshot[] = [];

    rawRevs.forEach((rawRev, rIdx) => {
      if (!rawRev || typeof rawRev !== 'object') return;
      const rev = rawRev as Record<string, unknown>;
      const rPhrase =
        typeof rev.rawPhrase === 'string' && rev.rawPhrase.trim()
          ? rev.rawPhrase.trim().slice(0, 120)
          : rawPhrase;

      let rLow = toFiniteNumberOrNull(rev.low);
      let rMid = toFiniteNumberOrNull(rev.mid);
      let rHigh = toFiniteNumberOrNull(rev.high);

      if (rLow === null && rHigh === null && rMid === null && rPhrase) {
        const p = parseQualitativeGuidancePhrase(rPhrase);
        if (p) {
          rLow = p.low;
          rMid = p.mid;
          rHigh = p.high;
        }
      }
      if (rLow === null && rHigh === null && rMid !== null) {
        rLow = rMid;
        rHigh = rMid;
      } else if (rLow !== null && rHigh === null) {
        rHigh = rMid ?? rLow;
      } else if (rHigh !== null && rLow === null) {
        rLow = rMid ?? rHigh;
      }
      if (rLow === null || rHigh === null) return;

      const rNorm = normalizeGuidanceRange(rLow, rHigh, rMid, rPhrase);
      const safeUrl = isSafeHttpUrl(rev.sourceUrl)
        ? rev.sourceUrl.trim()
        : defaultSourceUrl;
      const revId =
        typeof rev.id === 'string' && rev.id.trim()
          ? rev.id.trim()
          : `rev-ext-${resolvedTicker}-${idx}-${rIdx}`;

      sanitizedRevs.push({
        id: revId,
        asOfQuarter: String(rev.asOfQuarter ?? 'Latest Call').trim().slice(0, 36),
        reportedDate: coerceIsoDate(rev.reportedDate, todayIso),
        low: rNorm.low,
        mid: rNorm.mid,
        high: rNorm.high,
        ...(rNorm.rawPhrase ? { rawPhrase: rNorm.rawPhrase } : {}),
        direction: 'initial',
        speaker: String(rev.speaker ?? 'Management').trim().slice(0, 80),
        sourceType: coerceSourceType(rev.sourceType),
        sourceTitle: String(rev.sourceTitle ?? sourceSummary).trim().slice(0, 120),
        ...(safeUrl ? { sourceUrl: safeUrl } : {}),
        quote: String(rev.quote ?? rNorm.rawPhrase ?? `Guided ${periodLabel} ${metric}`)
          .trim()
          .slice(0, 300),
      });
    });

    if (low === null && high === null && mid !== null) {
      low = mid;
      high = mid;
    } else if (low !== null && high === null) {
      high = mid ?? low;
    } else if (high !== null && low === null) {
      low = mid ?? high;
    }

    if ((low === null || high === null) && sanitizedRevs.length > 0) {
      const latestRev = recomputeRevisionDirections(sanitizedRevs).slice(-1)[0];
      low = latestRev.low;
      mid = latestRev.mid;
      high = latestRev.high;
    }

    if (low === null || high === null) {
      warnings.push(
        `${resolvedTicker}: skipped "${periodLabel}" (${metric}) because no numeric or qualitative range was found.`,
      );
      return;
    }

    const currentRange = normalizeGuidanceRange(low, high, mid, rawPhrase);

    if (sanitizedRevs.length === 0) {
      sanitizedRevs.push({
        id: `rev-ext-${resolvedTicker}-${idx}-0`,
        asOfQuarter: 'External Import',
        reportedDate: todayIso,
        low: currentRange.low,
        mid: currentRange.mid,
        high: currentRange.high,
        ...(currentRange.rawPhrase ? { rawPhrase: currentRange.rawPhrase } : {}),
        direction: 'initial',
        speaker: 'Management',
        sourceType: 'concall',
        sourceTitle: sourceSummary.slice(0, 120),
        ...(defaultSourceUrl ? { sourceUrl: defaultSourceUrl } : {}),
        quote: currentRange.rawPhrase || `Guided ${periodLabel} range`,
      });
    }

    const rawLinkedIds = Array.isArray(item.derivedFromDriverIds)
      ? item.derivedFromDriverIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    const validDriverIds = new Set(drivers.map((d) => d.id));
    const derivedFromDriverIds =
      rawLinkedIds.length > 0
        ? rawLinkedIds.filter((id) => validDriverIds.has(id))
        : drivers.filter((d) => d.targetMetrics.includes(metric)).map((d) => d.id);

    const isHistorical =
      typeof item.isHistorical === 'boolean'
        ? item.isHistorical
        : inferIsHistorical(matchedPeer, periodEndDate, frequency);

    const entryId =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `entry-ext-${resolvedTicker}-${metric}-${frequency}-${periodLabel
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')}-${idx}`;

    entries.push({
      id: entryId,
      metric,
      frequency,
      periodLabel: periodLabel.slice(0, 28),
      periodEndDate,
      valueType,
      currentRange,
      isHistorical,
      derivedFromDriverIds,
      revisions: recomputeRevisionDirections(sanitizedRevs),
    });
  });

  // 4) Statements & Top-level legacy targets
  const statements = Array.isArray(rawObj.statements)
    ? rawObj.statements
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 8)
    : [];

  const rawTargets =
    rawObj.targets && typeof rawObj.targets === 'object'
      ? (rawObj.targets as Record<string, unknown>)
      : rawObj;

  return normalizeManagementGuidance({
    ticker: resolvedTicker,
    companyName,
    horizonLabel:
      typeof rawObj.horizonLabel === 'string' && rawObj.horizonLabel.trim()
        ? rawObj.horizonLabel.trim().slice(0, 32)
        : 'FY27E',
    targets: {
      salesGrowthPct: toFiniteNumberOrNull(rawTargets.salesGrowthPct),
      opmPct: toFiniteNumberOrNull(rawTargets.opmPct),
      netProfitGrowthPct: toFiniteNumberOrNull(rawTargets.netProfitGrowthPct),
      epsTarget: toFiniteNumberOrNull(rawTargets.epsTarget),
    },
    entries,
    drivers,
    statements,
    sources,
    sourceSummary,
    extractedAt:
      typeof rawObj.extractedAt === 'string' && rawObj.extractedAt.trim()
        ? rawObj.extractedAt.trim()
        : new Date().toISOString(),
    isUserCustomized: true,
  });
}

function looksLikeSingleCompanyObject(obj: Record<string, unknown>): boolean {
  return (
    Array.isArray(obj.entries) ||
    Array.isArray(obj.drivers) ||
    (obj.targets != null && typeof obj.targets === 'object') ||
    typeof obj.salesGrowthPct === 'number' ||
    typeof obj.opmPct === 'number' ||
    typeof obj.netProfitGrowthPct === 'number' ||
    typeof obj.epsTarget === 'number' ||
    Array.isArray(obj.statements)
  );
}

/**
 * Parses and normalizes guidance output pasted from an external web-search LLM or uploaded as a
 * JSON file. Resiliently handles:
 *  1) PeerLens v2 bundle (`{ schemaVersion: 2, guidanceByTicker: { TRENT: {...} } }`)
 *  2) Direct ticker map (`{ TRENT: {...}, VMART: {...} }`)
 *  3) Single-stock object (`{ ticker: "TRENT", entries: [...], drivers: [...] }` — or missing ticker using fallbackTicker)
 *  4) Array of company objects (`[ { ticker: "TRENT", ... }, ... ]`)
 */
export function parseExternalLlmGuidanceText(
  rawText: string,
  options?: {
    fallbackTicker?: string;
    peers?: CompanyPeerData[];
  },
): ParsedExternalGuidanceResult {
  const parsed = extractRawJsonFromLlmText(rawText);
  const peersByTicker = new Map<string, CompanyPeerData>(
    (options?.peers ?? []).map((p) => [p.ticker.toUpperCase(), p]),
  );
  const fallbackTicker = options?.fallbackTicker
    ? sanitizeTickerToken(options.fallbackTicker)
    : '';

  const warnings: string[] = [];
  const rawPairs: Array<{ ticker: string; obj: Record<string, unknown> }> = [];

  if (Array.isArray(parsed)) {
    parsed.forEach((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return;
      const rec = item as Record<string, unknown>;
      const ticker = sanitizeTickerToken(rec.ticker || (parsed.length === 1 ? fallbackTicker : ''));
      if (!isValidTickerToken(ticker)) {
        warnings.push(`Skipped array item #${idx + 1}: missing valid NSE/BSE ticker.`);
        return;
      }
      rawPairs.push({ ticker, obj: rec });
    });
  } else if (parsed && typeof parsed === 'object') {
    const root = parsed as Record<string, unknown>;
    if (
      root.guidanceByTicker &&
      typeof root.guidanceByTicker === 'object' &&
      !Array.isArray(root.guidanceByTicker)
    ) {
      for (const [key, val] of Object.entries(root.guidanceByTicker as Record<string, unknown>)) {
        if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
        const rec = val as Record<string, unknown>;
        const ticker = sanitizeTickerToken(rec.ticker || key);
        if (!isValidTickerToken(ticker)) continue;
        rawPairs.push({ ticker, obj: rec });
      }
    } else if (looksLikeSingleCompanyObject(root)) {
      const ticker = sanitizeTickerToken(root.ticker || fallbackTicker);
      if (!isValidTickerToken(ticker)) {
        throw new Error(
          'Single-company JSON is missing a valid "ticker" field (e.g. "TRENT"). Add "ticker" or select a target stock on the left.',
        );
      }
      if (!root.ticker && fallbackTicker) {
        warnings.push(`Root "ticker" was omitted — mapped automatically to ${ticker}.`);
      }
      rawPairs.push({ ticker, obj: root });
    } else {
      // Direct ticker map: { "TRENT": { ... }, "VMART": { ... } }
      for (const [key, val] of Object.entries(root)) {
        if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
        const rec = val as Record<string, unknown>;
        if (!looksLikeSingleCompanyObject(rec)) continue;
        const ticker = sanitizeTickerToken(rec.ticker || key);
        if (!isValidTickerToken(ticker)) continue;
        rawPairs.push({ ticker, obj: rec });
      }
    }
  } else {
    throw new Error('Invalid JSON structure: expected an object or array of company guidance records.');
  }

  const guidanceByTicker: Record<string, ManagementGuidance> = {};
  const summaries: ParsedCompanyGuidanceSummary[] = [];

  for (const { ticker, obj } of rawPairs) {
    const matchedPeer = peersByTicker.get(ticker);
    const normalized = normalizeExternalCompanyObject(obj, ticker, matchedPeer, warnings);

    const hasContent =
      normalized.entries.length > 0 ||
      normalized.drivers.length > 0 ||
      normalized.statements.length > 0 ||
      normalized.targets.salesGrowthPct !== null ||
      normalized.targets.opmPct !== null ||
      normalized.targets.netProfitGrowthPct !== null ||
      normalized.targets.epsTarget !== null;

    if (!hasContent) {
      warnings.push(`${ticker}: record contained no usable guidance ranges, drivers, or targets.`);
      continue;
    }

    guidanceByTicker[ticker] = normalized;
    const historicalEntryCount = normalized.entries.filter((e) => e.isHistorical).length;
    const forwardEntryCount = normalized.entries.filter((e) => !e.isHistorical).length;
    const revisionCount = normalized.entries.reduce((acc, e) => acc + e.revisions.length, 0);

    summaries.push({
      ticker,
      companyName: normalized.companyName,
      matchedLoadedPeer: Boolean(matchedPeer),
      historicalEntryCount,
      forwardEntryCount,
      revisionCount,
      driverCount: normalized.drivers.length,
      sourceCount: normalized.sources.length,
      horizonLabel: normalized.horizonLabel,
    });
  }

  const importedCount = Object.keys(guidanceByTicker).length;
  if (importedCount === 0) {
    throw new Error(
      'No valid company guidance records were found. Ensure the JSON contains "entries", "drivers", or "targets" under a valid ticker.',
    );
  }

  return {
    guidanceByTicker,
    importedCount,
    summaries,
    warnings,
  };
}
