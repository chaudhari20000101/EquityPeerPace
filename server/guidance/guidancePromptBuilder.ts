export interface GuidancePromptParams {
  ticker: string;
  companyName: string;
  baselineSummary: string;
  quartersContext: string;
}

export function buildGeminiGuidancePrompt(params: GuidancePromptParams): string {
  const { ticker, companyName, baselineSummary, quartersContext } = params;
  return `Search recent earnings call transcripts, concall summaries, quarterly/annual reports, quarterly business updates, investor presentations, and NSE/BSE exchange filings for Indian NSE-listed company "${companyName}" (Ticker: ${ticker}).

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
}
