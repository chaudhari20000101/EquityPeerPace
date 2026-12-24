import type { CompanyPeerData } from '../../types/financial.ts';
import {
  findRowByKeywords,
  getLatestTtmBaseline,
  parsePeriodEndMs,
} from '../valuation.ts';
import type {
  PeerPromptContext,
  PeerPromptQuarterRow,
} from './promptTypes.ts';
import { detectPeerSectorProfile } from './sectorProfiles.ts';

/**
 * Extracts exact Screener TTM baselines, last 4 reported quarters, detected sector profile,
 * and focused Indian FY labels from a loaded peer so external LLM prompts stay 100% grounded.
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
  const fy1 = toFyLabel(baseFyYear + 1);
  const fy2 = toFyLabel(baseFyYear + 2);
  const fy3 = toFyLabel(baseFyYear + 3);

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
    primaryForwardYears: [fy1, fy2],
    conditionalThirdYear: fy3,
    targetForwardYears: [fy1, fy2, fy3],
    sectorProfile: detectPeerSectorProfile(peer),
  };
}

export function formatPeerContextBlock(ctx: PeerPromptContext): string {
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
    `Company: ${ctx.companyName} (NSE/BSE Ticker: ${ctx.ticker}) · Sector: ${ctx.sectorProfile.label}`,
    `Screener Baseline: ${baselineParts.length > 0 ? baselineParts.join(' · ') : 'Not provided'}`,
    `Screener Past Quarters (match exact labels ONLY where prior guidance existed): ${quartersLine}`,
    `Forward Horizon: ${ctx.primaryForwardYears[0]}, ${ctx.primaryForwardYears[1]} (primary) · add ${ctx.conditionalThirdYear} ONLY if management stated a 3Y target`,
  ].join('\n');
}

function buildCompactCompanyExample(ctx: PeerPromptContext): string {
  const fy1 = ctx.primaryForwardYears[0];
  const fy2 = ctx.primaryForwardYears[1];
  const sampleQuarter = ctx.recentQuarters[ctx.recentQuarters.length - 1]?.period ?? 'Sep 2025';
  const sp = ctx.sectorProfile;

  const isRevExampleDifferent = sp.sampleMetric !== 'sales';
  const firstEntryMetric = sp.sampleMetric;
  const firstEntryTypeLine =
    firstEntryMetric === 'sales' ? '' : `\n          "valueType": "${sp.sampleValueType}",`;

  return `    "ticker": "${ctx.ticker}",
    "companyName": "${ctx.companyName}",
    "horizonLabel": "${fy1}-${fy2}",
    "sourceSummary": "Q2 FY26 Concall & Investor Presentation",
    "sources": [
      { "id": "s1", "type": "concall", "title": "Q1 FY26 Earnings Call Transcript", "date": "2025-08-08", "url": "https://ACTUAL_PRIMARY_SOURCE_URL" },
      { "id": "s2", "type": "ppt", "title": "Q2 FY26 Investor Presentation", "date": "2025-11-12", "url": "https://ACTUAL_PRIMARY_SOURCE_URL" }
    ],
    "statements": [
      "Concise factual guidance takeaway with quarter/filing reference."
    ],
    "entries": [
      {
        "metric": "sales",
        "period": "${sampleQuarter}",
        "low": 14,
        "high": 16,
        "rawPhrase": "mid-teens revenue growth",
        "asOf": "Q1 FY26",
        "speaker": "MD & CEO",
        "src": "s1",
        "quote": "Short verbatim management quote from primary source (<= 25 words)."
      },
      {
        "metric": "${firstEntryMetric}",
        "period": "${fy1}",${firstEntryTypeLine}
        "low": ${sp.sampleLow},
        "high": ${sp.sampleHigh},
        "rawPhrase": "${sp.sampleRawPhrase}",
        "revisions": [
          { "asOf": "Q1 FY26", "low": ${isRevExampleDifferent ? sp.sampleLow : 12}, "high": ${isRevExampleDifferent ? sp.sampleHigh : 15}, "speaker": "MD & CEO", "src": "s1", "quote": "Initial outlook." },
          { "asOf": "Q2 FY26", "low": ${sp.sampleLow}, "high": ${sp.sampleHigh}, "speaker": "MD & CEO", "src": "s2", "quote": "${sp.sampleQuote}" }
        ]
      },
      {
        "metric": "ebitda",
        "period": "${fy1}",
        "valueType": "growth_pct",
        "low": 15,
        "high": 19,
        "basis": "estimated",
        "derivationBasis": "${sp.sampleDerivedBasis}",
        "asOf": "Q2 FY26",
        "speaker": "CFO",
        "src": "s2",
        "quote": "Exact quote supporting sales & OPM inputs used."
      }
    ],
    "drivers": [
      {
        "sectorType": "${sp.driverSector}",
        "driverName": "${sp.sampleDriverName}",
        "value": "${sp.sampleDriverValue}",
        "targetMetrics": ${JSON.stringify(sp.sampleDriverMetrics)},
        "derivationNote": "${sp.sampleDriverNote}",
        "speaker": "MD & CEO",
        "src": "s2"
      }
    ]`;
}

export function buildCompactSchemaSpecification(
  contexts: PeerPromptContext[],
  batchMode: boolean,
): string {
  if (!batchMode) {
    return `{\n${buildCompactCompanyExample(contexts[0])}\n}`;
  }
  const inner = contexts
    .slice(0, 2)
    .map((ctx) => `    "${ctx.ticker}": {\n${buildCompactCompanyExample(ctx).replace(/^/gm, '  ')}\n    }`)
    .join(',\n');

  return `{
  "schemaVersion": 2,
  "guidanceByTicker": {
${inner}
  }
}`;
}
