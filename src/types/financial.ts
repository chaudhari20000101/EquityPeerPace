export interface WeeklyPricePoint {
  date: string; // Canonical ISO week date YYYY-MM-DD
  timestamp: number; // Unix ms
  close: number; // Split-adjusted weekly close (INR)
}

export interface FinancialRow {
  label: string;
  values: (number | null)[];
  rawValues: string[];
  isStrong: boolean;
  isPercent: boolean;
}

export interface FinancialTable {
  columns: string[];
  rows: FinancialRow[];
}

export interface ScreenerTopRatios {
  marketCapCr: number | null;
  currentPrice: number | null;
  high52W: number | null;
  low52W: number | null;
  stockPE: number | null;
  bookValue: number | null;
  dividendYieldPct: number | null;
  rocePct: number | null;
  roePct: number | null;
  faceValue: number | null;
}

export interface ScreenerData {
  ticker: string;
  companyName: string;
  sourceType: 'consolidated' | 'standalone';
  screenerUrl: string;
  basicIndustry?: string;
  topRatios: ScreenerTopRatios;
  quarters: FinancialTable;
  profitLoss: FinancialTable;
  balanceSheet: FinancialTable;
  cashFlow: FinancialTable;
  ratios: FinancialTable;
  shareholdingQuarterly: FinancialTable;
}

export type PriceDataSource = 'yahoo' | 'moneycontrol' | 'groww' | 'csv' | 'unavailable';

export interface CompanyPeerData {
  ticker: string;
  yahooSymbol: string;
  companyName: string;
  latestPrice: number | null;
  dayChangePct: number | null;
  currency: string;
  weeklyPrices: WeeklyPricePoint[];
  screener: ScreenerData;
  fetchedAt: string;
  fundamentalsFetchedAt?: string | null;
  pricesFetchedAt?: string | null;
  lastFetchError?: string | null;
  lastFetchAttemptAt?: string | null;
  dataSource?: 'live' | 'screener_html';
  priceHistoryStatus?: 'live' | 'unavailable';
  priceSource?: PriceDataSource;
  sourceNote?: string;
  /** True when loaded from lightweight workspace bootstrap index before on-demand full hydration. */
  isSummaryOnly?: boolean;
}

export interface PeerFetchError {
  ticker: string;
  message: string;
  rateLimited?: boolean;
}

export interface PeersApiResponse {
  peers: CompanyPeerData[];
  errors: PeerFetchError[];
  fetchedAt: string;
}

export interface SinglePeerApiResponse {
  peer: CompanyPeerData;
  fromCache: boolean;
  warning?: string;
  fetchedAt: string;
}

export interface ImportScreenerHtmlFilePayload {
  fileName: string;
  ticker?: string;
  html: string;
}

export interface ImportScreenerHtmlResponse {
  peers: CompanyPeerData[];
  warnings: string[];
  errors: PeerFetchError[];
  fetchedAt: string;
}

export interface ImportPriceCsvResponse {
  ticker: string;
  weeklyPrices: WeeklyPricePoint[];
  latestPrice: number | null;
  priceSource: 'csv';
  dateRangeLabel: string;
  rowCount: number;
  fetchedAt: string;
}

export type PeerQueueItemStatus =
  | 'pending'
  | 'fetching'
  | 'done'
  | 'cached'
  | 'failed'
  | 'cancelled';

export interface PeerFetchProgressState {
  active: boolean;
  total: number;
  completed: number;
  currentTicker: string | null;
  phase: 'fetching' | 'pacing' | 'idle';
  pacingRemainingMs: number;
  statusMessage: string;
  tickers: string[];
  itemStatus: Record<string, PeerQueueItemStatus>;
  listId?: string | null;
  listName?: string | null;
}

export interface GuidanceSourceCitation {
  title: string;
  url: string;
}

export interface GuidanceTargets {
  salesGrowthPct: number | null;
  opmPct: number | null;
  netProfitGrowthPct: number | null;
  epsTarget: number | null;
}

export type GuidanceMetric =
  | 'sales'
  | 'opm'
  | 'ebitda'
  | 'net_profit'
  | 'eps'
  | 'capex'
  | 'gross_npa'
  | 'net_npa'
  | 'inventory_days'
  | 'borrowings';

export type GuidanceFrequency = 'quarterly' | 'yearly';

export type GuidanceValueType =
  | 'growth_pct'
  | 'margin_pct'
  | 'absolute_cr'
  | 'eps_inr'
  | 'days';

export type GuidanceBasis = 'direct' | 'estimated';

export type GuidanceRevisionDirection =
  | 'initial'
  | 'raised'
  | 'reiterated'
  | 'lowered'
  | 'narrowed'
  | 'widened';

export type GuidanceSourceType =
  | 'concall'
  | 'ppt'
  | 'business_update'
  | 'quarterly_report'
  | 'annual_report'
  | 'filing'
  | 'analyst';

export type GuidanceDriverSector = 'retail' | 'manufacturing' | 'it_banks' | 'general';

export type GuidanceVerdict = 'beat' | 'in_range' | 'missed' | 'pending';

export type ManagementStyle =
  | 'Conservative'
  | 'Accurate'
  | 'Aggressive'
  | 'Mixed'
  | 'Unrated';

export interface GuidanceRange {
  low: number;
  mid: number;
  high: number;
  rawPhrase?: string;
}

export interface GuidanceRevisionSnapshot {
  id: string;
  asOfQuarter: string; // e.g. "Q1 FY26", "Q2 FY26"
  reportedDate: string; // ISO YYYY-MM-DD
  low: number;
  mid: number;
  high: number;
  rawPhrase?: string;
  speaker?: string; // Backward-compatible combined speaker string, e.g. "P. Venkatesalu, MD & CEO"
  speakerName?: string; // Structured name, e.g. "P. Venkatesalu"
  speakerDesignation?: string; // Structured role, e.g. "MD & CEO"
  guidanceBasis?: GuidanceBasis; // 'direct' | 'estimated'
  derivationBasis?: string; // Explains how an estimated range was derived and from what data
  sourceType: GuidanceSourceType;
  sourceTitle: string;
  sourceUrl?: string;
  quote: string;
  direction: GuidanceRevisionDirection;
}

export type GuidanceOrigin = 'ai_web' | 'manual' | 'document';

export interface GuidanceDriverReference {
  id: string;
  sectorType: GuidanceDriverSector;
  driverName: string; // e.g. "Zudio Store Additions", "Capex & Asset Turn", "Deal TCV"
  guidedRangeText: string; // e.g. "40–50 stores / FY27"
  targetMetrics: GuidanceMetric[];
  derivationNote: string; // Explains how unit driver feeds Sales / OPM / EBITDA / PAT / Capex etc.
  speaker: string; // Backward-compatible combined speaker string
  speakerName?: string;
  speakerDesignation?: string;
  sourceType: GuidanceSourceType;
  sourceDate: string;
  sourceTitle: string;
  sourceUrl?: string;
  origin?: GuidanceOrigin;
}

export interface GuidancePeriodEntry {
  id: string;
  metric: GuidanceMetric;
  frequency: GuidanceFrequency;
  periodLabel: string; // e.g. "Sep 2025", "Dec 2025", "FY26E", "FY27E", "FY28E"
  periodEndDate: string; // ISO YYYY-MM-DD
  valueType: GuidanceValueType;
  currentRange: GuidanceRange;
  guidanceBasis?: GuidanceBasis; // Defaults to 'direct' when omitted in legacy records
  derivationBasis?: string; // Documented methodology & source inputs for 'estimated' entries
  isHistorical: boolean;
  derivedFromDriverIds: string[];
  revisions: GuidanceRevisionSnapshot[];
  origin?: GuidanceOrigin;
}

export interface ManagementGuidance {
  ticker: string;
  companyName: string;
  horizonLabel: string; // e.g. "FY27E" or "FY26E–FY28E"
  targets: GuidanceTargets;
  entries: GuidancePeriodEntry[];
  drivers: GuidanceDriverReference[];
  statements: string[];
  sources: GuidanceSourceCitation[];
  sourceSummary: string;
  extractedAt: string;
  aiFetchedAt?: string | null;
  isUserCustomized?: boolean;
}

export interface GuidanceArchiveSnapshot {
  id: string;
  ticker: string;
  aiFetchedAt: string | null;
  archivedAt: string;
  entryCount: number;
  reason: string;
  horizonLabel?: string;
  sourceSummary?: string;
  entries: GuidancePeriodEntry[];
  drivers: GuidanceDriverReference[];
  statements: string[];
  sources: GuidanceSourceCitation[];
}

export interface GuidanceCredibilitySummary {
  evaluatedCount: number;
  beatCount: number;
  inRangeCount: number;
  missedCount: number;
  hitRatePct: number | null;
  managementStyle: ManagementStyle;
  netRevisionTrend: 'raised' | 'steady' | 'lowered' | 'none';
  latestSalesGrowthRange: GuidanceRange | null;
  latestSalesDirection: GuidanceRevisionDirection | null;
}

export type HeatmapCellStatus = GuidanceVerdict | 'untracked';

export type HeatmapQuarterStatus =
  | 'in_range'
  | 'beat'
  | 'missed'
  | 'mixed'
  | 'pending'
  | 'untracked';

export type ReliabilityTier = 'High' | 'Moderate' | 'Low' | 'Unrated';

export interface GuidanceHeatmapCell {
  metric: GuidanceMetric;
  quarterLabel: string;
  quarterEndDate: string;
  status: HeatmapCellStatus;
  entryId: string | null;
  valueType: GuidanceValueType | null;
  guidanceBasis?: GuidanceBasis;
  rawPhrase?: string;
  guidedRange: GuidanceRange | null;
  resolvedRange: GuidanceRange | null;
  actual: number | null;
  variancePct: number | null;
}

export interface GuidanceHeatmapQuarterSummary {
  quarterLabel: string;
  shortLabel: string; // e.g. "Sep '25"
  quarterEndDate: string;
  status: HeatmapQuarterStatus;
  evaluatedCount: number;
  inRangeCount: number;
  beatCount: number;
  missedCount: number;
}

export interface GuidanceHeatmapMetricRow {
  metric: GuidanceMetric;
  label: string;
  cells: GuidanceHeatmapCell[];
  evaluatedCount: number;
  inRangeCount: number;
  beatCount: number;
  missedCount: number;
}

export interface GuidanceReliabilityHeatmapData {
  quarters: GuidanceHeatmapQuarterSummary[];
  rows: GuidanceHeatmapMetricRow[];
  evaluatedCount: number;
  inRangeCount: number;
  beatCount: number;
  missedCount: number;
  strictInRangePct: number | null; // % strictly inside [low, high]
  withinOrBeatPct: number | null; // % in_range or beat (met/exceeded floor)
  reliabilityTier: ReliabilityTier;
}

export interface ProjectedRangeValue {
  low: number | null;
  mid: number | null;
  high: number | null;
}

export interface ProjectedPeriodColumn {
  horizonLabel: string;
  periodEndDate: string;
  basisNote: string;
  sales: ProjectedRangeValue;
  expenses: ProjectedRangeValue;
  operatingProfit: ProjectedRangeValue;
  opmPct: ProjectedRangeValue;
  netProfit: ProjectedRangeValue;
  eps: ProjectedRangeValue;
  salesGrowthRange: ProjectedRangeValue;
  latestDirection: GuidanceRevisionDirection | null;
}

export interface ChartGuidanceMarkerMeta {
  entryId: string;
  ticker: string;
  metric: GuidanceMetric;
  periodLabel: string;
  isHistorical: boolean;
  guidanceBasis?: GuidanceBasis;
  derivationBasis?: string;
  rawPhrase?: string;
  valueType: GuidanceValueType;
  originalLow: number;
  originalMid: number;
  originalHigh: number;
  low: number; // Chart-native unit value (₹ Cr, %, ₹, days)
  mid: number;
  high: number;
  actual: number | null;
  verdict: GuidanceVerdict;
  variancePct: number | null;
  revisionCount: number;
  latestDirection: GuidanceRevisionDirection;
  latestAsOfQuarter: string;
  latestSpeaker?: string;
  latestSourceType?: GuidanceSourceType;
  latestQuote?: string;
  unit: MetricUnit;
}

export interface WeeklyPePoint {
  date: string;
  pe: number;
}

export interface ProjectedFinancials {
  horizonLabel: string;
  baseSales: number | null;
  baseOperatingProfit: number | null;
  baseOpmPct: number | null;
  baseNetProfit: number | null;
  baseEps: number | null;
  projectedSales: number | null;
  projectedExpenses: number | null;
  projectedOperatingProfit: number | null;
  projectedOpmPct: number | null;
  projectedNetProfit: number | null;
  projectedEps: number | null;
  impliedSalesGrowthPct: number | null;
  impliedNetProfitGrowthPct: number | null;
  basisNote: string;
}

export interface ForwardValuationRange {
  low: number;
  mid: number;
  high: number;
}

export interface ForwardValuationHorizon {
  horizonLabel: string;
  periodEndDate: string;
  forwardPe: ForwardValuationRange | null;
  forwardEvEbitda: ForwardValuationRange | null;
  projectedEpsMid: number | null;
  projectedNetProfitMid: number | null;
  projectedEbitdaMid: number | null;
  basisNote: string;
}

export interface PeerForwardValuationSummary {
  horizonLabel: string | null;
  forwardPe: ForwardValuationRange | null;
  forwardEvEbitda: ForwardValuationRange | null;
  trailingEvEbitda: number | null;
  marketCapCr: number | null;
  enterpriseValueCr: number | null;
  horizons: ForwardValuationHorizon[];
}

export type MetricUnit = 'INR' | 'Cr' | '%' | 'x' | 'days' | 'count';

export type MetricCategory =
  | 'Market'
  | 'Quarterly Results'
  | 'Profit & Loss (Yearly)'
  | 'Trailing 12M'
  | 'Balance Sheet'
  | 'Cash Flows'
  | 'Ratios'
  | 'Shareholding Pattern'
  | 'Valuation'
  | 'Custom Ratios';

export type BuiltInMetricKey =
  | 'stock_price'
  // Quarterly Results
  | 'q_sales'
  | 'q_expenses'
  | 'q_op'
  | 'q_opm'
  | 'q_other_income'
  | 'q_interest'
  | 'q_depreciation'
  | 'q_pbt'
  | 'q_tax_pct'
  | 'q_net_profit'
  | 'q_eps'
  | 'q_gross_npa'
  | 'q_net_npa'
  // Profit & Loss (Yearly)
  | 'y_sales'
  | 'y_expenses'
  | 'y_op'
  | 'y_opm'
  | 'y_other_income'
  | 'y_interest'
  | 'y_depreciation'
  | 'y_pbt'
  | 'y_tax_pct'
  | 'y_net_profit'
  | 'y_eps'
  | 'y_dividend_payout'
  // Trailing 12M (Rolling 4Q)
  | 'ttm_sales'
  | 'ttm_op'
  | 'ttm_net_profit'
  | 'ttm_eps'
  // Balance Sheet
  | 'bs_equity_capital'
  | 'bs_reserves'
  | 'bs_deposits'
  | 'bs_borrowings'
  | 'bs_other_liabilities'
  | 'bs_total_liabilities'
  | 'bs_fixed_assets'
  | 'bs_cwip'
  | 'bs_investments'
  | 'bs_other_assets'
  | 'bs_total_assets'
  // Cash Flows
  | 'cf_operating'
  | 'cf_investing'
  | 'cf_financing'
  | 'cf_net'
  | 'cf_fcf'
  | 'cf_cfo_ebitda'
  // Ratios
  | 'ratio_debtor_days'
  | 'ratio_inventory_days'
  | 'ratio_days_payable'
  | 'ratio_ccc'
  | 'ratio_wc_days'
  | 'ratio_roce'
  | 'ratio_roe'
  // Shareholding Pattern (Quarterly)
  | 'shp_promoters'
  | 'shp_fii'
  | 'shp_dii'
  | 'shp_govt'
  | 'shp_public'
  | 'shp_others'
  | 'shp_shareholders'
  // Valuation
  | 'hist_pe'
  | 'val_q_pe'
  | 'val_q_ev_ebitda'
  | 'val_q_pb'
  | 'val_q_mcap_sales'
  | 'val_fwd_pe'
  | 'val_fwd_ev_ebitda';

export type CustomMetricKey = `custom_${string}`;

export type MetricKey = BuiltInMetricKey | CustomMetricKey;

export interface MetricDefinition {
  key: MetricKey;
  label: string;
  shortLabel: string;
  unit: MetricUnit;
  category: MetricCategory;
  isStepSeries: boolean;
  /** Present only for derived metrics computed in-app rather than taken directly from Screener.in tables */
  derivationNote?: string;
}

export interface ChartPaneConfig {
  id: string;
  metric: MetricKey;
}

export interface ValuationBandStats {
  ticker: string;
  metric: MetricKey;
  current: number | null;
  median: number;
  mean: number;
  stdDev: number;
  upper1Sd: number;
  lower1Sd: number;
  p25: number;
  p75: number;
  sampleCount: number;
  zScore: number | null;
}

export interface CustomFormulaMetric {
  id: string;
  key: CustomMetricKey;
  label: string;
  shortLabel: string;
  formula: string;
  unit: MetricUnit;
  description?: string;
  createdAt: string;
}

export interface SavedChartLayout {
  id: string;
  name: string;
  metrics: MetricKey[];
  timeframe?: TimeframeRange;
  fairComparison?: boolean;
  multiYAxis?: boolean;
  isBuiltIn?: boolean;
  description?: string;
  updatedAt: string;
}

export type StudySectionId = 'charts' | 'comparison' | 'guidance' | 'financials';

export interface CrossPeerScorecardMetricCell {
  evaluated: number;
  hits: number;
  missed: number;
  latestVerdict: GuidanceVerdict;
  latestEntryId: string | null;
  latestPeriodLabel: string | null;
}

export interface CrossPeerScorecardRow {
  ticker: string;
  companyName: string;
  horizonLabel: string | null;
  evaluatedCount: number;
  beatCount: number;
  inRangeCount: number;
  missedCount: number;
  hitRatePct: number | null;
  strictInRangePct: number | null;
  avgDriftPct: number | null;
  managementStyle: ManagementStyle;
  reliabilityTier: ReliabilityTier;
  netRevisionTrend: 'raised' | 'steady' | 'lowered' | 'none';
  latestSalesRange: GuidanceRange | null;
  metricVerdicts: Partial<
    Record<'sales' | 'opm' | 'ebitda' | 'net_profit' | 'eps', CrossPeerScorecardMetricCell>
  >;
  quarterVerdicts: {
    quarterLabel: string;
    shortLabel: string;
    quarterEndDate: string;
    status: HeatmapQuarterStatus;
    hits: number;
    evaluated: number;
    primaryEntryId: string | null;
  }[];
}

export type TimeframeRange = '1y' | '3y' | '5y';

export type ScreenerSectionKey =
  | 'quarters'
  | 'profitLoss'
  | 'balanceSheet'
  | 'cashFlow'
  | 'ratios'
  | 'shareholdingQuarterly';

export interface GuidanceDriftMetricDetail {
  metric: GuidanceMetric;
  entryId: string;
  valueType: GuidanceValueType;
  guidanceBasis?: GuidanceBasis;
  rawPhrase?: string;
  guidedLow: number;
  guidedMid: number;
  guidedHigh: number;
  actual: number;
  driftPct: number | null;
  verdict: GuidanceVerdict;
}

export interface GuidanceDriftQuarterPoint {
  quarterLabel: string;
  shortLabel: string;
  quarterEndDate: string;
  sales: number | null;
  opm: number | null;
  ebitda?: number | null;
  net_profit: number | null;
  eps: number | null;
  capex?: number | null;
  gross_npa?: number | null;
  net_npa?: number | null;
  inventory_days?: number | null;
  borrowings?: number | null;
  details: Partial<Record<GuidanceMetric, GuidanceDriftMetricDetail>>;
}

export interface GuidanceDriftMetricSummary {
  metric: GuidanceMetric;
  label: string;
  shortLabel: string;
  color: string;
  evaluatedQuarters: number;
  avgDriftPct: number | null;
  bias: 'Conservative' | 'Aggressive' | 'Aligned' | 'Unrated';
}

export interface GuidanceDriftSeriesData {
  points: GuidanceDriftQuarterPoint[];
  summaries: Record<GuidanceMetric, GuidanceDriftMetricSummary>;
  activeMetrics: GuidanceMetric[];
  totalEvaluatedPoints: number;
  overallAvgDriftPct: number | null;
}

export type PeerRadarAxisKey =
  | 'revenue_growth'
  | 'opm'
  | 'net_profit_margin'
  | 'eps_growth';

export interface PeerRadarRawMetrics {
  ticker: string;
  companyName: string;
  revenue_growth: number | null;
  opm: number | null;
  net_profit_margin: number | null;
  eps_growth: number | null;
}

export interface PeerRadarAxisPoint {
  axisKey: PeerRadarAxisKey;
  axisLabel: string;
  shortLabel: string;
  minRaw: number | null;
  maxRaw: number | null;
  rawByTicker: Record<string, number | null>;
  scoresByTicker: Record<string, number | null>;
  // Dynamic ticker keys for Recharts Radar `dataKey={ticker}`
  [ticker: string]:
    | string
    | number
    | null
    | Record<string, number | null>;
}

export interface PeerRadarChartData {
  axes: PeerRadarAxisPoint[];
  peerMetrics: PeerRadarRawMetrics[];
  isSinglePeer: boolean;
  hasAnyMetricData: boolean;
}

export type PeerListVisibility = 'public' | 'private';

export interface SavedPeerList {
  id: string;
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  visibility?: PeerListVisibility;
  ownerId?: string;
  ownerName?: string;
  ownerLabel?: string;
  cloneCount?: number;
  source?: 'admin' | 'firestore' | 'local';
  pinned?: boolean;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScreenerMarketBreadcrumb {
  label: string;
  path: string;
  url: string;
}

export interface ScreenerMarketIndustry {
  path: string;
  url: string;
  name: string;
  companyCount: number | null;
  totalMarketCapCr: number | null;
  medianMarketCapCr: number | null;
  medianPe: number | null;
  salesGrowthPct: number | null;
  opmPct: number | null;
  rocePct: number | null;
  return1yPct: number | null;
}

export interface ScreenerMarketCompany {
  name: string;
  ticker: string;
  screenerPath: string;
  screenerUrl: string;
  isConsolidated: boolean;
  isBseNumericCode: boolean;
  cmp: number | null;
  pe: number | null;
  marketCapCr: number | null;
  divYieldPct: number | null;
  npQtrCr: number | null;
  qtrProfitVarPct: number | null;
  salesQtrCr: number | null;
  qtrSalesVarPct: number | null;
  rocePct: number | null;
}

export interface ScreenerMarketDirectoryResponse {
  industries: ScreenerMarketIndustry[];
  fetchedAt: string;
  fromCache?: boolean;
}

export interface ScreenerIndustryDetailResponse {
  industryPath: string;
  industryUrl: string;
  industryName: string;
  breadcrumbs: ScreenerMarketBreadcrumb[];
  companies: ScreenerMarketCompany[];
  page: number;
  totalPages: number;
  fetchedAt: string;
  fromCache?: boolean;
}

export interface EquityPeerPaceWorkspaceSnapshot {
  app: 'EquityPeerPace' | 'PeerPace';
  schemaVersion: number;
  exportedAt: string;
  activeTickers: string[];
  peers: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists?: SavedPeerList[];
}

export interface LocalCacheStatusSummary {
  cachedPeerCount: number;
  savedListCount?: number;
  lastSavedAt: string | null;
  source: 'turso' | 'sqlite' | 'indexeddb' | 'memory' | 'imported';
}

export type RefetchScope = 'fundamentals' | 'prices' | 'guidance' | 'all';

export interface UserChartSettings {
  panes: ChartPaneConfig[];
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagEnabled: boolean;
  showGuidanceOverlay: boolean;
  hasCustomizedPanes?: boolean;
}

export type FeedbackCategory =
  | 'bug_report'
  | 'feature_request'
  | 'stock_request'
  | 'guidance_correction'
  | 'general_message';

export type FeedbackAdminStatus =
  | 'new'
  | 'reviewed'
  | 'in_progress'
  | 'resolved'
  | 'archived';

export type RoadmapStatus =
  | 'under_review'
  | 'planned'
  | 'in_progress'
  | 'shipped';

export interface FeedbackDiagnostics {
  activeTickers?: string[];
  focalTicker?: string | null;
  theme?: 'light' | 'dark';
  activeSection?: string;
  peerCount?: number;
}

export interface FeedbackInboxItem {
  id: string;
  category: FeedbackCategory;
  title: string;
  description: string;
  requestedTicker: string | null;
  contactEmail: string | null;
  authorName: string | null;
  authorUid: string | null;
  diagnostics: FeedbackDiagnostics | null;
  adminStatus: FeedbackAdminStatus;
  roadmapStatus: RoadmapStatus;
  isPublicRoadmap: boolean;
  adminReplyNote: string | null;
  upvoteCount: number;
  requestCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicRoadmapItem {
  id: string;
  title: string;
  description: string;
  roadmapStatus: RoadmapStatus;
  upvoteCount: number;
  hasUpvoted: boolean;
  adminReplyNote: string | null;
  authorLabel: string;
  createdAt: string;
  updatedAt: string;
}

export type PublicStockQueueStatus = 'pending' | 'fetched' | 'declined';

export interface PublicStockRequestItem {
  id: string;
  ticker: string;
  title: string;
  note: string | null;
  status: PublicStockQueueStatus;
  requestCount: number;
  isCachedInDb: boolean;
  companyName: string | null;
  adminReplyNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuthStatus {
  authenticated: boolean;
  authMethod?: 'firebase_google' | 'passcode' | 'none';
  adminEmail?: string;
  mode: 'env_passcode' | 'claimed' | 'needs_bootstrap';
  driver: 'turso' | 'local_sqlite';
  cachedStockCount: number;
  savedListCount: number;
  guidanceCount: number;
  marketCacheCount: number;
  unreadInboxCount?: number;
  pendingStockRequestCount?: number;
}

export interface WorkspaceBootstrapResponse {
  driver: 'turso' | 'local_sqlite';
  peersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  guidanceTickers?: string[];
  savedPeerLists: SavedPeerList[];
  chartSettings: UserChartSettings | null;
  adminStatus: AdminAuthStatus;
  lastUpdatedAt: string | null;
}

export interface StockRefetchResponse {
  ticker: string;
  scope: RefetchScope;
  peer?: CompanyPeerData;
  guidance?: ManagementGuidance;
  archivedSnapshot?: GuidanceArchiveSnapshot | null;
  warning?: string;
  skippedCooldown?: boolean;
  fetchedAt: string;
}


