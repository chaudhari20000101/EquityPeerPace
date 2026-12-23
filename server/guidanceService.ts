import { GoogleGenAI } from '@google/genai';
import type {
  GuidanceSourceCitation,
  ManagementGuidance,
} from '../src/types/financial.ts';
import { normalizeManagementGuidance } from '../src/utils/guidance.ts';
import {
  extractJsonBlock,
  isSafeHttpUrl,
  toFiniteNumberOrNull,
} from './guidance/guidanceCoercers.ts';
import { buildGeminiGuidancePrompt } from './guidance/guidancePromptBuilder.ts';
import {
  sanitizeExtractedDrivers,
  sanitizeExtractedEntries,
} from './guidance/guidanceResponseSanitizer.ts';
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

  const prompt = buildGeminiGuidancePrompt({
    ticker,
    companyName: safeName,
    baselineSummary,
    quartersContext,
  });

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
  const sanitizeOpts = {
    ticker,
    todayIso,
    defaultSourceUrl: sources[0]?.url,
    sourceSummary: parsed?.sourceSummary,
  };

  const drivers = sanitizeExtractedDrivers(parsed?.drivers, sanitizeOpts);
  const entries = sanitizeExtractedEntries(parsed?.entries, drivers, sanitizeOpts);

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
