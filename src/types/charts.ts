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

export type TimeframeRange = '1y' | '3y' | '5y';

export type ScreenerSectionKey =
  | 'quarters'
  | 'profitLoss'
  | 'balanceSheet'
  | 'cashFlow'
  | 'ratios'
  | 'shareholdingQuarterly';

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
