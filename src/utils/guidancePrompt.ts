import type {
  CompanyPeerData,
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
} from '../types/financial.ts';
import {
  getScreenerTableForGuidanceMetric,
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  normalizeManagementGuidance,
  parseQualitativeGuidancePhrase,
  parseSpeakerAttribution,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from './guidance.ts';
import {
  findRowByKeywords,
  getLatestTtmBaseline,
  parsePeriodEndMs,
} from './valuation.ts';

export type PromptSectorArchetype =
  | 'capital_markets'
  | 'banks_nbfc'
  | 'retail'
  | 'it_tech'
  | 'pharma_healthcare'
  | 'fmcg_staples'
  | 'auto_mobility'
  | 'infra_energy'
  | 'manufacturing'
  | 'general';

export interface SectorTemplateOption {
  value: PromptSectorArchetype | 'auto';
  label: string;
}

export const SECTOR_TEMPLATE_OPTIONS: readonly SectorTemplateOption[] = [
  { value: 'auto', label: 'Auto-Detect Sector' },
  { value: 'capital_markets', label: 'Capital Markets & Exchanges' },
  { value: 'banks_nbfc', label: 'Banks & NBFCs' },
  { value: 'retail', label: 'Retail, QSR & Consumer' },
  { value: 'it_tech', label: 'IT Services & Tech' },
  { value: 'pharma_healthcare', label: 'Pharma, APIs & Hospitals' },
  { value: 'fmcg_staples', label: 'FMCG & Consumer Staples' },
  { value: 'auto_mobility', label: 'Auto & Auto Ancillaries' },
  { value: 'infra_energy', label: 'Infra, Power & Capital Goods' },
  { value: 'manufacturing', label: 'Manufacturing & Chemicals' },
  { value: 'general', label: 'General / Diversified' },
] as const;

export interface PromptTemplateOptions {
  sectorOverride?: PromptSectorArchetype | 'auto';
  includeSimpleMath?: boolean;
  includePast4Q?: boolean;
  horizonYears?: 2 | 3;
  customFocus?: string;
}

export interface PeerSectorProfile {
  archetype: PromptSectorArchetype;
  label: string;
  driverSector: GuidanceDriverSector;
  priorityMetrics: GuidanceMetric[];
  metricsGuidanceLine: string;
  driverExamples: string;
  sampleMetric: GuidanceMetric;
  sampleValueType: GuidanceValueType;
  sampleRawPhrase: string;
  sampleLow: number;
  sampleHigh: number;
  sampleQuote: string;
  sampleDerivedPeriodMetric: GuidanceMetric;
  sampleDerivedBasis: string;
  sampleDriverName: string;
  sampleDriverValue: string;
  sampleDriverMetrics: GuidanceMetric[];
  sampleDriverNote: string;
}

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
  primaryForwardYears: [string, string];
  conditionalThirdYear: string;
  targetForwardYears: string[];
  sectorProfile: PeerSectorProfile;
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
  directCount: number;
  estimatedCount: number;
  verifiedCitationCount: number;
  unverifiedCitationCount: number;
  analystSourceCount: number;
  horizonLabel: string;
}

export interface ParsedExternalGuidanceResult {
  guidanceByTicker: Record<string, ManagementGuidance>;
  importedCount: number;
  summaries: ParsedCompanyGuidanceSummary[];
  warnings: string[];
}

function isPlaceholderUrlString(url: string): boolean {
  const lower = url.trim().toLowerCase();
  if (!lower) return true;
  if (
    lower === 'https://...' ||
    lower === 'http://...' ||
    lower.includes('...') ||
    lower.includes('your-url') ||
    lower.includes('<url>') ||
    lower.includes('placeholder')
  ) {
    return true;
  }
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'example.com' ||
      host.endsWith('.example.com') ||
      host === 'example.org' ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return true;
  }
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

function isVerifiedPrimaryHttpUrl(rawUrl: unknown): rawUrl is string {
  return isSafeHttpUrl(rawUrl) && !isPlaceholderUrlString(rawUrl);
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
  const s = String(raw ?? '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  if (s === 'sales' || s === 'revenue' || s === 'topline' || s === 'top_line' || s === 'income') {
    return 'sales';
  }
  if (
    s === 'opm' ||
    s === 'opm_pct' ||
    s === 'opm_%' ||
    s === 'nim' ||
    s === 'nim_pct' ||
    s === 'ebitda_margin' ||
    s === 'operating_margin' ||
    s === 'financing_margin' ||
    s === 'margin'
  ) {
    return 'opm';
  }
  if (
    s === 'ebitda' ||
    s === 'operating_profit' ||
    s === 'op' ||
    s === 'ebit' ||
    s === 'financing_profit'
  ) {
    return 'ebitda';
  }
  if (
    s === 'net_profit' ||
    s === 'pat' ||
    s === 'profit_after_tax' ||
    s === 'net_income'
  ) {
    return 'net_profit';
  }
  if (s === 'eps' || s === 'diluted_eps' || s === 'eps_inr') {
    return 'eps';
  }
  if (s === 'capex' || s === 'cwip' || s === 'capital_expenditure' || s === 'capex_cr') {
    return 'capex';
  }
  if (s === 'gross_npa' || s === 'gnpa' || s === 'gross_npa_%' || s === 'gross_npa_pct') {
    return 'gross_npa';
  }
  if (s === 'net_npa' || s === 'nnpa' || s === 'net_npa_%' || s === 'net_npa_pct') {
    return 'net_npa';
  }
  if (s === 'inventory_days' || s === 'inventory' || s === 'inv_days') {
    return 'inventory_days';
  }
  if (s === 'borrowings' || s === 'borrowing' || s === 'debt' || s === 'total_debt' || s === 'net_debt') {
    return 'borrowings';
  }
  return null;
}

function coerceFrequency(raw: unknown, periodLabel: string): GuidanceFrequency {
  const s = String(raw ?? '').toLowerCase().trim();
  if (s === 'quarterly' || s === 'quarter' || s === 'q' || s === 'half_yearly' || s === 'half-yearly') {
    return 'quarterly';
  }
  if (s === 'yearly' || s === 'annual' || s === 'fy' || s === 'year') return 'yearly';
  if (/^(Q[1-4]|H[12])|^(Jan|Feb|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}/i.test(periodLabel.trim())) {
    return 'quarterly';
  }
  return 'yearly';
}

function coerceValueType(raw: unknown, metric: GuidanceMetric): GuidanceValueType {
  const s = String(raw ?? '').toLowerCase().trim();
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
  if (s.includes('growth') || s.includes('yoy')) return 'growth_pct';
  if (s.includes('margin') || s.includes('opm') || s.includes('nim') || s.includes('npa') || s === 'pct' || s === '%') {
    return 'margin_pct';
  }
  if (s.includes('abs') || s.includes('cr') || s.includes('crore')) return 'absolute_cr';
  if (s.includes('eps') || s.includes('inr') || s.includes('rs')) return 'eps_inr';
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') return 'margin_pct';
  if (metric === 'inventory_days') return 'days';
  if (metric === 'eps') return 'eps_inr';
  if (metric === 'ebitda' || metric === 'capex' || metric === 'borrowings') return 'absolute_cr';
  return 'growth_pct';
}

function coerceGuidanceBasis(raw: unknown, derivationBasis?: string): GuidanceBasis {
  const s = String(raw ?? '').toLowerCase().trim();
  if (
    s === 'estimated' ||
    s === 'derived' ||
    s === 'implied' ||
    s === 'inferred' ||
    s === 'guessed' ||
    s === 'estimate'
  ) {
    return 'estimated';
  }
  if (s === 'direct' || s === 'explicit' || s === 'stated') return 'direct';
  if (derivationBasis && derivationBasis.trim().length > 0) return 'estimated';
  return 'direct';
}

function coerceSourceType(raw: unknown): GuidanceSourceType {
  const s = String(raw ?? '').toLowerCase().trim();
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
  if (s.includes('annual') || s.includes('yearly report') || s === 'ar') return 'annual_report';
  if (s.includes('quarterly') || s.includes('q1 report') || s.includes('q2 report') || s.includes('q3 report') || s.includes('q4 report')) {
    return 'quarterly_report';
  }
  if (s.includes('present') || s.includes('ppt') || s.includes('deck') || s.includes('slide')) {
    return 'ppt';
  }
  if (s.includes('update')) return 'business_update';
  if (s.includes('fil') || s.includes('exchange') || s.includes('bse') || s.includes('nse')) {
    return 'filing';
  }
  if (s.includes('analyst') || s.includes('broker')) {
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
  metric: GuidanceMetric,
  periodEndDate: string,
  frequency: GuidanceFrequency,
): boolean {
  const targetMs = Date.parse(`${periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return false;

  if (peer) {
    const table = getScreenerTableForGuidanceMetric(peer, metric, frequency);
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

export function detectPeerSectorProfile(peer: CompanyPeerData): PeerSectorProfile {
  const ticker = peer.ticker.toUpperCase();
  const textBlob = [
    ticker,
    peer.companyName,
    peer.screener.basicIndustry ?? '',
  ]
    .join(' ')
    .toLowerCase();

  const hasFinancingMargin = Boolean(
    findRowByKeywords(peer.screener.quarters, ['financing margin %', 'financing profit']),
  );
  const hasDeposits = Boolean(findRowByKeywords(peer.screener.balanceSheet, ['deposits']));
  const hasGrossNpa = Boolean(findRowByKeywords(peer.screener.quarters, ['gross npa %', 'gross npa']));

  const capitalMarketsTickers = new Set([
    'BSE',
    'MCX',
    'CDSL',
    'CAMS',
    'KFINTECH',
    'ANGELONE',
    'IEX',
    'MOTILALOFS',
    'HDFCAMC',
    'NAM-INDIA',
    'UTIAMC',
    '360ONE',
    'NUVAMA',
    'ANANDRATHI',
    'PRUDENT',
  ]);

  const isCapitalMarkets =
    capitalMarketsTickers.has(ticker) ||
    /(exchange|depository|broking|asset management|\bamc\b|wealth|clearing|mutual fund|registrar|capital market)/i.test(
      textBlob,
    );

  if (isCapitalMarkets && !hasDeposits && !hasGrossNpa) {
    return {
      archetype: 'capital_markets',
      label: 'Capital Markets & Exchanges',
      driverSector: 'general',
      priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex'],
      metricsGuidanceLine:
        'sales (Operating Revenue), opm (EBITDA/Operating Margin %), ebitda, net_profit (PAT), eps, capex (Tech / Co-lo Capex)',
      driverExamples:
        'ADTO / option premium & contract volume growth, transaction fee realization, market share %, active accounts/clients, co-location racks, tech capex',
      sampleMetric: 'sales',
      sampleValueType: 'growth_pct',
      sampleRawPhrase: 'mid-teens revenue growth',
      sampleLow: 14,
      sampleHigh: 16,
      sampleQuote: 'Transaction and co-location momentum supports mid-teens topline growth.',
      sampleDerivedPeriodMetric: 'ebitda',
      sampleDerivedBasis: 'Guided sales growth x guided OPM % from Q3 concall.',
      sampleDriverName: 'Co-location Racks & Tech Capex',
      sampleDriverValue: '350-400 racks / FY capex as guided',
      sampleDriverMetrics: ['sales', 'capex'],
      sampleDriverNote: 'Additional racks & platform capacity drive recurring transaction & connectivity fees.',
    };
  }

  const isBankOrNbfc =
    hasFinancingMargin ||
    hasDeposits ||
    hasGrossNpa ||
    /(bank|nbfc|housing finance|microfinance|finserv|lending|credit|bajaj finance|chola|shriram fin|muthoot|manappuram)/i.test(
      textBlob,
    );

  if (isBankOrNbfc) {
    return {
      archetype: 'banks_nbfc',
      label: 'Banks & NBFCs',
      driverSector: 'it_banks',
      priorityMetrics: ['sales', 'opm', 'net_profit', 'eps', 'gross_npa', 'net_npa', 'borrowings'],
      metricsGuidanceLine:
        'sales (NII / Total Income), opm (NIM / Financing Margin %), net_profit (PAT), eps, gross_npa (GNPA %), net_npa (NNPA %), borrowings',
      driverExamples:
        'AUM / Loan book growth %, NIM bps guidance, Credit cost %, CASA ratio %, Branch expansion',
      sampleMetric: 'opm',
      sampleValueType: 'margin_pct',
      sampleRawPhrase: '3.4-3.6% NIM range',
      sampleLow: 3.4,
      sampleHigh: 3.6,
      sampleQuote: 'Management guided NIM to hold in the 3.4-3.6% band.',
      sampleDerivedPeriodMetric: 'net_profit',
      sampleDerivedBasis: 'Only if loan growth + NIM + credit cost were explicitly stated.',
      sampleDriverName: 'AUM / Loan Growth & Credit Cost',
      sampleDriverValue: '16-18% AUM growth; <1.0% credit cost',
      sampleDriverMetrics: ['sales', 'gross_npa', 'net_npa'],
      sampleDriverNote: 'Loan growth with disciplined underwriting drives NII while containing credit costs.',
    };
  }

  const isRetail =
    /(retail|apparel|fashion|footwear|jewel|supermarket|hypermarket|qsr|restaurant|mall|Trent|DMART|VMART|V2RETAIL|ABFRL|VEDL|KALYANKJIL|TITAN|JUBLFOOD|DEVYANI|METROBRAND|BATAINDIA|RELAXO|ETHOS)/i.test(
      textBlob,
    );

  if (isRetail) {
    return {
      archetype: 'retail',
      label: 'Retail, QSR & Consumer',
      driverSector: 'retail',
      priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'capex', 'inventory_days'],
      metricsGuidanceLine:
        'sales, opm (OPM %), ebitda, net_profit, eps, capex, inventory_days',
      driverExamples:
        'Net store additions, SSSG % (Same-Store Sales Growth), retail area sq. ft. added, store capex & payback',
      sampleMetric: 'sales',
      sampleValueType: 'growth_pct',
      sampleRawPhrase: '20-25% revenue growth',
      sampleLow: 20,
      sampleHigh: 25,
      sampleQuote: 'Targeting 20-25% revenue growth led by network expansion and steady SSSG.',
      sampleDerivedPeriodMetric: 'ebitda',
      sampleDerivedBasis: 'Guided sales growth x guided OPM % from earnings call.',
      sampleDriverName: 'Net Store Additions & SSSG',
      sampleDriverValue: 'Guided annual net store additions & SSSG %',
      sampleDriverMetrics: ['sales', 'opm', 'capex'],
      sampleDriverNote: 'New stores scale revenue while operating leverage lifts store-level EBITDA margins.',
    };
  }

  const isItTech =
    /(software|it services|it consulting|tech services|saas|bpo|digital|infotech|infosys|tcs|wipro|hcltech|techm|ltim|coforge|persistent|kpit|tataelxsi|mphasis|cyient)/i.test(
      textBlob,
    );

  if (isItTech) {
    return {
      archetype: 'it_tech',
      label: 'IT Services & Tech',
      driverSector: 'it_banks',
      priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps'],
      metricsGuidanceLine:
        'sales (Constant-Currency Revenue growth %), opm (EBIT / Operating Margin %), net_profit, eps',
      driverExamples:
        'Deal TCV ($M/$B), utilization %, net headcount addition / attrition %, BFSI/discretionary demand commentary',
      sampleMetric: 'opm',
      sampleValueType: 'margin_pct',
      sampleRawPhrase: '20-22% EBIT margin band',
      sampleLow: 20,
      sampleHigh: 22,
      sampleQuote: 'Reiterated full-year operating margin band of 20-22%.',
      sampleDerivedPeriodMetric: 'ebitda',
      sampleDerivedBasis: 'Guided CC sales growth x guided EBIT margin %.',
      sampleDriverName: 'Deal TCV & Utilization',
      sampleDriverValue: 'Guided quarterly TCV / target utilization %',
      sampleDriverMetrics: ['sales', 'opm'],
      sampleDriverNote: 'Large-deal ramp-ups convert TCV backlog into revenue while utilization cushions margins.',
    };
  }

  const isManufacturing =
    Boolean(findRowByKeywords(peer.screener.ratios, ['inventory days'])) ||
    /(pharma|chemical|auto|ems|electronic|cement|steel|metal|textile|engineering|capital goods|machinery|defense|defence|aerospace|solar|power|infra|cable|polymer|wire|hospital|healthcare|dixon|amber|kaynes|polycab|kei|piind|navin|upl|sunpharma|cipla|drreddy|maruti|tatamotors|bharatforg)/i.test(
      textBlob,
    );

  if (isManufacturing) {
    return {
      archetype: 'manufacturing',
      label: 'Manufacturing, Pharma & Industrials',
      driverSector: 'manufacturing',
      priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings', 'inventory_days'],
      metricsGuidanceLine:
        'sales, opm (OPM %), ebitda, net_profit, eps, capex (Capex/CWIP ₹ Cr), borrowings, inventory_days',
      driverExamples:
        'Order book (₹ Cr), capacity utilization %, planned capex & asset turn, new plant/line commissioning timeline',
      sampleMetric: 'capex',
      sampleValueType: 'absolute_cr',
      sampleRawPhrase: '₹450-500 Cr planned FY capex',
      sampleLow: 450,
      sampleHigh: 500,
      sampleQuote: 'Committed ₹450-500 Cr capex for brownfield capacity expansion.',
      sampleDerivedPeriodMetric: 'ebitda',
      sampleDerivedBasis: 'Guided sales growth x guided OPM % from Q3 concall.',
      sampleDriverName: 'Order Book & Capacity Expansion',
      sampleDriverValue: 'Guided capacity utilization / order inflow',
      sampleDriverMetrics: ['sales', 'opm', 'capex'],
      sampleDriverNote: 'Higher plant utilization & new line commissioning drive revenue and fixed-cost absorption.',
    };
  }

  return getSectorProfileByArchetype('general');
}

export function getSectorProfileByArchetype(archetype: PromptSectorArchetype): PeerSectorProfile {
  switch (archetype) {
    case 'capital_markets':
      return {
        archetype: 'capital_markets',
        label: 'Capital Markets & Exchanges',
        driverSector: 'general',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex'],
        metricsGuidanceLine:
          'sales (Operating Revenue), opm (EBITDA/Operating Margin %), ebitda, net_profit (PAT), eps, capex (Tech / Co-lo Capex)',
        driverExamples:
          'ADTO / option premium & contract volume growth, transaction fee realization, market share %, active accounts/clients, co-location racks, tech capex',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: 'mid-teens revenue growth',
        sampleLow: 14,
        sampleHigh: 16,
        sampleQuote: 'Transaction and co-location momentum supports mid-teens topline growth.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided OPM % from Q3 concall.',
        sampleDriverName: 'Co-location Racks & Tech Capex',
        sampleDriverValue: '350-400 racks / FY capex as guided',
        sampleDriverMetrics: ['sales', 'capex'],
        sampleDriverNote: 'Additional racks & platform capacity drive recurring transaction & connectivity fees.',
      };
    case 'banks_nbfc':
      return {
        archetype: 'banks_nbfc',
        label: 'Banks & NBFCs',
        driverSector: 'it_banks',
        priorityMetrics: ['sales', 'opm', 'net_profit', 'eps', 'gross_npa', 'net_npa', 'borrowings'],
        metricsGuidanceLine:
          'sales (NII / Total Income), opm (NIM / Financing Margin %), net_profit (PAT), eps, gross_npa (GNPA %), net_npa (NNPA %), borrowings',
        driverExamples:
          'AUM / Loan book growth %, NIM bps guidance, Credit cost %, CASA ratio %, Branch expansion',
        sampleMetric: 'opm',
        sampleValueType: 'margin_pct',
        sampleRawPhrase: '3.4-3.6% NIM range',
        sampleLow: 3.4,
        sampleHigh: 3.6,
        sampleQuote: 'Management guided NIM to hold in the 3.4-3.6% band.',
        sampleDerivedPeriodMetric: 'net_profit',
        sampleDerivedBasis: 'Only if loan growth + NIM + credit cost were explicitly stated.',
        sampleDriverName: 'AUM / Loan Growth & Credit Cost',
        sampleDriverValue: '16-18% AUM growth; <1.0% credit cost',
        sampleDriverMetrics: ['sales', 'gross_npa', 'net_npa'],
        sampleDriverNote: 'Loan growth with disciplined underwriting drives NII while containing credit costs.',
      };
    case 'retail':
      return {
        archetype: 'retail',
        label: 'Retail, QSR & Consumer',
        driverSector: 'retail',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'capex', 'inventory_days'],
        metricsGuidanceLine:
          'sales, opm (OPM %), ebitda, net_profit, eps, capex, inventory_days',
        driverExamples:
          'Net store additions, SSSG % (Same-Store Sales Growth), retail area sq. ft. added, store capex & payback',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: '20-25% revenue growth',
        sampleLow: 20,
        sampleHigh: 25,
        sampleQuote: 'Targeting 20-25% revenue growth led by network expansion and steady SSSG.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided OPM % from earnings call.',
        sampleDriverName: 'Net Store Additions & SSSG',
        sampleDriverValue: 'Guided annual net store additions & SSSG %',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'New stores scale revenue while operating leverage lifts store-level EBITDA margins.',
      };
    case 'it_tech':
      return {
        archetype: 'it_tech',
        label: 'IT Services & Tech',
        driverSector: 'it_banks',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps'],
        metricsGuidanceLine:
          'sales (Constant-Currency Revenue growth %), opm (EBIT / Operating Margin %), net_profit, eps',
        driverExamples:
          'Deal TCV ($M/$B), utilization %, net headcount addition / attrition %, BFSI/discretionary demand commentary',
        sampleMetric: 'opm',
        sampleValueType: 'margin_pct',
        sampleRawPhrase: '20-22% EBIT margin band',
        sampleLow: 20,
        sampleHigh: 22,
        sampleQuote: 'Reiterated full-year operating margin band of 20-22%.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided CC sales growth x guided EBIT margin %.',
        sampleDriverName: 'Deal TCV & Utilization',
        sampleDriverValue: 'Guided quarterly TCV / target utilization %',
        sampleDriverMetrics: ['sales', 'opm'],
        sampleDriverNote: 'Large-deal ramp-ups convert TCV backlog into revenue while utilization cushions margins.',
      };
    case 'pharma_healthcare':
      return {
        archetype: 'pharma_healthcare',
        label: 'Pharma, APIs & Hospitals',
        driverSector: 'manufacturing',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex'],
        metricsGuidanceLine:
          'sales (US/India/Export Revenue), opm (EBITDA Margin %), ebitda, net_profit, eps, capex (R&D / Bed Expansion / Plant Capex)',
        driverExamples:
          'US ANDA launches & specialty pipeline, India IPM outperformance, R&D % of sales, ARPOB & occupancy % (hospitals), bed additions, USFDA status',
        sampleMetric: 'opm',
        sampleValueType: 'margin_pct',
        sampleRawPhrase: '26-28% EBITDA margin guidance',
        sampleLow: 26,
        sampleHigh: 28,
        sampleQuote: 'Expect full-year EBITDA margins in the 26-28% band on specialty mix.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided EBITDA margin %.',
        sampleDriverName: 'Specialty Launches & R&D Spend',
        sampleDriverValue: '10-12 ANDA launches; R&D at 7-8% of sales',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'Higher-margin specialty/chronic mix and bed utilization drive operating leverage.',
      };
    case 'fmcg_staples':
      return {
        archetype: 'fmcg_staples',
        label: 'FMCG & Consumer Staples',
        driverSector: 'retail',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps'],
        metricsGuidanceLine:
          'sales (Underlying Volume + Price Growth %), opm (EBITDA / Gross Margin %), ebitda, net_profit, eps',
        driverExamples:
          'Underlying volume growth (UVG %), rural vs urban demand recovery, price/mix hikes, A&P spend % of sales, distribution reach / direct outlets',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: 'mid-to-high single-digit volume growth',
        sampleLow: 5,
        sampleHigh: 8,
        sampleQuote: 'Rural recovery supports mid-to-high single-digit volume growth in H2.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided EBITDA margin %.',
        sampleDriverName: 'Volume Growth & A&P Spend',
        sampleDriverValue: 'Mid-single-digit UVG; steady A&P intensity',
        sampleDriverMetrics: ['sales', 'opm'],
        sampleDriverNote: 'Stable commodity costs protect gross margins while A&P drives share gains.',
      };
    case 'auto_mobility':
      return {
        archetype: 'auto_mobility',
        label: 'Auto & Auto Ancillaries',
        driverSector: 'manufacturing',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex'],
        metricsGuidanceLine:
          'sales (Volume / Content-per-Vehicle Growth), opm (EBITDA Margin %), ebitda, net_profit, eps, capex (EV / Tooling Capex)',
        driverExamples:
          'OEM wholesale/retail volume growth %, EV penetration & order book, export recovery, raw material pass-through, capacity utilization %',
        sampleMetric: 'capex',
        sampleValueType: 'absolute_cr',
        sampleRawPhrase: '₹1,200-1,400 Cr EV & capacity capex',
        sampleLow: 1200,
        sampleHigh: 1400,
        sampleQuote: 'Planned ₹1,200-1,400 Cr capex focused on EV platforms and tooling.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided volume/sales growth x guided EBITDA margin %.',
        sampleDriverName: 'EV Order Book & Volume Growth',
        sampleDriverValue: 'Double-digit EV order ramp-up & export mix',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'Rising content per vehicle and operating leverage lift EBITDA per unit.',
      };
    case 'infra_energy':
      return {
        archetype: 'infra_energy',
        label: 'Infra, Power & Capital Goods',
        driverSector: 'manufacturing',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings'],
        metricsGuidanceLine:
          'sales (Execution / Billing Growth %), opm (EBITDA Margin %), ebitda, net_profit, eps, capex (GW / Capacity Capex), borrowings (Net Debt)',
        driverExamples:
          'Order book & book-to-bill ratio, annual order inflow guidance (₹ Cr), execution pace, GW/MW commissioning timeline, working capital days',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: '18-22% revenue execution growth',
        sampleLow: 18,
        sampleHigh: 22,
        sampleQuote: 'Strong order backlog underpins 18-22% execution growth for FY27.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided execution growth x guided EBITDA margin %.',
        sampleDriverName: 'Order Inflow & Backlog',
        sampleDriverValue: 'Guided order inflow & book-to-bill > 2.5x',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'Multi-year order backlog offers high revenue visibility and project margin stability.',
      };
    case 'manufacturing':
      return {
        archetype: 'manufacturing',
        label: 'Manufacturing & Chemicals',
        driverSector: 'manufacturing',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings', 'inventory_days'],
        metricsGuidanceLine:
          'sales, opm (OPM %), ebitda, net_profit, eps, capex (Capex/CWIP ₹ Cr), borrowings, inventory_days',
        driverExamples:
          'Order book (₹ Cr), capacity utilization %, planned capex & asset turn, new plant/line commissioning timeline',
        sampleMetric: 'capex',
        sampleValueType: 'absolute_cr',
        sampleRawPhrase: '₹450-500 Cr planned FY capex',
        sampleLow: 450,
        sampleHigh: 500,
        sampleQuote: 'Committed ₹450-500 Cr capex for brownfield capacity expansion.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided OPM % from Q3 concall.',
        sampleDriverName: 'Order Book & Capacity Expansion',
        sampleDriverValue: 'Guided capacity utilization / order inflow',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'Higher plant utilization & new line commissioning drive revenue and fixed-cost absorption.',
      };
    default:
      return {
        archetype: 'general',
        label: 'General / Diversified',
        driverSector: 'general',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings'],
        metricsGuidanceLine:
          'sales, opm, ebitda, net_profit, eps, capex, borrowings (only where explicitly guided)',
        driverExamples:
          'Volume growth %, realization/mix commentary, capacity expansion, order book, margin drivers',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: '15-18% revenue growth',
        sampleLow: 15,
        sampleHigh: 18,
        sampleQuote: 'Management expects 15-18% revenue growth supported by core volume demand.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided OPM % from earnings call.',
        sampleDriverName: 'Core Volume & Margin Drivers',
        sampleDriverValue: 'Explicitly guided operational volume or capex range',
        sampleDriverMetrics: ['sales', 'opm'],
        sampleDriverNote: 'Explains how management-stated operational drivers flow into P&L metrics.',
      };
  }
}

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

  const exampleLines = `    "ticker": "${ctx.ticker}",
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

  return exampleLines;
}

function buildCompactSchemaSpecification(contexts: PeerPromptContext[], batchMode: boolean): string {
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

interface NormalizedSourceRef {
  id?: string;
  title: string;
  url?: string;
  sourceType?: GuidanceSourceType;
  date?: string;
  isPlaceholderUrl: boolean;
}

function isNonHttpTemplatePlaceholder(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const lower = raw.trim().toLowerCase();
  return (
    lower === 'https://...' ||
    lower === 'http://...' ||
    lower.includes('actual_primary_source_url') ||
    lower.includes('<url>') ||
    lower.endsWith('/...')
  );
}

function normalizeExternalCompanyObject(
  rawObj: Record<string, unknown>,
  resolvedTicker: string,
  matchedPeer: CompanyPeerData | undefined,
  warnings: string[],
): {
  guidance: ManagementGuidance;
  verifiedCitationCount: number;
  unverifiedCitationCount: number;
  analystSourceCount: number;
} {
  const todayIso = new Date().toISOString().slice(0, 10);
  const companyName =
    typeof rawObj.companyName === 'string' && rawObj.companyName.trim()
      ? rawObj.companyName.trim().slice(0, 120)
      : matchedPeer?.companyName || resolvedTicker;

  // 1) Sources (indexed by compact id such as "s1", "s2", plus fallback "s1".."sN")
  const rawSources = Array.isArray(rawObj.sources) ? rawObj.sources : [];
  const seenUrls = new Set<string>();
  const sources: GuidanceSourceCitation[] = [];
  const sourceById = new Map<string, NormalizedSourceRef>();
  let analystSourceCount = 0;

  rawSources.forEach((src, sIdx) => {
    if (!src || typeof src !== 'object') return;
    const rec = src as Record<string, unknown>;
    const rawUrl = typeof rec.url === 'string' ? rec.url.trim() : '';
    const rawId =
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim().toLowerCase()
        : `s${sIdx + 1}`;
    const srcType = rec.sourceType != null ? coerceSourceType(rec.sourceType) : undefined;
    if (srcType === 'analyst') {
      analystSourceCount++;
    }
    const srcDate =
      typeof rec.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rec.date.trim())
        ? rec.date.trim().slice(0, 10)
        : typeof rec.reportedDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rec.reportedDate.trim())
          ? rec.reportedDate.trim().slice(0, 10)
          : undefined;

    const validHttp = isSafeHttpUrl(rawUrl) && !isNonHttpTemplatePlaceholder(rawUrl);
    const placeholderUrl = !validHttp || isPlaceholderUrlString(rawUrl);

    if (validHttp) {
      const safeUrl = rawUrl;
      const fallbackTitle = new URL(safeUrl).hostname;
      const title =
        typeof rec.title === 'string' && rec.title.trim()
          ? rec.title.trim().slice(0, 120)
          : fallbackTitle;
      const ref: NormalizedSourceRef = {
        id: rawId,
        title,
        url: safeUrl,
        ...(srcType ? { sourceType: srcType } : {}),
        ...(srcDate ? { date: srcDate } : {}),
        isPlaceholderUrl: placeholderUrl,
      };
      sourceById.set(rawId, ref);
      if (!sourceById.has(`s${sIdx + 1}`)) {
        sourceById.set(`s${sIdx + 1}`, ref);
      }
      if (!seenUrls.has(safeUrl) && sources.length < 12) {
        seenUrls.add(safeUrl);
        sources.push({ title, url: safeUrl });
      }
    } else if (typeof rec.title === 'string' && rec.title.trim()) {
      const ref: NormalizedSourceRef = {
        id: rawId,
        title: rec.title.trim().slice(0, 120),
        ...(srcType ? { sourceType: srcType } : {}),
        ...(srcDate ? { date: srcDate } : {}),
        isPlaceholderUrl: true,
      };
      sourceById.set(rawId, ref);
    }
  });

  const resolveSourceRef = (rec: Record<string, unknown>): NormalizedSourceRef | null => {
    const rawKey =
      typeof rec.src === 'string'
        ? rec.src.trim().toLowerCase()
        : typeof rec.sourceId === 'string'
          ? rec.sourceId.trim().toLowerCase()
          : '';
    if (rawKey && sourceById.has(rawKey)) {
      return sourceById.get(rawKey) ?? null;
    }
    return null;
  };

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

    const ref = resolveSourceRef(drv);
    const rawMetrics = Array.isArray(drv.targetMetrics)
      ? drv.targetMetrics
      : typeof drv.targetMetric === 'string'
        ? [drv.targetMetric]
        : ['sales'];
    const targetMetrics = rawMetrics
      .map(coerceMetric)
      .filter((m): m is GuidanceMetric => m !== null);

    const safeUrl =
      isSafeHttpUrl(drv.sourceUrl) && !isNonHttpTemplatePlaceholder(drv.sourceUrl)
        ? drv.sourceUrl.trim()
        : ref?.url ?? defaultSourceUrl;

    const id =
      typeof drv.id === 'string' && drv.id.trim()
        ? drv.id.trim()
        : `drv-ext-${resolvedTicker}-${idx}-${driverName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}`;

    const drvSpeaker = parseSpeakerAttribution(
      typeof drv.speaker === 'string' ? drv.speaker : undefined,
      typeof drv.speakerName === 'string' ? drv.speakerName : undefined,
      typeof drv.speakerDesignation === 'string' ? drv.speakerDesignation : undefined,
    );
    const resolvedSourceType =
      drv.sourceType != null
        ? coerceSourceType(drv.sourceType)
        : ref?.sourceType ?? 'concall';
    if (drv.sourceType != null && resolvedSourceType === 'analyst' && !ref) {
      analystSourceCount++;
    }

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
      speaker: drvSpeaker.display.slice(0, 100),
      ...(drvSpeaker.speakerName ? { speakerName: drvSpeaker.speakerName.slice(0, 80) } : {}),
      ...(drvSpeaker.speakerDesignation
        ? { speakerDesignation: drvSpeaker.speakerDesignation.slice(0, 80) }
        : {}),
      sourceType: resolvedSourceType,
      sourceDate: coerceIsoDate(drv.sourceDate ?? drv.date ?? ref?.date, todayIso),
      sourceTitle: String(drv.sourceTitle ?? ref?.title ?? sourceSummary).trim().slice(0, 120),
      ...(safeUrl ? { sourceUrl: safeUrl } : {}),
    });
  });

  // 3) Guidance Period Entries (supports compact flat entries + legacy currentRange & revisions[])
  const rawEntries = Array.isArray(rawObj.entries) ? rawObj.entries : [];
  const entries: GuidancePeriodEntry[] = [];
  let verifiedCitationCount = 0;
  let unverifiedCitationCount = 0;

  rawEntries.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    const metric = coerceMetric(item.metric);
    const rawPeriodLabel = String(item.periodLabel ?? item.period ?? '').trim();
    if (!metric || !rawPeriodLabel) {
      warnings.push(`${resolvedTicker}: skipped entry #${idx + 1} (missing valid metric or period).`);
      return;
    }

    const entrySourceRef = resolveSourceRef(item);

    // Half-year labels (H1 FYxx / H2 FYxx) map directly onto ending quarter as estimated quarterly entry
    const halfYear = normalizeHalfYearPeriodLabel(rawPeriodLabel);
    const periodLabel = halfYear ? halfYear.normalizedLabel : rawPeriodLabel;
    const frequency: GuidanceFrequency = halfYear
      ? 'quarterly'
      : coerceFrequency(item.frequency, periodLabel);
    const valueType = coerceValueType(item.valueType, metric);
    const periodEndDate = halfYear
      ? halfYear.periodEndDate
      : typeof item.periodEndDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.periodEndDate.trim())
        ? item.periodEndDate.trim()
        : resolveGuidancePeriodDate(periodLabel, frequency);

    const rawDerivation =
      typeof item.derivationBasis === 'string' && item.derivationBasis.trim()
        ? item.derivationBasis.trim().slice(0, 400)
        : undefined;
    const entryDerivationBasis =
      rawDerivation ??
      (halfYear
        ? `Estimated for ending quarter (${halfYear.normalizedLabel}) from ${halfYear.halfLabel} guidance.`
        : undefined);
    const entryGuidanceBasis: GuidanceBasis = halfYear
      ? 'estimated'
      : coerceGuidanceBasis(item.guidanceBasis ?? item.basis, entryDerivationBasis);

    const nestedRange =
      item.currentRange && typeof item.currentRange === 'object'
        ? (item.currentRange as Record<string, unknown>)
        : null;

    const rawPhraseCandidate =
      (typeof nestedRange?.rawPhrase === 'string' && nestedRange.rawPhrase.trim()) ||
      (typeof item.rawPhrase === 'string' && item.rawPhrase.trim()) ||
      undefined;
    const rawPhrase = rawPhraseCandidate ? rawPhraseCandidate.slice(0, 120) : undefined;

    let low = toFiniteNumberOrNull(nestedRange?.low ?? item.low ?? item.value);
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
      const revRef = resolveSourceRef(rev) ?? entrySourceRef;
      const rPhrase =
        typeof rev.rawPhrase === 'string' && rev.rawPhrase.trim()
          ? rev.rawPhrase.trim().slice(0, 120)
          : rawPhrase;

      let rLow = toFiniteNumberOrNull(rev.low ?? rev.value);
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
      const safeUrl =
        isSafeHttpUrl(rev.sourceUrl) && !isNonHttpTemplatePlaceholder(rev.sourceUrl)
          ? rev.sourceUrl.trim()
          : revRef?.url ?? defaultSourceUrl;
      const revId =
        typeof rev.id === 'string' && rev.id.trim()
          ? rev.id.trim()
          : `rev-ext-${resolvedTicker}-${idx}-${rIdx}`;
      const revSpeaker = parseSpeakerAttribution(
        typeof rev.speaker === 'string' ? rev.speaker : undefined,
        typeof rev.speakerName === 'string' ? rev.speakerName : undefined,
        typeof rev.speakerDesignation === 'string' ? rev.speakerDesignation : undefined,
      );
      const revDerivation =
        typeof rev.derivationBasis === 'string' && rev.derivationBasis.trim()
          ? rev.derivationBasis.trim().slice(0, 400)
          : entryDerivationBasis;
      const revBasis: GuidanceBasis =
        rev.guidanceBasis != null || rev.basis != null
          ? coerceGuidanceBasis(rev.guidanceBasis ?? rev.basis, revDerivation)
          : entryGuidanceBasis;
      const resolvedSrcType =
        rev.sourceType != null
          ? coerceSourceType(rev.sourceType)
          : revRef?.sourceType ?? (item.sourceType != null ? coerceSourceType(item.sourceType) : 'concall');
      if (rev.sourceType != null && resolvedSrcType === 'analyst' && !revRef) {
        analystSourceCount++;
      }

      const quoteText = String(rev.quote ?? rNorm.rawPhrase ?? `Guided ${periodLabel} ${metric}`)
        .trim()
        .slice(0, 300);
      const hasRealQuote = typeof rev.quote === 'string' && rev.quote.trim().length >= 8;

      if (
        safeUrl &&
        isVerifiedPrimaryHttpUrl(safeUrl) &&
        resolvedSrcType !== 'analyst' &&
        hasRealQuote
      ) {
        verifiedCitationCount++;
      } else {
        unverifiedCitationCount++;
      }

      sanitizedRevs.push({
        id: revId,
        asOfQuarter: String(rev.asOfQuarter ?? rev.asOf ?? item.asOf ?? 'Latest Call')
          .trim()
          .slice(0, 36),
        reportedDate: coerceIsoDate(rev.reportedDate ?? rev.date ?? revRef?.date, todayIso),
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
        sourceType: resolvedSrcType,
        sourceTitle: String(rev.sourceTitle ?? revRef?.title ?? sourceSummary).trim().slice(0, 120),
        ...(safeUrl ? { sourceUrl: safeUrl } : {}),
        quote: quoteText,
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
      const entrySpeaker = parseSpeakerAttribution(
        typeof item.speaker === 'string' ? item.speaker : undefined,
        typeof item.speakerName === 'string' ? item.speakerName : undefined,
        typeof item.speakerDesignation === 'string' ? item.speakerDesignation : undefined,
      );
      const entrySourceUrl =
        isSafeHttpUrl(item.sourceUrl) && !isNonHttpTemplatePlaceholder(item.sourceUrl)
          ? item.sourceUrl.trim()
          : entrySourceRef?.url ?? defaultSourceUrl;
      const entrySourceTitle =
        typeof item.sourceTitle === 'string' && item.sourceTitle.trim()
          ? item.sourceTitle.trim().slice(0, 120)
          : entrySourceRef?.title ?? sourceSummary.slice(0, 120);
      const entryReportedDate = coerceIsoDate(
        item.reportedDate ?? item.date ?? entrySourceRef?.date,
        todayIso,
      );
      const entryAsOf =
        typeof item.asOfQuarter === 'string' && item.asOfQuarter.trim()
          ? item.asOfQuarter.trim().slice(0, 40)
          : typeof item.asOf === 'string' && item.asOf.trim()
            ? item.asOf.trim().slice(0, 40)
            : 'External Import';
      const resolvedSrcType =
        item.sourceType != null
          ? coerceSourceType(item.sourceType)
          : entrySourceRef?.sourceType ?? 'concall';
      if (item.sourceType != null && resolvedSrcType === 'analyst' && !entrySourceRef) {
        analystSourceCount++;
      }

      const hasRealQuote = typeof item.quote === 'string' && item.quote.trim().length >= 8;
      const entryQuote = hasRealQuote
        ? (item.quote as string).trim().slice(0, 300)
        : currentRange.rawPhrase || `Guided ${periodLabel} range`;

      if (
        entrySourceUrl &&
        isVerifiedPrimaryHttpUrl(entrySourceUrl) &&
        resolvedSrcType !== 'analyst' &&
        hasRealQuote
      ) {
        verifiedCitationCount++;
      } else {
        unverifiedCitationCount++;
      }

      sanitizedRevs.push({
        id: `rev-ext-${resolvedTicker}-${idx}-0`,
        asOfQuarter: entryAsOf,
        reportedDate: entryReportedDate,
        low: currentRange.low,
        mid: currentRange.mid,
        high: currentRange.high,
        ...(currentRange.rawPhrase ? { rawPhrase: currentRange.rawPhrase } : {}),
        guidanceBasis: entryGuidanceBasis,
        ...(entryDerivationBasis ? { derivationBasis: entryDerivationBasis } : {}),
        direction: 'initial',
        speaker: entrySpeaker.display.slice(0, 100),
        ...(entrySpeaker.speakerName
          ? { speakerName: entrySpeaker.speakerName.slice(0, 80) }
          : {}),
        ...(entrySpeaker.speakerDesignation
          ? { speakerDesignation: entrySpeaker.speakerDesignation.slice(0, 80) }
          : {}),
        sourceType: resolvedSrcType,
        sourceTitle: entrySourceTitle,
        ...(entrySourceUrl ? { sourceUrl: entrySourceUrl } : {}),
        quote: entryQuote,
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
        : inferIsHistorical(matchedPeer, metric, periodEndDate, frequency);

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
      guidanceBasis: entryGuidanceBasis,
      ...(entryDerivationBasis ? { derivationBasis: entryDerivationBasis } : {}),
      currentRange,
      isHistorical,
      derivedFromDriverIds,
      revisions: recomputeRevisionDirections(sanitizedRevs),
    });
  });

  if (analystSourceCount > 0) {
    warnings.push(
      `${resolvedTicker}: ${analystSourceCount} analyst/third-party source reference(s) flagged — prefer primary NSE/BSE filings, investor PPTs, or earnings concalls.`,
    );
  }
  if (entries.length > 0 && unverifiedCitationCount > 0) {
    warnings.push(
      `${resolvedTicker}: ${unverifiedCitationCount} snapshot(s) lack a verified primary source URL or verbatim quote.`,
    );
  }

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

  const fallbackHorizonLabel =
    entries.find((e) => !e.isHistorical && e.frequency === 'yearly')?.periodLabel ||
    matchedPeer?.screener.profitLoss.columns.slice(-1)[0]?.replace(/\s*\([^)]*\)$/, '').trim() ||
    'FY27E';

  const guidance = normalizeManagementGuidance({
    ticker: resolvedTicker,
    companyName,
    horizonLabel:
      typeof rawObj.horizonLabel === 'string' && rawObj.horizonLabel.trim()
        ? rawObj.horizonLabel.trim().slice(0, 32)
        : fallbackHorizonLabel,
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

  return {
    guidance,
    verifiedCitationCount,
    unverifiedCitationCount,
    analystSourceCount,
  };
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
 *  1) Compact or PeerLens v2 bundle (`{ guidanceByTicker: { TRENT: {...} } }`)
 *  2) Direct ticker map (`{ TRENT: {...}, VMART: {...} }`)
 *  3) Single-stock object (`{ ticker: "TRENT", sources: [...], entries: [...], drivers: [...] }`)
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
    const {
      guidance: normalized,
      verifiedCitationCount,
      unverifiedCitationCount,
      analystSourceCount,
    } = normalizeExternalCompanyObject(obj, ticker, matchedPeer, warnings);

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
    const directCount = normalized.entries.filter(
      (e) => (e.guidanceBasis ?? 'direct') === 'direct',
    ).length;
    const estimatedCount = normalized.entries.length - directCount;

    summaries.push({
      ticker,
      companyName: normalized.companyName,
      matchedLoadedPeer: Boolean(matchedPeer),
      historicalEntryCount,
      forwardEntryCount,
      revisionCount,
      driverCount: normalized.drivers.length,
      sourceCount: normalized.sources.length,
      directCount,
      estimatedCount,
      verifiedCitationCount,
      unverifiedCitationCount,
      analystSourceCount,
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
