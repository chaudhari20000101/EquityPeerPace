import type { CompanyPeerData } from '../../types/financial.ts';
import type {
  PeerPromptContext,
  PromptSectorArchetype,
  PromptTemplateOptions,
} from './promptTypes.ts';
import { getSectorProfileByArchetype } from './sectorProfiles.ts';
import {
  buildCompactSchemaSpecification,
  extractPeerPromptContext,
  formatPeerContextBlock,
} from './promptSchemaTemplate.ts';

export { extractPeerPromptContext };

function buildResearchRules(sectorSummary: string, driverSummary: string): string {
  return `Research & Verification Rules:
1. PRIMARY SOURCES ONLY (ZERO FABRICATION):
   - Use Live Web Search on ONLY primary company disclosures: NSE/BSE filings, Earnings Call Transcripts ("concall"), Investor Presentations ("ppt"), Quarterly/Annual Reports ("quarterly_report", "annual_report"), and Official Business Updates ("business_update").
   - DO NOT use broker targets, analyst reports ("analyst" is disallowed), news opinions, or consensus estimates.
   - OMIT OVER FABRICATE: Never invent numbers, dates, quotes, or placeholder URLs. If no verifiable primary guidance exists for a period or metric, OMIT that entry completely ("entries": [] is valid).
2. DIRECT VS. SIMPLE MATH DERIVATION:
   - Default to "direct" guidance where management states a figure or qualitative band (omit "basis" in JSON since "direct" is default).
   - Set "basis": "estimated" ONLY for simple arithmetic linking explicit management inputs (e.g., Guided Sales growth x Guided OPM % -> EBITDA, or H1/H2 -> ending quarter), and state the exact 1-line "derivationBasis" formula citing those inputs.
   - NEVER estimate or extrapolate unguided PAT, EPS, Capex, Borrowings, or NPAs.
3. FOCUSED HORIZON & H1/H2 RULE:
   - Forward: Focus on FY+1E and FY+2E (add FY+3E ONLY if management explicitly issued a 3-year target) + next 1-2 guided quarters.
   - Past Promise vs. Delivery: Include Screener Last-4Q labels ONLY where prior verifiable guidance actually existed (do NOT backfill).
   - H1 / H2 Rule: Never emit half-year cadence; map H1 FYxx -> "Sep 20(xx-1)" and H2 FYxx -> "Mar 20xx" with "basis": "estimated" and brief "derivationBasis".
4. QUALITATIVE TO NUMERIC RANGES:
   - Preserve exact words in "rawPhrase" and set "low" and "high" (low single-digit=2-4, high single-digit=7-9, low double-digit=10-13, mid-teens=14-16, high-teens=17-19). Omit "mid" (auto-calculated).
5. COMPACT CITATIONS & SINGLE-SNAPSHOT ENTRIES:
   - List each verified source ONCE in "sources" with an id ("s1", "s2", ...), "type", "title", "date" (YYYY-MM-DD), and real verifiable "url".
   - Cite "src": "s1" + "speaker" + short verbatim "quote" (<= 25 words) on every entry.
   - For single-snapshot entries, keep fields FLAT on the entry ("asOf", "speaker", "src", "quote") and OMIT "revisions". Include "revisions": [...] ONLY when management revised that exact period across 2-4 quarters.
   - Omit auto-inferred defaults ("mid", "frequency" inferred from FYxxE vs Sep 2026, "isHistorical", standard "valueType", and "basis" when "direct").
6. PRIORITY METRICS & OPERATIONAL DRIVERS FOR THIS BASKET:
   - Priority Metrics: ${sectorSummary}
   - Priority Drivers ("drivers"): ${driverSummary}
   - Allowed metric enums: "sales" | "opm" | "ebitda" | "net_profit" | "eps" | "capex" | "borrowings" | "gross_npa" | "net_npa" | "inventory_days"
   - Allowed valueType enums (omit when standard): "growth_pct" | "margin_pct" | "absolute_cr" | "eps_inr" | "days"
   - Allowed sourceType enums: "concall" | "ppt" | "filing" | "business_update" | "quarterly_report" | "annual_report"
7. OUTPUT FORMAT:
   - Return ONLY one valid JSON object inside a \`\`\`json ... \`\`\` code block (no trailing commas or comments). Replace ALL example URLs with real URLs found in search.`;
}

function applyPromptOptionsToRules(
  baseRules: string,
  options?: PromptTemplateOptions,
): string {
  const extras: string[] = [];
  if (options?.includeSimpleMath === false) {
    extras.push(
      'STRICT DIRECT ONLY: Do NOT emit "basis": "estimated" entries. Include ONLY numbers directly stated by management.',
    );
  }
  if (options?.includePast4Q === false) {
    extras.push(
      'FORWARD ONLY: Omit historical Promise vs. Delivery quarters and return only upcoming quarters & forward FY targets.',
    );
  }
  if (options?.horizonYears === 3) {
    extras.push(
      'EXTENDED HORIZON: Actively search for FY+1E, FY+2E, AND FY+3E multi-year targets or Vision plans.',
    );
  }
  if (options?.customFocus?.trim()) {
    extras.push(`ANALYST CUSTOM FOCUS: ${options.customFocus.trim()}`);
  }
  if (extras.length === 0) return baseRules;
  return `${baseRules}\n\nAdditional Research Preferences:\n${extras.map((line) => `- ${line}`).join('\n')}`;
}

function applySectorOverride(
  ctx: PeerPromptContext,
  override?: PromptSectorArchetype | 'auto',
): PeerPromptContext {
  if (!override || override === 'auto') return ctx;
  return {
    ...ctx,
    sectorProfile: getSectorProfileByArchetype(override),
  };
}

/**
 * Generates a ready-to-paste compact web-search LLM research prompt for a single loaded stock.
 */
export function buildSingleStockGuidancePrompt(
  peer: CompanyPeerData,
  options?: PromptTemplateOptions,
): string {
  const ctx = applySectorOverride(extractPeerPromptContext(peer), options?.sectorOverride);
  const rules = applyPromptOptionsToRules(
    buildResearchRules(
      ctx.sectorProfile.metricsGuidanceLine,
      ctx.sectorProfile.driverExamples,
    ),
    options,
  );
  const schema = buildCompactSchemaSpecification([ctx], false);

  return `You are an institutional Indian equity research analyst with live web search access.
Find verifiable, primary-source management guidance for the NSE/BSE stock below for import into EquityPeerPace.
Sector Research Template: ${ctx.sectorProfile.label}

=== TARGET COMPANY CONTEXT (from Screener.in) ===
${formatPeerContextBlock(ctx)}

=== INSTRUCTIONS ===
${rules}

=== COMPACT JSON OUTPUT FORMAT ===
\`\`\`json
${schema}
\`\`\``;
}

/**
 * Generates a consolidated compact web-search LLM prompt covering all loaded peer stocks at once.
 */
export function buildBatchPeersGuidancePrompt(
  peers: CompanyPeerData[],
  options?: PromptTemplateOptions,
): string {
  if (peers.length === 0) return '';
  if (peers.length === 1) return buildSingleStockGuidancePrompt(peers[0], options);

  const contexts = peers.map((p) =>
    applySectorOverride(extractPeerPromptContext(p), options?.sectorOverride),
  );
  const peerBlocks = contexts
    .map((ctx, idx) => `[${idx + 1}/${contexts.length}]\n${formatPeerContextBlock(ctx)}`)
    .join('\n\n');

  const uniqueMetricsLines = Array.from(
    new Set(contexts.map((c) => `${c.sectorProfile.label}: ${c.sectorProfile.metricsGuidanceLine}`)),
  ).join(' | ');
  const uniqueDriverLines = Array.from(
    new Set(contexts.map((c) => c.sectorProfile.driverExamples)),
  ).join('; ');

  const tickerList = contexts.map((c) => c.ticker).join(', ');
  const rules = applyPromptOptionsToRules(
    buildResearchRules(uniqueMetricsLines, uniqueDriverLines),
    options,
  );
  const schema = buildCompactSchemaSpecification(contexts, true);

  return `You are an institutional Indian equity research analyst with live web search access.
Find verifiable, primary-source management guidance for ALL ${contexts.length} Indian NSE/BSE peers below (${tickerList}) for batch import into EquityPeerPace.

=== TARGET PEER BASKET CONTEXT (from Screener.in) ===
${peerBlocks}

=== INSTRUCTIONS ===
${rules}
8. BATCH COVERAGE: Include a key inside "guidanceByTicker" for EACH ticker (${tickerList}) using exact ticker symbols.

=== COMPACT JSON OUTPUT FORMAT (include all ${contexts.length} tickers under "guidanceByTicker") ===
\`\`\`json
${schema}
\`\`\``;
}
