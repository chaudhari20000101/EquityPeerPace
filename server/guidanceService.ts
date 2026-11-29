import { GoogleGenAI } from '@google/genai';
import type {
  GuidanceBasis,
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
} from '../src/types/financial.ts';
import {
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  normalizeManagementGuidance,
  parseQualitativeGuidancePhrase,
  parseSpeakerAttribution,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from '../src/utils/guidance.ts';
import { sanitizeTicker } from './screenerParser.ts';

export interface RecentQuarterContext {
  period: string;
  sales: number | null;
  opmPct: number | null;
  netProfit: number | null;
  eps: number | null;
}

export interface GuidanceRequestContext {
  ticker: string;
  companyName: string;
  ttmSalesCr?: number | null;
  ttmOpmPct?: number | null;
  ttmNetProfitCr?: number | null;
  ttmEps?: number | null;
  latestPrice?: number | null;
  recentQuarters?: RecentQuarterContext[];
  latestFyLabel?: string | null;
}

interface RawGeminiRevision {
  asOfQuarter?: string;
  reportedDate?: string;
  low?: number | string | null;
  mid?: number | string | null;
  high?: number | string | null;
  rawPhrase?: string;
  guidanceBasis?: string;
  derivationBasis?: string;
  speaker?: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  quote?: string;
}

interface RawGeminiEntry {
  metric?: string;
  frequency?: string;
  periodLabel?: string;
  valueType?: string;
  low?: number | string | null;
  mid?: number | string | null;
  high?: number | string | null;
  rawPhrase?: string;
  guidanceBasis?: string;
  derivationBasis?: string;
  isHistorical?: boolean;
  revisions?: RawGeminiRevision[];
}

interface RawGeminiDriver {
  sectorType?: string;
  driverName?: string;
  guidedRangeText?: string;
  targetMetrics?: string[];
  derivationNote?: string;
  speaker?: string;
  speakerName?: string;
  speakerDesignation?: string;
  sourceType?: string;
  sourceDate?: string;
  sourceTitle?: string;
  sourceUrl?: string;
}

interface RawGeminiGuidanceJson {
  horizonLabel?: string;
  salesGrowthPct?: number | null;
  opmPct?: number | null;
  netProfitGrowthPct?: number | null;
  epsTarget?: number | null;
  statements?: string[];
  sourceSummary?: string;
  entries?: RawGeminiEntry[];
  drivers?: RawGeminiDriver[];
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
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
    const n = Number.parseFloat(value.replace(/%/g, '').trim());
    if (Number.isFinite(n)) return Math.round(n * 100) / 100;
  }
  return null;
}

function extractJsonBlock(text: string): RawGeminiGuidanceJson | null {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();

  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;

  try {
    return JSON.parse(candidate.slice(start, end + 1)) as RawGeminiGuidanceJson;
  } catch {
    return null;
  }
}

function coerceMetric(raw: unknown): GuidanceMetric | null {
  const s = String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (s === 'sales' || s === 'revenue' || s === 'topline' || s === 'top_line') return 'sales';
  if (
    s === 'opm' ||
    s === 'opm_pct' ||
    s === 'nim' ||
    s === 'ebitda_margin' ||
    s === 'operating_margin' ||
    s === 'margin'
  ) {
    return 'opm';
  }
  if (s === 'ebitda' || s === 'operating_profit' || s === 'op' || s === 'ebit') return 'ebitda';
  if (s === 'net_profit' || s === 'pat' || s === 'profit_after_tax' || s === 'net_income') {
    return 'net_profit';
  }
  if (s === 'eps' || s === 'diluted_eps' || s === 'eps_inr') return 'eps';
  if (s === 'capex' || s === 'cwip' || s === 'capital_expenditure') return 'capex';
  if (s === 'gross_npa' || s === 'gnpa' || s === 'gross_npa_pct') return 'gross_npa';
  if (s === 'net_npa' || s === 'nnpa' || s === 'net_npa_pct') return 'net_npa';
  if (s === 'inventory_days' || s === 'inventory' || s === 'inv_days') return 'inventory_days';
  if (s === 'borrowings' || s === 'borrowing' || s === 'debt' || s === 'total_debt') {
    return 'borrowings';
  }
  return null;
}

function coerceFrequency(raw: unknown, periodLabel: string): GuidanceFrequency {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'quarterly' || s === 'quarter' || s === 'half_yearly' || s === 'half-yearly') {
    return 'quarterly';
  }
  if (s === 'yearly' || s === 'annual') return 'yearly';
  if (/^(Q[1-4]|H[12])|^(Jan|Feb|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}/i.test(periodLabel)) {
    return 'quarterly';
  }
  return 'yearly';
}

function coerceValueType(raw: unknown, metric: GuidanceMetric): GuidanceValueType {
  const s = String(raw || '').toLowerCase().trim();
  if (
    s === 'growth_pct' ||
    s === 'absolute_cr' ||
    s === 'margin_pct' ||
    s === 'eps_inr' ||
    s === 'days'
  ) {
    return s;
  }
  if (s.includes('day')) return 'days';
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') return 'margin_pct';
  if (metric === 'inventory_days') return 'days';
  if (metric === 'eps') return 'eps_inr';
  if (metric === 'ebitda' || metric === 'capex' || metric === 'borrowings') return 'absolute_cr';
  return 'growth_pct';
}

function coerceGuidanceBasis(raw: unknown, derivationBasis?: string): GuidanceBasis {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'estimated' || s === 'derived' || s === 'implied' || s === 'inferred') {
    return 'estimated';
  }
  if (s === 'direct' || s === 'explicit') return 'direct';
  if (derivationBasis && derivationBasis.trim().length > 0) return 'estimated';
  return 'direct';
}

function coerceSourceType(raw: unknown): GuidanceSourceType {
  const s = String(raw || '').toLowerCase().trim();
  if (
    s === 'concall' ||
    s === 'ppt' ||
    s === 'business_update' ||
    s === 'quarterly_report' ||
    s === 'annual_report' ||
    s === 'filing' ||
    s === 'analyst'
  ) {
    return s;
  }
  if (s.includes('annual') || s.includes('yearly report')) return 'annual_report';
  if (s.includes('quarterly')) return 'quarterly_report';
  if (s.includes('present') || s.includes('ppt') || s.includes('deck')) return 'ppt';
  if (s.includes('update')) return 'business_update';
  if (s.includes('fil') || s.includes('exchange') || s.includes('bse') || s.includes('nse')) return 'filing';
  if (s.includes('analyst') || s.includes('broker')) return 'analyst';
  return 'concall';
}

function coerceSectorType(raw: unknown): GuidanceDriverSector {
  const s = String(raw || '').toLowerCase().trim();
  if (s === 'retail' || s === 'manufacturing' || s === 'it_banks' || s === 'general') {
    return s;
  }
  if (s.includes('retail') || s.includes('store') || s.includes('sssg')) return 'retail';
  if (s.includes('manuf') || s.includes('chem') || s.includes('ems') || s.includes('capex')) return 'manufacturing';
  if (s.includes('it') || s.includes('bank') || s.includes('nbfc') || s.includes('nim')) return 'it_banks';
  return 'general';
}

function coerceIsoDate(raw: unknown, fallbackDate: string): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return fallbackDate;
}

/**
 * Searches recent Indian corporate earnings call transcripts, investor presentations,
 * and quarterly business updates using Gemini with Google Search grounding,
 * extracting Low/Mid/High guidance ranges (past 4Q + future up to 3Y),
 * Q1->Q4 revision trails, and sector-aware unit operational drivers with full attribution.
 */
export async function extractManagementGuidance(
  ctx: GuidanceRequestContext,
): Promise<ManagementGuidance> {
  const ticker = sanitizeTicker(ctx.ticker);
  if (!ticker) {
    throw new Error(`Invalid ticker symbol: "${ctx.ticker}"`);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to enable live management guidance search.',
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const safeName = (ctx.companyName || ticker).slice(0, 100);
  const baselineSummary = [
    ctx.ttmSalesCr != null ? `TTM Sales: ₹${ctx.ttmSalesCr} Cr` : null,
    ctx.ttmOpmPct != null ? `TTM OPM: ${ctx.ttmOpmPct}%` : null,
    ctx.ttmNetProfitCr != null ? `TTM Net Profit: ₹${ctx.ttmNetProfitCr} Cr` : null,
    ctx.ttmEps != null ? `TTM EPS: ₹${ctx.ttmEps}` : null,
    ctx.latestFyLabel ? `Latest Reported FY: ${ctx.latestFyLabel}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const quartersContext =
    Array.isArray(ctx.recentQuarters) && ctx.recentQuarters.length > 0
      ? ctx.recentQuarters
          .slice(-4)
          .map(
            (q) =>
              `${q.period}: Sales=${q.sales ?? 'N/A'} Cr, OPM=${q.opmPct ?? 'N/A'}%, PAT=${q.netProfit ?? 'N/A'} Cr`,
          )
          .join(' | ')
      : 'Not provided';

  const prompt = `Search recent earnings call transcripts, concall summaries, quarterly/annual reports, quarterly business updates, investor presentations, and NSE/BSE exchange filings for Indian NSE-listed company "${safeName}" (Ticker: ${ticker}).

Current Screener.in financial baseline: ${baselineSummary || 'Not provided'}.
Recent reported quarters (up to last 4 quarters): ${quartersContext}.

Task:
Extract VERIFIABLE management guidance ranges (Low / Mid / High) across supported fundamental Screener metrics ("sales", "opm", "ebitda", "net_profit", "eps", "capex", "borrowings", "gross_npa", "net_npa", "inventory_days"), along with:
1. "entries": Array of up to 14 guidance entries covering:
   - Past (up to last 4 quarters matching the recent reported quarters above, set "isHistorical": true) where management previously gave an outlook or range, so we can compare Promise vs. Delivery.
   - Future (up to next 3 fiscal years, e.g. FY26E, FY27E, FY28E, plus any upcoming quarters, set "isHistorical": false).
   - HALF-YEAR RULE: If management gives H1 or H2 guidance (e.g. "H1 FY26" or "H2 FY27"), do NOT create a half-yearly cadence — estimate the ending quarter ("Sep 2025" for H1 FY26, "Mar 2027" for H2 FY27), set "frequency": "quarterly", set "guidanceBasis": "estimated", and explain the derivation in "derivationBasis".
   Each entry MUST have:
   - metric: "sales" | "opm" | "ebitda" | "net_profit" | "eps" | "capex" | "borrowings" | "gross_npa" | "net_npa" | "inventory_days"
   - frequency: "quarterly" | "yearly"
   - periodLabel: e.g. "Sep 2025", "Dec 2025", "FY26E", "FY27E", "FY28E"
   - valueType: "growth_pct" (YoY % growth), "margin_pct" (OPM / NIM / NPA %), "absolute_cr" (₹ Cr), "eps_inr" (₹), or "days" (Inventory Days)
   - guidanceBasis: "direct" (explicitly guided by management) or "estimated" (derived from unit drivers, margin commentary, or half-year guidance)
   - derivationBasis: required when guidanceBasis is "estimated" — concise explanation of the inputs and arithmetic used to derive the range
   - low, mid, high: numeric bounds (if management used qualitative phrasing like "low double-digit" or "high single-digit", map cleanly to numeric Low/Mid/High AND preserve exact wording in "rawPhrase")
   - rawPhrase: exact qualitative/numeric phrase used by management (e.g. "20-25% revenue growth", "low double-digit SSSG", "14-15% EBITDA margin")
   - isHistorical: boolean
   - revisions: chronological array (1 to 4 snapshots) tracking how management updated THIS SAME target period across disclosures (e.g. Q1 FY26 -> Q2 FY26 -> Q3 FY26 -> Q4 FY26). Each revision snapshot has:
     { asOfQuarter, reportedDate (YYYY-MM-DD), low, mid, high, rawPhrase, guidanceBasis, derivationBasis, speakerName (person's full name if stated), speakerDesignation (e.g. "MD & CEO", "CFO"), sourceType ("concall" | "ppt" | "business_update" | "quarterly_report" | "annual_report" | "filing" | "analyst"), sourceTitle, quote }.

2. "drivers": Array of 1 to 6 sector-specific operational unit drivers that management explicitly guided and that feed Sales/OPM/EBITDA/PAT/Capex:
   - Retail: store additions, SSSG %, revenue/sq.ft, retail area expansion
   - Manufacturing / Chemicals / EMS: capex ₹ Cr, asset turn, capacity ramp-up, order book
   - IT / Banks: deal TCV, credit growth %, NIM %, credit cost, GNPA/NNPA
   Each driver MUST have:
   { sectorType ("retail" | "manufacturing" | "it_banks" | "general"), driverName, guidedRangeText, targetMetrics (array of supported metrics), derivationNote (how it impacts Revenue/OPM/PAT/Capex), speakerName, speakerDesignation, sourceType, sourceDate (YYYY-MM-DD), sourceTitle }.

3. Top-level summary fields for the nearest forward fiscal year:
   - horizonLabel (e.g. "FY27E" or "FY26E-FY28E")
   - salesGrowthPct (midpoint number or null)
   - opmPct (midpoint number or null)
   - netProfitGrowthPct (midpoint number or null)
   - epsTarget (midpoint number or null)
   - statements: Array of 2 to 4 concise factual quotes/summaries from recent concalls, reports, or business updates.
   - sourceSummary: Short one-line description of the latest concall/report/filing/presentation referenced.

Strict rules:
- Extract ONLY verifiable guidance from real concalls, presentations, quarterly/annual reports, filings, or business updates found via search. Never invent fake numbers or stock price targets; if an item is derived from management's unit drivers, explicitly mark "guidanceBasis": "estimated" and explain in "derivationBasis".
- Return ONLY a valid JSON object wrapped in \`\`\`json ... \`\`\`.`;

  let response;
  try {
    response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        systemInstruction:
          'You are a disciplined Indian equity research analyst. Extract verifiable management guidance ranges (Low/Mid/High), Q1-to-Q4 revision trails, and sector unit drivers strictly from earnings call transcripts, investor presentations, and business updates. Never fabricate stock price targets. Output clean JSON.',
      },
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (
      rawMsg.includes('RESOURCE_EXHAUSTED') ||
      rawMsg.includes('"code":429') ||
      rawMsg.includes('quota')
    ) {
      throw new Error(
        'Gemini API quota limit reached (429). Use LLM Prompt & Import to run this research in any web-search LLM, or click + Add Range manually.',
      );
    }
    if (
      rawMsg.includes('PERMISSION_DENIED') ||
      rawMsg.includes('API_KEY_INVALID') ||
      rawMsg.includes('"code":403')
    ) {
      throw new Error(
        'Gemini API key was rejected (403). Use LLM Prompt & Import to fetch guidance externally, or verify GEMINI_API_KEY in Settings > Secrets.',
      );
    }
    throw new Error(
      'Live guidance search is temporarily unavailable. Use LLM Prompt & Import to generate a research prompt for any web-search LLM.',
    );
  }

  const text = response.text ?? '';
  const parsed = extractJsonBlock(text);

  // Extract grounded web sources returned by Google Search grounding
  const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seenUrls = new Set<string>();
  const sources: GuidanceSourceCitation[] = [];

  for (const chunk of rawChunks) {
    const web = chunk?.web;
    if (web?.uri && isSafeHttpUrl(web.uri) && !seenUrls.has(web.uri)) {
      seenUrls.add(web.uri);
      sources.push({
        title: (web.title || new URL(web.uri).hostname).slice(0, 120),
        url: web.uri,
      });
    }
    if (sources.length >= 6) break;
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultSourceUrl = sources[0]?.url;

  // Sanitize extracted unit drivers
  const drivers: GuidanceDriverReference[] = [];
  if (Array.isArray(parsed?.drivers)) {
    parsed.drivers.slice(0, 8).forEach((rawDrv, idx) => {
      const driverName = String(rawDrv?.driverName || '').trim();
      const guidedRangeText = String(rawDrv?.guidedRangeText || '').trim();
      if (!driverName || !guidedRangeText) return;

      const targetMetrics = Array.isArray(rawDrv.targetMetrics)
        ? rawDrv.targetMetrics
            .map(coerceMetric)
            .filter((m): m is GuidanceMetric => m !== null)
        : (['sales'] as GuidanceMetric[]);

      const safeUrl =
        typeof rawDrv.sourceUrl === 'string' && isSafeHttpUrl(rawDrv.sourceUrl)
          ? rawDrv.sourceUrl
          : defaultSourceUrl;

      const drvSpeaker = parseSpeakerAttribution(
        rawDrv.speaker,
        rawDrv.speakerName,
        rawDrv.speakerDesignation,
      );

      drivers.push({
        id: `drv-${ticker}-${Date.now()}-${idx}`,
        sectorType: coerceSectorType(rawDrv.sectorType),
        driverName: driverName.slice(0, 100),
        guidedRangeText: guidedRangeText.slice(0, 120),
        targetMetrics: targetMetrics.length > 0 ? targetMetrics : ['sales'],
        derivationNote: String(rawDrv.derivationNote || 'Impacts top-line/margin trajectory').trim().slice(0, 240),
        speaker: drvSpeaker.display.slice(0, 100),
        ...(drvSpeaker.speakerName ? { speakerName: drvSpeaker.speakerName.slice(0, 80) } : {}),
        ...(drvSpeaker.speakerDesignation
          ? { speakerDesignation: drvSpeaker.speakerDesignation.slice(0, 80) }
          : {}),
        sourceType: coerceSourceType(rawDrv.sourceType),
        sourceDate: coerceIsoDate(rawDrv.sourceDate, todayIso),
        sourceTitle: String(rawDrv.sourceTitle || parsed?.sourceSummary || 'Concall / Business Update').trim().slice(0, 120),
        ...(safeUrl ? { sourceUrl: safeUrl } : {}),
      });
    });
  }

  // Sanitize extracted period entries & Q1->Q4 revision trails
  const entries: GuidancePeriodEntry[] = [];
  if (Array.isArray(parsed?.entries)) {
    parsed.entries.slice(0, 16).forEach((rawEntry, idx) => {
      const metric = coerceMetric(rawEntry?.metric);
      const rawPeriodLabel = String(rawEntry?.periodLabel || '').trim();
      if (!metric || !rawPeriodLabel) return;

      const halfYear = normalizeHalfYearPeriodLabel(rawPeriodLabel);
      const periodLabel = halfYear ? halfYear.normalizedLabel : rawPeriodLabel;
      const frequency: GuidanceFrequency = halfYear
        ? 'quarterly'
        : coerceFrequency(rawEntry.frequency, periodLabel);
      const valueType = coerceValueType(rawEntry.valueType, metric);
      const periodEndDate = halfYear
        ? halfYear.periodEndDate
        : resolveGuidancePeriodDate(periodLabel, frequency);
      const rawPhrase =
        typeof rawEntry.rawPhrase === 'string' && rawEntry.rawPhrase.trim()
          ? rawEntry.rawPhrase.trim().slice(0, 100)
          : undefined;
      const rawDerivation =
        typeof rawEntry.derivationBasis === 'string' && rawEntry.derivationBasis.trim()
          ? rawEntry.derivationBasis.trim().slice(0, 400)
          : undefined;
      const entryDerivationBasis =
        rawDerivation ??
        (halfYear
          ? `Estimated for ending quarter (${halfYear.normalizedLabel}) from ${halfYear.halfLabel} guidance.`
          : undefined);
      const entryGuidanceBasis: GuidanceBasis = halfYear
        ? 'estimated'
        : coerceGuidanceBasis(rawEntry.guidanceBasis, entryDerivationBasis);

      let low = toFiniteNumberOrNull(rawEntry.low);
      let mid = toFiniteNumberOrNull(rawEntry.mid);
      let high = toFiniteNumberOrNull(rawEntry.high);

      if (low === null && high === null && mid === null && rawPhrase) {
        const parsedPhrase = parseQualitativeGuidancePhrase(rawPhrase);
        if (parsedPhrase) {
          low = parsedPhrase.low;
          mid = parsedPhrase.mid;
          high = parsedPhrase.high;
        }
      }

      if (low === null && high === null && mid !== null) {
        low = mid;
        high = mid;
      } else if (low !== null && high === null) {
        high = mid ?? low;
      } else if (high !== null && low === null) {
        low = mid ?? high;
      }

      if (low === null || high === null) return;

      const currentRange = normalizeGuidanceRange(low, high, mid, rawPhrase);

      const rawRevs = Array.isArray(rawEntry.revisions) ? rawEntry.revisions : [];
      const sanitizedRevs: GuidanceRevisionSnapshot[] = [];

      rawRevs.slice(0, 6).forEach((rev, rIdx) => {
        const rPhrase =
          typeof rev?.rawPhrase === 'string' && rev.rawPhrase.trim()
            ? rev.rawPhrase.trim().slice(0, 100)
            : rawPhrase;
        let rLow = toFiniteNumberOrNull(rev?.low);
        let rMid = toFiniteNumberOrNull(rev?.mid);
        let rHigh = toFiniteNumberOrNull(rev?.high);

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
        const safeUrl =
          typeof rev?.sourceUrl === 'string' && isSafeHttpUrl(rev.sourceUrl)
            ? rev.sourceUrl
            : defaultSourceUrl;
        const revSpeaker = parseSpeakerAttribution(
          rev?.speaker,
          rev?.speakerName,
          rev?.speakerDesignation,
        );
        const revDerivation =
          typeof rev?.derivationBasis === 'string' && rev.derivationBasis.trim()
            ? rev.derivationBasis.trim().slice(0, 400)
            : entryDerivationBasis;
        const revBasis: GuidanceBasis = rev?.guidanceBasis
          ? coerceGuidanceBasis(rev.guidanceBasis, revDerivation)
          : entryGuidanceBasis;

        sanitizedRevs.push({
          id: `rev-${ticker}-${Date.now()}-${idx}-${rIdx}`,
          asOfQuarter: String(rev?.asOfQuarter || 'Latest Call').trim().slice(0, 32),
          reportedDate: coerceIsoDate(rev?.reportedDate, todayIso),
          low: rNorm.low,
          mid: rNorm.mid,
          high: rNorm.high,
          ...(rNorm.rawPhrase ? { rawPhrase: rNorm.rawPhrase } : {}),
          guidanceBasis: revBasis,
          ...(revDerivation ? { derivationBasis: revDerivation } : {}),
          direction: 'initial',
          speaker: revSpeaker.display.slice(0, 100),
          ...(revSpeaker.speakerName ? { speakerName: revSpeaker.speakerName.slice(0, 80) } : {}),
          ...(revSpeaker.speakerDesignation
            ? { speakerDesignation: revSpeaker.speakerDesignation.slice(0, 80) }
            : {}),
          sourceType: coerceSourceType(rev?.sourceType),
          sourceTitle: String(rev?.sourceTitle || parsed?.sourceSummary || 'Earnings Call').trim().slice(0, 120),
          ...(safeUrl ? { sourceUrl: safeUrl } : {}),
          quote: String(rev?.quote || rNorm.rawPhrase || `Guided ${periodLabel} ${metric}`).trim().slice(0, 260),
        });
      });

      if (sanitizedRevs.length === 0) {
        sanitizedRevs.push({
          id: `rev-${ticker}-${Date.now()}-${idx}-0`,
          asOfQuarter: 'Latest Call',
          reportedDate: todayIso,
          low: currentRange.low,
          mid: currentRange.mid,
          high: currentRange.high,
          ...(currentRange.rawPhrase ? { rawPhrase: currentRange.rawPhrase } : {}),
          guidanceBasis: entryGuidanceBasis,
          ...(entryDerivationBasis ? { derivationBasis: entryDerivationBasis } : {}),
          direction: 'initial',
          speaker: 'Management',
          sourceType: 'concall',
          sourceTitle: String(parsed?.sourceSummary || 'Recent Concall / Presentation').slice(0, 120),
          ...(defaultSourceUrl ? { sourceUrl: defaultSourceUrl } : {}),
          quote: currentRange.rawPhrase || `Guided ${periodLabel} range`,
        });
      }

      const linkedDriverIds = drivers
        .filter((d) => d.targetMetrics.includes(metric))
        .map((d) => d.id);

      entries.push({
        id: `entry-${ticker}-${Date.now()}-${idx}`,
        metric,
        frequency,
        periodLabel: periodLabel.slice(0, 24),
        periodEndDate,
        valueType,
        guidanceBasis: entryGuidanceBasis,
        ...(entryDerivationBasis ? { derivationBasis: entryDerivationBasis } : {}),
        currentRange,
        isHistorical: Boolean(rawEntry.isHistorical),
        derivedFromDriverIds: linkedDriverIds,
        revisions: recomputeRevisionDirections(sanitizedRevs),
        origin: 'ai_web',
      });
    });
  }

  const statements = Array.isArray(parsed?.statements)
    ? parsed.statements
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 5)
    : [];

  const extractedAt = new Date().toISOString();
  return normalizeManagementGuidance({
    ticker,
    companyName: safeName,
    horizonLabel:
      typeof parsed?.horizonLabel === 'string' && parsed.horizonLabel.trim()
        ? parsed.horizonLabel.trim().slice(0, 28)
        : 'FY27E',
    targets: {
      salesGrowthPct: toFiniteNumberOrNull(parsed?.salesGrowthPct),
      opmPct: toFiniteNumberOrNull(parsed?.opmPct),
      netProfitGrowthPct: toFiniteNumberOrNull(parsed?.netProfitGrowthPct),
      epsTarget: toFiniteNumberOrNull(parsed?.epsTarget),
    },
    entries,
    drivers: drivers.map((d) => ({ ...d, origin: 'ai_web' as const })),
    statements:
      statements.length > 0
        ? statements
        : [
            'No explicit numeric forward guidance was located in recent public transcripts; you can add structured ranges and unit drivers manually.',
          ],
    sources,
    sourceSummary:
      typeof parsed?.sourceSummary === 'string' && parsed.sourceSummary.trim()
        ? parsed.sourceSummary.trim().slice(0, 220)
        : 'Recent earnings call commentary & public investor updates',
    extractedAt,
    aiFetchedAt: extractedAt,
  });
}
