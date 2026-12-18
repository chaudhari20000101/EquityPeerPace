import type {
  BuiltInMetricKey,
  ChartGuidanceMarkerMeta,
  CompanyPeerData,
  CustomFormulaMetric,
  FinancialRow,
  FinancialTable,
  ManagementGuidance,
  MetricCategory,
  MetricDefinition,
  MetricKey,
  PeerRadarAxisKey,
  PeerRadarAxisPoint,
  PeerRadarChartData,
  PeerRadarRawMetrics,
  ProjectedFinancials,
  ScreenerSectionKey,
  TimeframeRange,
  UserChartSettings,
  WeeklyPePoint,
} from '../types/financial.ts';
import {
  evaluateFormulaExpression,
  extractFormulaDependencies,
  isCustomMetricKey,
} from './chartEnhancements.ts';

interface ScreenerMetricSpec extends MetricDefinition {
  section?: ScreenerSectionKey;
  keywords?: string[];
  rollingWindow?: number;
  /** Optional bank/non-bank dynamic label formatting based on matched peer row labels */
  aliasLabels?: {
    primaryKeyword: string;
    primaryLabel: string;
    secondaryKeyword: string;
    secondaryLabel: string;
    mixedLabel: string;
  };
}

export const METRIC_CATEGORIES: MetricCategory[] = [
  'Market',
  'Quarterly Results',
  'Profit & Loss (Yearly)',
  'Trailing 12M',
  'Balance Sheet',
  'Cash Flows',
  'Ratios',
  'Shareholding Pattern',
  'Valuation',
  'Custom Ratios',
];

const METRIC_SPECS: ScreenerMetricSpec[] = [
  // Market
  {
    key: 'stock_price',
    label: 'Stock Price (₹)',
    shortLabel: 'Stock Price',
    unit: 'INR',
    category: 'Market',
    isStepSeries: false,
  },

  // Quarterly Results (1st-level)
  {
    key: 'q_sales',
    label: 'Quarterly Sales / Revenue (₹ Cr)',
    shortLabel: 'Qtr Sales',
    unit: 'Cr',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['sales', 'revenue'],
    aliasLabels: {
      primaryKeyword: 'sales',
      primaryLabel: 'Quarterly Sales (₹ Cr)',
      secondaryKeyword: 'revenue',
      secondaryLabel: 'Quarterly Revenue (₹ Cr)',
      mixedLabel: 'Quarterly Sales / Revenue (₹ Cr)',
    },
  },
  {
    key: 'q_expenses',
    label: 'Quarterly Expenses (₹ Cr)',
    shortLabel: 'Qtr Expenses',
    unit: 'Cr',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['expenses'],
  },
  {
    key: 'q_op',
    label: 'Quarterly Operating / Financing Profit (₹ Cr)',
    shortLabel: 'Qtr Op. Profit',
    unit: 'Cr',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['operating profit', 'financing profit'],
    aliasLabels: {
      primaryKeyword: 'operating profit',
      primaryLabel: 'Quarterly Operating Profit (₹ Cr)',
      secondaryKeyword: 'financing profit',
      secondaryLabel: 'Quarterly Financing Profit (₹ Cr)',
      mixedLabel: 'Quarterly Operating / Financing Profit (₹ Cr)',
    },
  },
  {
    key: 'q_opm',
    label: 'Quarterly OPM / Financing Margin (%)',
    shortLabel: 'Qtr OPM %',
    unit: '%',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['opm %', 'financing margin %'],
    aliasLabels: {
      primaryKeyword: 'opm %',
      primaryLabel: 'Quarterly OPM (%)',
      secondaryKeyword: 'financing margin %',
      secondaryLabel: 'Quarterly Financing Margin (%)',
      mixedLabel: 'Quarterly OPM / Financing Margin (%)',
    },
  },
  {
    key: 'q_other_income',
    label: 'Quarterly Other Income (₹ Cr)',
    shortLabel: 'Qtr Other Inc.',
    unit: 'Cr',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['other income'],
  },
  {
    key: 'q_interest',
    label: 'Quarterly Interest (₹ Cr)',
    shortLabel: 'Qtr Interest',
    unit: 'Cr',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['interest'],
  },
  {
    key: 'q_depreciation',
    label: 'Quarterly Depreciation (₹ Cr)',
    shortLabel: 'Qtr Depr.',
    unit: 'Cr',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['depreciation'],
  },
  {
    key: 'q_pbt',
    label: 'Quarterly Profit Before Tax (₹ Cr)',
    shortLabel: 'Qtr PBT',
    unit: 'Cr',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['profit before tax'],
  },
  {
    key: 'q_tax_pct',
    label: 'Quarterly Tax (%)',
    shortLabel: 'Qtr Tax %',
    unit: '%',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['tax %'],
  },
  {
    key: 'q_net_profit',
    label: 'Quarterly Net Profit (₹ Cr)',
    shortLabel: 'Qtr Net Profit',
    unit: 'Cr',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['net profit'],
  },
  {
    key: 'q_eps',
    label: 'Quarterly EPS (₹)',
    shortLabel: 'Qtr EPS',
    unit: 'INR',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['eps in rs', 'eps'],
  },
  {
    key: 'q_gross_npa',
    label: 'Quarterly Gross NPA (%)',
    shortLabel: 'Gross NPA %',
    unit: '%',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['gross npa %', 'gross npa'],
  },
  {
    key: 'q_net_npa',
    label: 'Quarterly Net NPA (%)',
    shortLabel: 'Net NPA %',
    unit: '%',
    category: 'Quarterly Results',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['net npa %', 'net npa'],
  },

  // Profit & Loss (Yearly, 1st-level)
  {
    key: 'y_sales',
    label: 'Yearly Sales / Revenue (₹ Cr)',
    shortLabel: 'Yearly Sales',
    unit: 'Cr',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['sales', 'revenue'],
    aliasLabels: {
      primaryKeyword: 'sales',
      primaryLabel: 'Yearly Sales (₹ Cr)',
      secondaryKeyword: 'revenue',
      secondaryLabel: 'Yearly Revenue (₹ Cr)',
      mixedLabel: 'Yearly Sales / Revenue (₹ Cr)',
    },
  },
  {
    key: 'y_expenses',
    label: 'Yearly Expenses (₹ Cr)',
    shortLabel: 'Yearly Expenses',
    unit: 'Cr',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['expenses'],
  },
  {
    key: 'y_op',
    label: 'Yearly Operating / Financing Profit (₹ Cr)',
    shortLabel: 'Yearly Op. Profit',
    unit: 'Cr',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['operating profit', 'financing profit'],
    aliasLabels: {
      primaryKeyword: 'operating profit',
      primaryLabel: 'Yearly Operating Profit (₹ Cr)',
      secondaryKeyword: 'financing profit',
      secondaryLabel: 'Yearly Financing Profit (₹ Cr)',
      mixedLabel: 'Yearly Operating / Financing Profit (₹ Cr)',
    },
  },
  {
    key: 'y_opm',
    label: 'Yearly OPM / Financing Margin (%)',
    shortLabel: 'Yearly OPM %',
    unit: '%',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['opm %', 'financing margin %'],
    aliasLabels: {
      primaryKeyword: 'opm %',
      primaryLabel: 'Yearly OPM (%)',
      secondaryKeyword: 'financing margin %',
      secondaryLabel: 'Yearly Financing Margin (%)',
      mixedLabel: 'Yearly OPM / Financing Margin (%)',
    },
  },
  {
    key: 'y_other_income',
    label: 'Yearly Other Income (₹ Cr)',
    shortLabel: 'Yearly Other Inc.',
    unit: 'Cr',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['other income'],
  },
  {
    key: 'y_interest',
    label: 'Yearly Interest (₹ Cr)',
    shortLabel: 'Yearly Interest',
    unit: 'Cr',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['interest'],
  },
  {
    key: 'y_depreciation',
    label: 'Yearly Depreciation (₹ Cr)',
    shortLabel: 'Yearly Depr.',
    unit: 'Cr',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['depreciation'],
  },
  {
    key: 'y_pbt',
    label: 'Yearly Profit Before Tax (₹ Cr)',
    shortLabel: 'Yearly PBT',
    unit: 'Cr',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['profit before tax'],
  },
  {
    key: 'y_tax_pct',
    label: 'Yearly Tax (%)',
    shortLabel: 'Yearly Tax %',
    unit: '%',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['tax %'],
  },
  {
    key: 'y_net_profit',
    label: 'Yearly Net Profit (₹ Cr)',
    shortLabel: 'Yearly Net Profit',
    unit: 'Cr',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['net profit'],
  },
  {
    key: 'y_eps',
    label: 'Yearly EPS (₹)',
    shortLabel: 'Yearly EPS',
    unit: 'INR',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['eps in rs', 'eps'],
  },
  {
    key: 'y_dividend_payout',
    label: 'Dividend Payout (%)',
    shortLabel: 'Div. Payout %',
    unit: '%',
    category: 'Profit & Loss (Yearly)',
    isStepSeries: true,
    section: 'profitLoss',
    keywords: ['dividend payout %', 'dividend payout'],
  },

  // Trailing 12M (Rolling 4Q)
  {
    key: 'ttm_sales',
    label: 'Rolling TTM Sales / Revenue (₹ Cr)',
    shortLabel: 'TTM Sales',
    unit: 'Cr',
    category: 'Trailing 12M',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['sales', 'revenue'],
    rollingWindow: 4,
    derivationNote:
      'Rolling sum of the last 4 reported quarterly Sales / Revenue values from Screener.in Quarterly Results (plotted using {{lag}}).',
    aliasLabels: {
      primaryKeyword: 'sales',
      primaryLabel: 'Rolling TTM Sales (₹ Cr)',
      secondaryKeyword: 'revenue',
      secondaryLabel: 'Rolling TTM Revenue (₹ Cr)',
      mixedLabel: 'Rolling TTM Sales / Revenue (₹ Cr)',
    },
  },
  {
    key: 'ttm_op',
    label: 'Rolling TTM Operating / Financing Profit (₹ Cr)',
    shortLabel: 'TTM Op. Profit',
    unit: 'Cr',
    category: 'Trailing 12M',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['operating profit', 'financing profit'],
    rollingWindow: 4,
    derivationNote:
      'Rolling sum of the last 4 reported quarterly Operating / Financing Profit values from Screener.in Quarterly Results (plotted using {{lag}}).',
    aliasLabels: {
      primaryKeyword: 'operating profit',
      primaryLabel: 'Rolling TTM Operating Profit (₹ Cr)',
      secondaryKeyword: 'financing profit',
      secondaryLabel: 'Rolling TTM Financing Profit (₹ Cr)',
      mixedLabel: 'Rolling TTM Operating / Financing Profit (₹ Cr)',
    },
  },
  {
    key: 'ttm_net_profit',
    label: 'Rolling TTM Net Profit (₹ Cr)',
    shortLabel: 'TTM Net Profit',
    unit: 'Cr',
    category: 'Trailing 12M',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['net profit'],
    rollingWindow: 4,
    derivationNote:
      'Rolling sum of the last 4 reported quarterly Net Profit values from Screener.in Quarterly Results (includes reported other/exceptional income; plotted using {{lag}}).',
  },
  {
    key: 'ttm_eps',
    label: 'Rolling TTM EPS (₹)',
    shortLabel: 'TTM EPS',
    unit: 'INR',
    category: 'Trailing 12M',
    isStepSeries: true,
    section: 'quarters',
    keywords: ['eps in rs', 'eps'],
    rollingWindow: 4,
    derivationNote:
      'Rolling sum of the last 4 reported quarterly "EPS in Rs" values from Screener.in Quarterly Results (includes reported exceptional/other income and may differ from Screener.in normalized chart TTM EPS; plotted using {{lag}}).',
  },

  // Balance Sheet (1st-level)
  {
    key: 'bs_equity_capital',
    label: 'Equity Capital (₹ Cr)',
    shortLabel: 'Equity Capital',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['equity capital', 'share capital'],
  },
  {
    key: 'bs_reserves',
    label: 'Reserves (₹ Cr)',
    shortLabel: 'Reserves',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['reserves'],
  },
  {
    key: 'bs_deposits',
    label: 'Deposits (₹ Cr)',
    shortLabel: 'Deposits',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['deposits'],
  },
  {
    key: 'bs_borrowings',
    label: 'Borrowings (₹ Cr)',
    shortLabel: 'Borrowings',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['borrowings', 'borrowing'],
  },
  {
    key: 'bs_other_liabilities',
    label: 'Other Liabilities (₹ Cr)',
    shortLabel: 'Other Liab.',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['other liabilities'],
  },
  {
    key: 'bs_total_liabilities',
    label: 'Total Liabilities (₹ Cr)',
    shortLabel: 'Total Liab.',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['total liabilities'],
  },
  {
    key: 'bs_fixed_assets',
    label: 'Fixed Assets (₹ Cr)',
    shortLabel: 'Fixed Assets',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['fixed assets'],
  },
  {
    key: 'bs_cwip',
    label: 'CWIP (₹ Cr)',
    shortLabel: 'CWIP',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['cwip'],
  },
  {
    key: 'bs_investments',
    label: 'Investments (₹ Cr)',
    shortLabel: 'Investments',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['investments'],
  },
  {
    key: 'bs_other_assets',
    label: 'Other Assets (₹ Cr)',
    shortLabel: 'Other Assets',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['other assets'],
  },
  {
    key: 'bs_total_assets',
    label: 'Total Assets (₹ Cr)',
    shortLabel: 'Total Assets',
    unit: 'Cr',
    category: 'Balance Sheet',
    isStepSeries: true,
    section: 'balanceSheet',
    keywords: ['total assets'],
  },

  // Cash Flows (1st-level)
  {
    key: 'cf_operating',
    label: 'Cash from Operating Activity (₹ Cr)',
    shortLabel: 'Operating CF',
    unit: 'Cr',
    category: 'Cash Flows',
    isStepSeries: true,
    section: 'cashFlow',
    keywords: ['cash from operating activity'],
  },
  {
    key: 'cf_investing',
    label: 'Cash from Investing Activity (₹ Cr)',
    shortLabel: 'Investing CF',
    unit: 'Cr',
    category: 'Cash Flows',
    isStepSeries: true,
    section: 'cashFlow',
    keywords: ['cash from investing activity'],
  },
  {
    key: 'cf_financing',
    label: 'Cash from Financing Activity (₹ Cr)',
    shortLabel: 'Financing CF',
    unit: 'Cr',
    category: 'Cash Flows',
    isStepSeries: true,
    section: 'cashFlow',
    keywords: ['cash from financing activity'],
  },
  {
    key: 'cf_net',
    label: 'Net Cash Flow (₹ Cr)',
    shortLabel: 'Net CF',
    unit: 'Cr',
    category: 'Cash Flows',
    isStepSeries: true,
    section: 'cashFlow',
    keywords: ['net cash flow'],
  },
  {
    key: 'cf_fcf',
    label: 'Free Cash Flow (₹ Cr)',
    shortLabel: 'Free CF',
    unit: 'Cr',
    category: 'Cash Flows',
    isStepSeries: true,
    section: 'cashFlow',
    keywords: ['free cash flow'],
  },
  {
    key: 'cf_cfo_ebitda',
    label: 'CFO / EBITDA (%)',
    shortLabel: 'CFO/EBITDA',
    unit: '%',
    category: 'Cash Flows',
    isStepSeries: true,
    section: 'cashFlow',
    keywords: ['cfo/ebitda', 'cfo / ebitda'],
  },

  // Ratios (1st-level)
  {
    key: 'ratio_debtor_days',
    label: 'Debtor Days',
    shortLabel: 'Debtor Days',
    unit: 'days',
    category: 'Ratios',
    isStepSeries: true,
    section: 'ratios',
    keywords: ['debtor days'],
  },
  {
    key: 'ratio_inventory_days',
    label: 'Inventory Days',
    shortLabel: 'Inventory Days',
    unit: 'days',
    category: 'Ratios',
    isStepSeries: true,
    section: 'ratios',
    keywords: ['inventory days'],
  },
  {
    key: 'ratio_days_payable',
    label: 'Days Payable',
    shortLabel: 'Days Payable',
    unit: 'days',
    category: 'Ratios',
    isStepSeries: true,
    section: 'ratios',
    keywords: ['days payable'],
  },
  {
    key: 'ratio_ccc',
    label: 'Cash Conversion Cycle (Days)',
    shortLabel: 'Cash Conv. Cycle',
    unit: 'days',
    category: 'Ratios',
    isStepSeries: true,
    section: 'ratios',
    keywords: ['cash conversion cycle'],
  },
  {
    key: 'ratio_wc_days',
    label: 'Working Capital Days',
    shortLabel: 'WC Days',
    unit: 'days',
    category: 'Ratios',
    isStepSeries: true,
    section: 'ratios',
    keywords: ['working capital days'],
  },
  {
    key: 'ratio_roce',
    label: 'ROCE (%)',
    shortLabel: 'ROCE %',
    unit: '%',
    category: 'Ratios',
    isStepSeries: true,
    section: 'ratios',
    keywords: ['roce %', 'roce'],
  },
  {
    key: 'ratio_roe',
    label: 'ROE (%)',
    shortLabel: 'ROE %',
    unit: '%',
    category: 'Ratios',
    isStepSeries: true,
    section: 'ratios',
    keywords: ['roe %', 'roe'],
  },

  // Shareholding Pattern (Quarterly, 1st-level)
  {
    key: 'shp_promoters',
    label: 'Promoters Holding (%)',
    shortLabel: 'Promoters %',
    unit: '%',
    category: 'Shareholding Pattern',
    isStepSeries: true,
    section: 'shareholdingQuarterly',
    keywords: ['promoters'],
  },
  {
    key: 'shp_fii',
    label: 'FIIs Holding (%)',
    shortLabel: 'FIIs %',
    unit: '%',
    category: 'Shareholding Pattern',
    isStepSeries: true,
    section: 'shareholdingQuarterly',
    keywords: ['fiis', 'fii'],
  },
  {
    key: 'shp_dii',
    label: 'DIIs Holding (%)',
    shortLabel: 'DIIs %',
    unit: '%',
    category: 'Shareholding Pattern',
    isStepSeries: true,
    section: 'shareholdingQuarterly',
    keywords: ['diis', 'dii'],
  },
  {
    key: 'shp_govt',
    label: 'Government Holding (%)',
    shortLabel: 'Govt %',
    unit: '%',
    category: 'Shareholding Pattern',
    isStepSeries: true,
    section: 'shareholdingQuarterly',
    keywords: ['government', 'govt'],
  },
  {
    key: 'shp_public',
    label: 'Public Holding (%)',
    shortLabel: 'Public %',
    unit: '%',
    category: 'Shareholding Pattern',
    isStepSeries: true,
    section: 'shareholdingQuarterly',
    keywords: ['public'],
  },
  {
    key: 'shp_others',
    label: 'Others Holding (%)',
    shortLabel: 'Others %',
    unit: '%',
    category: 'Shareholding Pattern',
    isStepSeries: true,
    section: 'shareholdingQuarterly',
    keywords: ['others'],
  },
  {
    key: 'shp_shareholders',
    label: 'No. of Shareholders',
    shortLabel: 'Shareholders',
    unit: 'count',
    category: 'Shareholding Pattern',
    isStepSeries: true,
    section: 'shareholdingQuarterly',
    keywords: ['no. of shareholders', 'number of shareholders'],
  },

  // Valuation
  {
    key: 'hist_pe',
    label: 'Weekly TTM P/E (x)',
    shortLabel: 'Weekly P/E',
    unit: 'x',
    category: 'Valuation',
    isStepSeries: false,
    derivationNote:
      'Weekly Close Price ÷ Rolling 4Q reported "EPS in Rs" from Screener.in Quarterly Results (falls back to Yearly EPS when <4 quarters; {{lag}}; omits EPS ≤ ₹0.05 or P/E > 350x). Because reported EPS includes one-time/exceptional items, values may differ from Screener.in\'s normalized P/E chart.',
  },
  {
    key: 'val_q_pe',
    label: 'Quarterly P/E (TTM, x)',
    shortLabel: 'Qtr P/E',
    unit: 'x',
    category: 'Valuation',
    isStepSeries: true,
    derivationNote:
      'Weekly Close Price near each quarter\'s effective date ({{lag}}) ÷ Rolling 4Q reported "EPS in Rs" from Screener.in Quarterly Results (omits EPS ≤ ₹0.05 or P/E > 500x). Includes reported exceptional items and may differ from Screener.in\'s normalized P/E chart.',
  },
  {
    key: 'val_q_ev_ebitda',
    label: 'Quarterly EV / EBITDA (TTM, x)',
    shortLabel: 'Qtr EV/EBITDA',
    unit: 'x',
    category: 'Valuation',
    isStepSeries: true,
    derivationNote:
      '(Weekly Price × Implied Split-Adjusted Shares + Latest Balance Sheet Borrowings) ÷ Rolling 4Q Operating Profit (EBITDA) at each quarter\'s effective date ({{lag}}; shares derived from Market Cap ÷ Price or Net Profit ÷ EPS; omits values ≤ 0 or > 250x).',
  },
  {
    key: 'val_q_pb',
    label: 'Quarterly P/B (x)',
    shortLabel: 'Qtr P/B',
    unit: 'x',
    category: 'Valuation',
    isStepSeries: true,
    derivationNote:
      '(Weekly Price × Implied Split-Adjusted Shares) ÷ Latest Balance Sheet Book Equity (Equity Capital + Reserves) at each quarter\'s effective date ({{lag}}; shares derived from Market Cap ÷ Price or Net Profit ÷ EPS; omits values ≤ 0 or > 250x).',
  },
  {
    key: 'val_q_mcap_sales',
    label: 'Quarterly Market Cap / Sales (TTM, x)',
    shortLabel: 'Qtr MCap/Sales',
    unit: 'x',
    category: 'Valuation',
    isStepSeries: true,
    derivationNote:
      '(Weekly Price × Implied Split-Adjusted Shares) ÷ Rolling 4Q Sales / Revenue from Screener.in Quarterly Results at each quarter\'s effective date ({{lag}}; shares derived from Market Cap ÷ Price or Net Profit ÷ EPS; omits values ≤ 0 or > 250x).',
  },
  {
    key: 'val_fwd_pe',
    label: 'Forward P/E (Guided, x)',
    shortLabel: 'Fwd P/E',
    unit: 'x',
    category: 'Valuation',
    isStepSeries: true,
    derivationNote:
      'Trailing Quarterly TTM P/E history extended forward using Current Price ÷ Guided Forward EPS (or Market Cap ÷ Guided PAT) across Low/Mid/High guidance horizons ({{lag}}; omits EPS ≤ ₹0.05 or P/E > 500x).',
  },
  {
    key: 'val_fwd_ev_ebitda',
    label: 'Forward EV / EBITDA (Guided, x)',
    shortLabel: 'Fwd EV/EBITDA',
    unit: 'x',
    category: 'Valuation',
    isStepSeries: true,
    derivationNote:
      'Trailing Quarterly TTM EV/EBITDA history extended forward using (Current Market Cap + Latest Borrowings, or Guided Debt) ÷ Guided Forward EBITDA across Low/Mid/High guidance horizons ({{lag}}; non-bank peers only; omits values ≤ 0 or > 250x).',
  },
];

const METRIC_SPEC_BY_KEY = new Map<MetricKey, ScreenerMetricSpec>(
  METRIC_SPECS.map((spec) => [spec.key, spec]),
);

export const METRIC_OPTIONS: MetricDefinition[] = METRIC_SPECS.map(
  ({ key, label, shortLabel, unit, category, isStepSeries, derivationNote }) => ({
    key,
    label,
    shortLabel,
    unit,
    category,
    isStepSeries,
    ...(derivationNote ? { derivationNote } : {}),
  }),
);

export const BUILTIN_METRIC_KEYS = new Set<string>(
  METRIC_SPECS.map((spec) => spec.key),
);

export function toMetricDefinitionFromCustom(custom: CustomFormulaMetric): MetricDefinition {
  const deps = extractFormulaDependencies(custom.formula, BUILTIN_METRIC_KEYS);
  const isStepSeries =
    deps.length > 0 &&
    deps.every((dep) => METRIC_SPEC_BY_KEY.get(dep)?.isStepSeries ?? true);
  return {
    key: custom.key,
    label: custom.label,
    shortLabel: custom.shortLabel,
    unit: custom.unit,
    category: 'Custom Ratios',
    isStepSeries,
    derivationNote: `Custom formula: ${custom.formula} (evaluated across aligned weekly points; {{lag}})`,
  };
}

export function getMetricDefinition(
  key: MetricKey,
  customMetrics: CustomFormulaMetric[] = [],
): MetricDefinition {
  if (isCustomMetricKey(key)) {
    const custom = customMetrics.find((m) => m.key === key);
    if (custom) return toMetricDefinitionFromCustom(custom);
  }
  return METRIC_OPTIONS.find((m) => m.key === key) ?? METRIC_OPTIONS[0];
}

/**
 * Returns a human-readable derivation explanation for metrics calculated in-app
 * (Trailing 12M rolling sums, Valuation multiples, and Custom Formula Ratios),
 * or null for Stock Price and metrics plotted directly from Screener.in tables.
 */
export function getMetricDerivationNote(
  key: MetricKey,
  reportingLagDays = 45,
  customMetrics: CustomFormulaMetric[] = [],
): string | null {
  const lagText =
    reportingLagDays > 0
      ? `+${reportingLagDays}d reporting lag`
      : '0d lag (raw quarter-end dates)';

  if (isCustomMetricKey(key)) {
    const custom = customMetrics.find((m) => m.key === key);
    if (!custom) return null;
    const desc = custom.description?.trim() ? `${custom.description.trim()} · ` : '';
    return `${desc}Formula: ${custom.formula} (evaluated per weekly slot; ${lagText}).`;
  }

  const spec = METRIC_SPEC_BY_KEY.get(key);
  if (!spec?.derivationNote) return null;
  return spec.derivationNote.replace(/\{\{lag\}\}/g, lagText);
}

/**
 * Returns only the chart parameters actually present with numeric data in at least one
 * active peer in the current basket, and dynamically formats bank/non-bank alias labels
 * (e.g. Sales vs Revenue, Operating Profit vs Financing Profit, OPM % vs Financing Margin %).
 */
export function getAvailableMetricOptions(
  peers: CompanyPeerData[],
  customMetrics: CustomFormulaMetric[] = [],
): MetricDefinition[] {
  if (peers.length === 0) {
    return [...METRIC_OPTIONS, ...customMetrics.map(toMetricDefinitionFromCustom)];
  }

  const available: MetricDefinition[] = [];

  for (const spec of METRIC_SPECS) {
    if (spec.key === 'stock_price') {
      if (peers.some((p) => p.weeklyPrices.length > 0)) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
        });
      }
      continue;
    }

    if (spec.key === 'hist_pe') {
      if (peers.some((p) => computeWeeklyPeSeries(p, 45).length > 0)) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
          ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
        });
      }
      continue;
    }

    if (isValuationStepMetric(spec.key)) {
      const hasValData = peers.some(
        (p) =>
          computeValuationSeriesForPeer(p, spec.key, 45).length > 0 ||
          computeValuationSeriesForPeer(p, spec.key, 0).length > 0,
      );
      if (hasValData) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
          ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
        });
      }
      continue;
    }

    if (!spec.section || !spec.keywords) continue;

    const minPoints = spec.rollingWindow ?? 1;
    let hasAnyData = false;
    let sawPrimary = false;
    let sawSecondary = false;

    for (const peer of peers) {
      const table = peer.screener[spec.section];
      const row = findRowByKeywords(table, spec.keywords);
      if (!row) continue;

      let validDatedCount = 0;
      for (let i = 0; i < table.columns.length; i++) {
        if (
          parsePeriodEndMs(table.columns[i]) !== null &&
          typeof row.values[i] === 'number' &&
          Number.isFinite(row.values[i])
        ) {
          validDatedCount++;
        }
      }

      if (validDatedCount >= minPoints) {
        hasAnyData = true;
        if (spec.aliasLabels) {
          const cleanLabel = normalizeRowLabel(row.label);
          if (cleanLabel === spec.aliasLabels.primaryKeyword) sawPrimary = true;
          if (cleanLabel === spec.aliasLabels.secondaryKeyword) sawSecondary = true;
        }
      }
    }

    if (!hasAnyData) continue;

    let displayLabel = spec.label;
    if (spec.aliasLabels) {
      if (sawPrimary && sawSecondary) {
        displayLabel = spec.aliasLabels.mixedLabel;
      } else if (sawSecondary && !sawPrimary) {
        displayLabel = spec.aliasLabels.secondaryLabel;
      } else if (sawPrimary && !sawSecondary) {
        displayLabel = spec.aliasLabels.primaryLabel;
      }
    }

    available.push({
      key: spec.key,
      label: displayLabel,
      shortLabel: spec.shortLabel,
      unit: spec.unit,
      category: spec.category,
      isStepSeries: spec.isStepSeries,
      ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
    });
  }

  // Append user-defined Custom Formula Ratios whose formula dependencies exist in this basket
  if (customMetrics.length > 0) {
    const availableKeySet = new Set<string>(available.map((m) => m.key));
    for (const custom of customMetrics) {
      const deps = extractFormulaDependencies(custom.formula, BUILTIN_METRIC_KEYS);
      if (deps.length > 0 && deps.every((d) => availableKeySet.has(d))) {
        available.push(toMetricDefinitionFromCustom(custom));
      }
    }
  }

  return available;
}

/**
 * Default ordered chart panes loaded on startup covering Stock Price, Quarterly Results,
 * Balance Sheet, Cash Flows, Ratios, Shareholding Pattern, and Quarterly Valuation.
 * Bank-only (Gross/Net NPA) and non-bank-only (CWIP, Inventory Days, EV/EBITDA) items
 * are automatically included whenever present in the active peer basket.
 */
export const DEFAULT_CHART_METRIC_KEYS: MetricKey[] = [
  'stock_price',
  // Quarterly Results
  'q_sales',
  'q_op',
  'q_opm',
  'q_pbt',
  'q_eps',
  'q_gross_npa',
  'q_net_npa',
  // Balance Sheet
  'bs_borrowings',
  'bs_other_liabilities',
  'bs_cwip',
  'bs_other_assets',
  // Cash Flows
  'cf_operating',
  'cf_net',
  // Ratios
  'ratio_inventory_days',
  // Shareholding Pattern
  'shp_promoters',
  'shp_fii',
  'shp_dii',
  'shp_public',
  'shp_shareholders',
  // Valuation
  'val_q_pe',
  'val_q_pb',
  'val_q_ev_ebitda',
  'val_q_mcap_sales',
];

export function buildDefaultChartPanes(
  availableMetrics?: MetricDefinition[],
): { id: string; metric: MetricKey }[] {
  const validKeys =
    availableMetrics && availableMetrics.length > 0
      ? new Set(availableMetrics.map((m) => m.key))
      : null;

  const keys = validKeys
    ? DEFAULT_CHART_METRIC_KEYS.filter((k) => validKeys.has(k))
    : DEFAULT_CHART_METRIC_KEYS;

  const finalKeys =
    keys.length > 0
      ? keys
      : availableMetrics && availableMetrics.length > 0
        ? [availableMetrics[0].key]
        : ['stock_price' as MetricKey];

  return finalKeys.map((metric, idx) => ({
    id: `pane-default-${idx + 1}-${metric}`,
    metric,
  }));
}

export function reconcileChartPanesForAvailable(
  currentPanes: { id: string; metric: MetricKey }[],
  availableMetrics: MetricDefinition[],
): { id: string; metric: MetricKey }[] {
  if (availableMetrics.length === 0) return currentPanes;
  const validKeys = new Set(availableMetrics.map((m) => m.key));
  const filtered = currentPanes.filter((p) => validKeys.has(p.metric));
  if (filtered.length > 0) return filtered;
  return buildDefaultChartPanes(availableMetrics);
}

const LEGACY_DEFAULT_PANE_SETS: readonly (readonly MetricKey[])[] = [
  ['stock_price', 'q_sales', 'q_opm', 'q_eps', 'val_q_pe', 'val_q_mcap_sales'],
  ['stock_price', 'q_sales', 'q_op', 'q_opm'],
  ['stock_price', 'q_sales', 'q_opm', 'q_eps', 'val_q_pe'],
  ['stock_price', 'q_sales'],
];

export function isLegacyOrCanonicalDefaultPaneMetrics(metrics: readonly string[]): boolean {
  if (metrics.length === 0) return true;
  if (
    metrics.length === DEFAULT_CHART_METRIC_KEYS.length &&
    metrics.every((m, idx) => m === DEFAULT_CHART_METRIC_KEYS[idx])
  ) {
    return true;
  }
  return LEGACY_DEFAULT_PANE_SETS.some(
    (legacy) =>
      metrics.length === legacy.length &&
      metrics.every((m, idx) => m === legacy[idx]),
  );
}

export function shouldAdoptSavedChartPanes(
  settings: Pick<UserChartSettings, 'panes' | 'hasCustomizedPanes'> | null | undefined,
): boolean {
  if (!settings || !Array.isArray(settings.panes) || settings.panes.length < 2) {
    return false;
  }
  if (settings.hasCustomizedPanes === false) {
    return false;
  }
  if (settings.hasCustomizedPanes === true) {
    return true;
  }
  const metrics = settings.panes
    .map((p) => (typeof p?.metric === 'string' ? p.metric.trim() : ''))
    .filter(Boolean);
  return !isLegacyOrCanonicalDefaultPaneMetrics(metrics);
}

/**
 * Parses a Screener period label like "Sep 2026" or "Mar 2025" into its month-end UTC timestamp (ms).
 */
export function parsePeriodEndMs(label: string): number | null {
  const trimmed = label.trim();
  if (!trimmed || trimmed.toUpperCase() === 'TTM') return null;

  const months: Record<string, number> = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11,
  };

  const match = trimmed.match(/^([A-Za-z]{3})\s+(\d{4})(?:\s*\([^)]*\))?$/);
  if (!match) return null;

  const monthIdx = months[match[1].toLowerCase()];
  const year = Number.parseInt(match[2], 10);
  if (monthIdx === undefined || !Number.isFinite(year)) return null;

  return Date.UTC(year, monthIdx + 1, 0);
}

/**
 * Adds reporting delay (default ~45 days) to a quarter-end date to reflect when investors
 * realistically received quarterly earnings results.
 */
export function applyReportingLag(periodEndMs: number, reportingLagDays: number): number {
  return periodEndMs + reportingLagDays * 24 * 60 * 60 * 1000;
}

function normalizeRowLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\s*\+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Finds a 1st-level Screener row by case-insensitive candidate keywords.
 * Matches exact normalized labels first, then safe prefix boundaries (avoiding false
 * matches such as "Tax %" matching "Profit before tax").
 */
export function findRowByKeywords(
  table: FinancialTable,
  keywords: string[],
): FinancialRow | null {
  const normalizedKeywords = keywords.map((k) => normalizeRowLabel(k));
  // Exact match pass first
  for (const row of table.rows) {
    const clean = normalizeRowLabel(row.label);
    if (normalizedKeywords.includes(clean)) {
      return row;
    }
  }
  // Safe prefix boundary fallback pass (e.g. "Sales +" or "Promoters %")
  for (const row of table.rows) {
    const clean = normalizeRowLabel(row.label);
    if (
      normalizedKeywords.some((k) => {
        if (!clean.startsWith(k)) return false;
        const nextChar = clean[k.length];
        return nextChar === undefined || nextChar === ' ' || nextChar === '%' || nextChar === '(';
      })
    ) {
      return row;
    }
  }
  return null;
}

interface DatedPoint {
  effectiveMs: number;
  value: number;
  periodLabel: string;
}

function buildStepSeriesFromTable(
  table: FinancialTable,
  rowKeywords: string[],
  reportingLagDays: number,
  rollingWindow = 1,
): DatedPoint[] {
  const row = findRowByKeywords(table, rowKeywords);
  if (!row) return [];

  const chronological: { periodMs: number; value: number; periodLabel: string }[] = [];
  for (let i = 0; i < table.columns.length; i++) {
    const rawCol = table.columns[i].trim();
    const periodMs = parsePeriodEndMs(rawCol);
    const val = row.values[i];
    if (periodMs !== null && val !== null && Number.isFinite(val)) {
      chronological.push({
        periodMs,
        value: val,
        periodLabel: rawCol.replace(/\s*\([^)]*\)$/, '').trim(),
      });
    }
  }

  chronological.sort((a, b) => a.periodMs - b.periodMs);

  if (rollingWindow <= 1) {
    return chronological.map((pt) => ({
      effectiveMs: applyReportingLag(pt.periodMs, reportingLagDays),
      value: pt.value,
      periodLabel: pt.periodLabel,
    }));
  }

  const rolled: DatedPoint[] = [];
  for (let i = rollingWindow - 1; i < chronological.length; i++) {
    let sum = 0;
    for (let j = i - rollingWindow + 1; j <= i; j++) {
      sum += chronological[j].value;
    }
    rolled.push({
      effectiveMs: applyReportingLag(chronological[i].periodMs, reportingLagDays),
      value: Math.round(sum * 100) / 100,
      periodLabel: `TTM (${chronological[i].periodLabel})`,
    });
  }
  return rolled;
}

/**
 * Snaps dated quarterly/yearly release points onto their nearest weekly slot on the historical
 * timeline (within <= 4 days) so actual data dots sit on the exact reported value without
 * mid-week interpolation drift, while preserving out-of-window anchor points for edge interpolation.
 */
function snapSeriesToWeeklyTimeline(
  points: DatedPoint[],
  historicalSlots: TimelineSlot[],
): { snappedPoints: DatedPoint[]; dotLabelByDate: Map<string, string> } {
  const dotLabelByDate = new Map<string, string>();
  if (points.length === 0 || historicalSlots.length === 0) {
    return { snappedPoints: points, dotLabelByDate };
  }

  const maxSnapDistanceMs = 4 * 24 * 60 * 60 * 1000;
  const dedupedByMs = new Map<number, DatedPoint>();

  for (const pt of points) {
    // Binary search for nearest historical weekly slot
    let lo = 0;
    let hi = historicalSlots.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (historicalSlots[mid].timestamp < pt.effectiveMs) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    let bestIdx = lo;
    if (
      lo > 0 &&
      Math.abs(historicalSlots[lo - 1].timestamp - pt.effectiveMs) <=
        Math.abs(historicalSlots[lo].timestamp - pt.effectiveMs)
    ) {
      bestIdx = lo - 1;
    }

    const nearestSlot = historicalSlots[bestIdx];
    const dist = Math.abs(nearestSlot.timestamp - pt.effectiveMs);

    if (dist <= maxSnapDistanceMs) {
      dedupedByMs.set(nearestSlot.timestamp, {
        effectiveMs: nearestSlot.timestamp,
        value: pt.value,
        periodLabel: pt.periodLabel,
      });
      dotLabelByDate.set(nearestSlot.date, pt.periodLabel);
    } else {
      // Keep out-of-range anchor points (e.g., quarter just prior to 5Y start) so line edges interpolate cleanly
      dedupedByMs.set(pt.effectiveMs, pt);
    }
  }

  const snappedPoints = Array.from(dedupedByMs.values()).sort(
    (a, b) => a.effectiveMs - b.effectiveMs,
  );
  return { snappedPoints, dotLabelByDate };
}

function lookupLatestAtOrBefore(points: DatedPoint[], targetMs: number): number | null {
  if (points.length === 0) return null;
  let lo = 0;
  let hi = points.length - 1;
  let found = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].effectiveMs <= targetMs) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found >= 0 ? points[found].value : null;
}

/**
 * Linearly interpolates between consecutive dated quarterly/annual announcement points so
 * fundamental panes render as true continuous line charts across the weekly timeline
 * (instead of flat horizontal step plateaus).
 */
export function interpolateSeriesAtTimestamp(
  points: DatedPoint[],
  targetMs: number,
): number | null {
  if (points.length === 0) return null;

  const halfWeekToleranceMs = 4 * 24 * 60 * 60 * 1000;
  const first = points[0];
  const last = points[points.length - 1];

  if (targetMs < first.effectiveMs - halfWeekToleranceMs) return null;
  if (targetMs <= first.effectiveMs) return first.value;
  if (targetMs > last.effectiveMs + halfWeekToleranceMs) return null;
  if (targetMs >= last.effectiveMs) return last.value;

  // Binary search for largest index i with points[i].effectiveMs <= targetMs
  let lo = 0;
  let hi = points.length - 1;
  let idx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].effectiveMs <= targetMs) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  const p0 = points[idx];
  const p1 = points[idx + 1];
  if (!p1) return p0.value;

  const span = p1.effectiveMs - p0.effectiveMs;
  if (span <= 0) return p1.value;

  const t = (targetMs - p0.effectiveMs) / span;
  const val = p0.value + (p1.value - p0.value) * t;
  return Math.round(val * 100) / 100;
}

/**
 * Computes weekly historical TTM P/E time series using split-adjusted weekly closing prices
 * and lagged rolling 4Q TTM EPS (with annual EPS fallback) for the Weekly TTM P/E chart.
 */
export function computeWeeklyPeSeries(
  peer: CompanyPeerData,
  reportingLagDays = 45,
): WeeklyPePoint[] {
  const ttmEpsSeries = buildStepSeriesFromTable(
    peer.screener.quarters,
    ['eps in rs', 'eps'],
    reportingLagDays,
    4,
  );

  // Annual EPS fallback for earlier dates or recently listed stocks with < 4 quarters
  const annualEpsSeries = buildStepSeriesFromTable(
    peer.screener.profitLoss,
    ['eps in rs', 'eps'],
    reportingLagDays,
    1,
  );

  const weeklySeries: WeeklyPePoint[] = [];

  for (const pt of peer.weeklyPrices) {
    const eps =
      lookupLatestAtOrBefore(ttmEpsSeries, pt.timestamp) ??
      lookupLatestAtOrBefore(annualEpsSeries, pt.timestamp);

    if (eps !== null && eps > 0.05) {
      const pe = pt.close / eps;
      if (Number.isFinite(pe) && pe > 1 && pe <= 350) {
        weeklySeries.push({
          date: pt.date,
          pe: Math.round(pe * 100) / 100,
        });
      }
    }
  }

  return weeklySeries;
}

/**
 * Extracts latest TTM (or latest FY) baseline figures from Screener Profit & Loss table.
 */
export function getLatestTtmBaseline(peer: CompanyPeerData): {
  sales: number | null;
  expenses: number | null;
  operatingProfit: number | null;
  opmPct: number | null;
  netProfit: number | null;
  eps: number | null;
  priorSales: number | null;
  priorNetProfit: number | null;
} {
  const pl = peer.screener.profitLoss;
  const cols = pl.columns;
  const ttmIdx = cols.findIndex((c) => c.trim().toUpperCase() === 'TTM');
  const latestIdx = ttmIdx >= 0 ? ttmIdx : cols.length - 1;
  const prevAnnualIdx =
    ttmIdx >= 0 ? Math.max(0, ttmIdx - 1) : Math.max(0, latestIdx - 1);
  const twoYearAgoIdx = Math.max(0, prevAnnualIdx - 1);

  const readVal = (keywords: string[], idx: number): number | null => {
    if (idx < 0 || idx >= cols.length) return null;
    const row = findRowByKeywords(pl, keywords);
    return row?.values[idx] ?? null;
  };

  let sales = readVal(['sales', 'revenue'], latestIdx);
  const expenses = readVal(['expenses'], latestIdx);
  let operatingProfit = readVal(['operating profit', 'financing profit'], latestIdx);
  let opmPct = readVal(['opm %', 'financing margin %'], latestIdx);
  let netProfit = readVal(['net profit'], latestIdx);
  let eps = readVal(['eps in rs', 'eps'], latestIdx);

  // Fallback to sum of last 4 quarters if TTM cell is blank
  if (sales === null && peer.screener.quarters.columns.length >= 4) {
    const qSalesRow = findRowByKeywords(peer.screener.quarters, ['sales', 'revenue']);
    if (qSalesRow) {
      const last4 = qSalesRow.values.slice(-4).filter((v): v is number => v !== null);
      if (last4.length === 4) sales = last4.reduce((a, b) => a + b, 0);
    }
  }
  if (operatingProfit === null && sales !== null && opmPct !== null) {
    operatingProfit = Math.round(((sales * opmPct) / 100) * 100) / 100;
  }
  if (opmPct === null && sales && operatingProfit !== null) {
    opmPct = Math.round((operatingProfit / sales) * 1000) / 10;
  }
  if (netProfit === null && peer.screener.quarters.columns.length >= 4) {
    const qNpRow = findRowByKeywords(peer.screener.quarters, ['net profit']);
    if (qNpRow) {
      const last4 = qNpRow.values.slice(-4).filter((v): v is number => v !== null);
      if (last4.length === 4) netProfit = last4.reduce((a, b) => a + b, 0);
    }
  }
  if (eps === null && peer.latestPrice && peer.screener.topRatios.stockPE) {
    eps = Math.round((peer.latestPrice / peer.screener.topRatios.stockPE) * 100) / 100;
  }

  const priorSales =
    readVal(['sales', 'revenue'], prevAnnualIdx) === sales
      ? readVal(['sales', 'revenue'], twoYearAgoIdx)
      : readVal(['sales', 'revenue'], prevAnnualIdx);

  const priorNetProfit =
    readVal(['net profit'], prevAnnualIdx) === netProfit
      ? readVal(['net profit'], twoYearAgoIdx)
      : readVal(['net profit'], prevAnnualIdx);

  return {
    sales,
    expenses,
    operatingProfit,
    opmPct,
    netProfit,
    eps,
    priorSales,
    priorNetProfit,
  };
}

/**
 * Projects 1st-level P&L line items strictly from explicit extracted management guidance
 * or user-entered custom guidance. Returns null when no real/custom numeric guidance exists
 * (never fabricates a trailing run-rate fallback or P/E price targets).
 */
export function computeGuidanceProjection(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): ProjectedFinancials | null {
  if (!guidance) return null;

  const { salesGrowthPct, opmPct, netProfitGrowthPct, epsTarget } = guidance.targets;
  const hasExplicitGuidance =
    salesGrowthPct !== null ||
    opmPct !== null ||
    netProfitGrowthPct !== null ||
    epsTarget !== null;

  if (!hasExplicitGuidance) return null;

  const baseline = getLatestTtmBaseline(peer);

  const projectedSales =
    salesGrowthPct !== null && baseline.sales !== null
      ? Math.round(baseline.sales * (1 + salesGrowthPct / 100))
      : null;

  const projectedOpmPct =
    opmPct !== null ? opmPct : salesGrowthPct !== null ? baseline.opmPct : null;

  const projectedOperatingProfit =
    projectedSales !== null && projectedOpmPct !== null
      ? Math.round((projectedSales * projectedOpmPct) / 100)
      : opmPct !== null && baseline.sales !== null
        ? Math.round((baseline.sales * opmPct) / 100)
        : salesGrowthPct !== null && baseline.operatingProfit !== null
          ? Math.round(baseline.operatingProfit * (1 + salesGrowthPct / 100))
          : null;

  const projectedExpenses =
    projectedSales !== null && projectedOperatingProfit !== null
      ? Math.round(projectedSales - projectedOperatingProfit)
      : null;

  let projectedNetProfit: number | null = null;
  let projectedEps: number | null = null;

  if (epsTarget !== null) {
    projectedEps = epsTarget;
    if (baseline.eps && baseline.eps > 0 && baseline.netProfit !== null) {
      projectedNetProfit = Math.round(baseline.netProfit * (projectedEps / baseline.eps));
    }
  } else if (netProfitGrowthPct !== null) {
    const npMult = 1 + netProfitGrowthPct / 100;
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * npMult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * npMult * 100) / 100 : null;
  } else if (
    projectedOperatingProfit !== null &&
    baseline.operatingProfit !== null &&
    baseline.operatingProfit > 0
  ) {
    const earningsMult = Math.max(
      0.2,
      Math.min(3.5, projectedOperatingProfit / baseline.operatingProfit),
    );
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * earningsMult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * earningsMult * 100) / 100 : null;
  } else if (salesGrowthPct !== null) {
    const mult = 1 + salesGrowthPct / 100;
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * mult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * mult * 100) / 100 : null;
  }

  const impliedSalesGrowthPct =
    baseline.sales && baseline.sales > 0 && projectedSales !== null
      ? Math.round(((projectedSales - baseline.sales) / baseline.sales) * 1000) / 10
      : salesGrowthPct;

  const impliedNetProfitGrowthPct =
    baseline.netProfit && baseline.netProfit > 0 && projectedNetProfit !== null
      ? Math.round(((projectedNetProfit - baseline.netProfit) / baseline.netProfit) * 1000) / 10
      : netProfitGrowthPct;

  return {
    horizonLabel: guidance.horizonLabel || 'Next 12M',
    baseSales: baseline.sales,
    baseOperatingProfit: baseline.operatingProfit,
    baseOpmPct: baseline.opmPct,
    baseNetProfit: baseline.netProfit,
    baseEps: baseline.eps,
    projectedSales,
    projectedExpenses,
    projectedOperatingProfit,
    projectedOpmPct,
    projectedNetProfit,
    projectedEps,
    impliedSalesGrowthPct,
    impliedNetProfitGrowthPct,
    basisNote: guidance.isUserCustomized
      ? 'Custom Analyst Guidance'
      : 'Extracted Management Guidance',
  };
}

export interface AlignedChartRow {
  date: string;
  timestamp: number;
  /** True for weekly slots extending beyond the latest historical market date when forward guidance exists */
  isFuture?: boolean;
  /** Maps ticker -> actual period label (e.g. "Sep 2026", "Mar 2025") when this weekly slot is an actual reported value */
  actualDots?: Record<string, string>;
  /** Stores actual un-indexed values (keyed by ticker) so tooltips show real figures alongside % in Fair Comparison Mode */
  rawValues?: Record<string, number>;
  /** Legacy single-peer guidance range curves (preserved for backward compatibility) */
  guidLow?: number;
  guidMid?: number;
  guidHigh?: number;
  /** Legacy single-peer guidance marker metadata */
  guidMarker?: ChartGuidanceMarkerMeta;
  /** Per-peer clickable guidance marker metadata keyed by ticker (supports All Peers overlays) */
  guidMarkers?: Record<string, ChartGuidanceMarkerMeta>;
  // Dynamic peer values keyed by ticker (e.g. row['TRENT'] = 3208) and per-peer guidance keys (guidLow__TRENT, etc.)
  [key: string]:
    | string
    | number
    | boolean
    | null
    | undefined
    | Record<string, string>
    | Record<string, number>
    | Record<string, ChartGuidanceMarkerMeta>
    | ChartGuidanceMarkerMeta;
}

function getCutoffMs(latestMs: number, range: TimeframeRange): number {
  const years = range === '1y' ? 1 : range === '3y' ? 3 : 5;
  return latestMs - years * 365.25 * 24 * 60 * 60 * 1000;
}

function isValuationStepMetric(metric: MetricKey): boolean {
  return (
    metric === 'val_q_pe' ||
    metric === 'val_q_ev_ebitda' ||
    metric === 'val_q_pb' ||
    metric === 'val_q_mcap_sales' ||
    metric === 'val_fwd_pe' ||
    metric === 'val_fwd_ev_ebitda'
  );
}

function lookupWeeklyPriceNearTimestamp(
  weeklyPrices: CompanyPeerData['weeklyPrices'],
  targetMs: number,
  maxGapDays = 14,
): number | null {
  if (weeklyPrices.length === 0) return null;
  let lo = 0;
  let hi = weeklyPrices.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (weeklyPrices[mid].timestamp < targetMs) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  let bestIdx = lo;
  if (
    lo > 0 &&
    Math.abs(weeklyPrices[lo - 1].timestamp - targetMs) <=
      Math.abs(weeklyPrices[lo].timestamp - targetMs)
  ) {
    bestIdx = lo - 1;
  }

  const candidate = weeklyPrices[bestIdx];
  const maxGapMs = maxGapDays * 24 * 60 * 60 * 1000;
  if (
    Math.abs(candidate.timestamp - targetMs) <= maxGapMs &&
    Number.isFinite(candidate.close) &&
    candidate.close > 0
  ) {
    return candidate.close;
  }
  return null;
}

/**
 * Estimates split-adjusted share count (in Crores) aligned with Yahoo Finance split-adjusted prices.
 * Uses current Market Cap / Price as anchor, refined across historical years using Screener's
 * split-adjusted Net Profit / EPS ratio (which tracks real equity dilution/QIPs).
 */
function buildSplitAdjustedSharesLookup(
  peer: CompanyPeerData,
  reportingLagDays: number,
): (effectiveMs: number) => number | null {
  const latestPrice = peer.screener.topRatios.currentPrice ?? peer.latestPrice;
  const mcapCr = peer.screener.topRatios.marketCapCr;
  let anchorSharesCr =
    mcapCr !== null && mcapCr > 0 && latestPrice !== null && latestPrice > 0
      ? mcapCr / latestPrice
      : null;

  const pl = peer.screener.profitLoss;
  const npRow = findRowByKeywords(pl, ['net profit']);
  const epsRow = findRowByKeywords(pl, ['eps in rs', 'eps']);
  const rawAnnualShares: DatedPoint[] = [];

  if (npRow && epsRow) {
    for (let i = 0; i < pl.columns.length; i++) {
      const col = pl.columns[i].trim();
      const periodMs = parsePeriodEndMs(col);
      const np = npRow.values[i];
      const eps = epsRow.values[i];
      if (
        periodMs !== null &&
        typeof np === 'number' &&
        typeof eps === 'number' &&
        np >= 5 &&
        eps >= 0.5
      ) {
        const implied = np / eps;
        if (Number.isFinite(implied) && implied > 0) {
          rawAnnualShares.push({
            effectiveMs: applyReportingLag(periodMs, reportingLagDays),
            value: implied,
            periodLabel: col.replace(/\s*\([^)]*\)$/, '').trim(),
          });
        }
      }
    }
    rawAnnualShares.sort((a, b) => a.effectiveMs - b.effectiveMs);
  }

  if (anchorSharesCr === null && rawAnnualShares.length > 0) {
    anchorSharesCr = rawAnnualShares[rawAnnualShares.length - 1].value;
  }

  if (anchorSharesCr === null || anchorSharesCr <= 0) {
    return () => null;
  }

  const minBound = anchorSharesCr * 0.35;
  const maxBound = anchorSharesCr * 2.5;
  const filteredAnnualShares = rawAnnualShares.filter(
    (pt) => pt.value >= minBound && pt.value <= maxBound,
  );

  return (effectiveMs: number) => {
    const hist = lookupLatestAtOrBefore(filteredAnnualShares, effectiveMs);
    return hist ?? filteredAnnualShares[0]?.value ?? anchorSharesCr;
  };
}

function buildBookEquitySeries(
  peer: CompanyPeerData,
  reportingLagDays: number,
  annualOnly: boolean,
): DatedPoint[] {
  const bs = peer.screener.balanceSheet;
  const eqRow = findRowByKeywords(bs, ['equity capital', 'share capital']);
  const resRow = findRowByKeywords(bs, ['reserves']);
  if (!eqRow && !resRow) return [];

  const hasMarColumn = bs.columns.some((c) => /^mar\s+\d{4}/i.test(c.trim()));
  const points: DatedPoint[] = [];

  for (let i = 0; i < bs.columns.length; i++) {
    const rawCol = bs.columns[i].trim();
    const periodMs = parsePeriodEndMs(rawCol);
    if (periodMs === null) continue;
    if (annualOnly && hasMarColumn && !/^mar\s+\d{4}/i.test(rawCol)) continue;

    const eqVal = eqRow?.values[i] ?? null;
    const resVal = resRow?.values[i] ?? null;
    if (eqVal === null && resVal === null) continue;

    const bookEquity = (eqVal ?? 0) + (resVal ?? 0);
    if (Number.isFinite(bookEquity) && bookEquity > 0) {
      points.push({
        effectiveMs: applyReportingLag(periodMs, reportingLagDays),
        value: Math.round(bookEquity * 100) / 100,
        periodLabel: rawCol.replace(/\s*\([^)]*\)$/, '').trim(),
      });
    }
  }

  points.sort((a, b) => a.effectiveMs - b.effectiveMs);
  return points;
}

/**
 * Computes historical Quarterly and Yearly Valuation multiples (P/E, EV/EBITDA, P/B,
 * Market Cap / Sales) from split-adjusted Yahoo Finance weekly prices and Screener.in
 * 1st-level financial statements.
 */
export function computeValuationSeriesForPeer(
  peer: CompanyPeerData,
  metric: MetricKey,
  reportingLagDays: number,
): DatedPoint[] {
  if (peer.weeklyPrices.length === 0) return [];

  const round2 = (v: number) => Math.round(v * 100) / 100;

  if (metric === 'val_q_pe' || metric === 'val_fwd_pe') {
    const ttmEps = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['eps in rs', 'eps'],
      reportingLagDays,
      4,
    );
    const out: DatedPoint[] = [];
    for (const pt of ttmEps) {
      if (pt.value <= 0.05) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      if (price === null) continue;
      const pe = price / pt.value;
      if (Number.isFinite(pe) && pe > 0 && pe <= 500) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(pe), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  const getSharesCr = buildSplitAdjustedSharesLookup(peer, reportingLagDays);

  if (metric === 'val_q_ev_ebitda' || metric === 'val_fwd_ev_ebitda') {
    // Only non-bank peers with 1st-level Operating Profit (EBITDA) + Balance Sheet Borrowings
    const ebitdaSeries = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['operating profit'],
      reportingLagDays,
      4,
    );
    const borrowingsSeries = buildStepSeriesFromTable(
      peer.screener.balanceSheet,
      ['borrowings', 'borrowing'],
      reportingLagDays,
      1,
    );
    if (ebitdaSeries.length === 0 || borrowingsSeries.length === 0) return [];

    const out: DatedPoint[] = [];
    for (const pt of ebitdaSeries) {
      if (pt.value <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      const sharesCr = getSharesCr(pt.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const debt = lookupLatestAtOrBefore(borrowingsSeries, pt.effectiveMs) ?? borrowingsSeries[0].value;
      const evCr = price * sharesCr + Math.max(0, debt);
      const ratio = evCr / pt.value;
      if (Number.isFinite(ratio) && ratio > 0 && ratio <= 250) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(ratio), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  if (metric === 'val_q_pb') {
    const bookEquitySeries = buildBookEquitySeries(peer, reportingLagDays, false);
    if (bookEquitySeries.length === 0) return [];

    const quarterDates: { effectiveMs: number; periodLabel: string }[] = [];
    for (const rawCol of peer.screener.quarters.columns) {
      const trimmed = rawCol.trim();
      const periodMs = parsePeriodEndMs(trimmed);
      if (periodMs !== null) {
        quarterDates.push({
          effectiveMs: applyReportingLag(periodMs, reportingLagDays),
          periodLabel: trimmed.replace(/\s*\([^)]*\)$/, '').trim(),
        });
      }
    }
    quarterDates.sort((a, b) => a.effectiveMs - b.effectiveMs);

    const anchorDates =
      quarterDates.length > 0
        ? quarterDates
        : bookEquitySeries.map((pt) => ({
            effectiveMs: pt.effectiveMs,
            periodLabel: pt.periodLabel,
          }));

    const out: DatedPoint[] = [];
    for (const anchor of anchorDates) {
      const bookEquity = lookupLatestAtOrBefore(bookEquitySeries, anchor.effectiveMs);
      if (bookEquity === null || bookEquity <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, anchor.effectiveMs);
      const sharesCr = getSharesCr(anchor.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const pb = (price * sharesCr) / bookEquity;
      if (Number.isFinite(pb) && pb > 0 && pb <= 250) {
        out.push({
          effectiveMs: anchor.effectiveMs,
          value: round2(pb),
          periodLabel: anchor.periodLabel,
        });
      }
    }
    return out;
  }

  if (metric === 'val_q_mcap_sales') {
    const salesSeries = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['sales', 'revenue'],
      reportingLagDays,
      4,
    );
    if (salesSeries.length === 0) return [];

    const out: DatedPoint[] = [];
    for (const pt of salesSeries) {
      if (pt.value <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      const sharesCr = getSharesCr(pt.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const ratio = (price * sharesCr) / pt.value;
      if (Number.isFinite(ratio) && ratio > 0 && ratio <= 250) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(ratio), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  return [];
}

function getMetricStepSeriesForPeer(
  peer: CompanyPeerData,
  metric: MetricKey,
  reportingLagDays: number,
): DatedPoint[] {
  if (isValuationStepMetric(metric)) {
    return computeValuationSeriesForPeer(peer, metric, reportingLagDays);
  }
  const spec = METRIC_SPEC_BY_KEY.get(metric);
  if (!spec || !spec.section || !spec.keywords) return [];
  return buildStepSeriesFromTable(
    peer.screener[spec.section],
    spec.keywords,
    reportingLagDays,
    spec.rollingWindow ?? 1,
  );
}

export interface TimelineSlot {
  date: string;
  timestamp: number;
  /** True when slot represents a forward guided week beyond latest historical price data */
  isFuture?: boolean;
}

export interface ZoomWindow {
  start: number;
  end: number;
}

const MIN_ZOOM_SPAN = 12; // Minimum ~1 quarter visible

export function clampZoomWindow(
  start: number,
  end: number,
  totalLength: number,
  minSpan = MIN_ZOOM_SPAN,
): ZoomWindow {
  if (totalLength <= 1) return { start: 0, end: 0 };
  const maxIdx = totalLength - 1;
  const effectiveMinSpan = Math.min(minSpan, maxIdx);

  let s = Math.round(start);
  let e = Math.round(end);

  if (s > e) {
    const tmp = s;
    s = e;
    e = tmp;
  }

  s = Math.max(0, Math.min(maxIdx - effectiveMinSpan, s));
  e = Math.max(s + effectiveMinSpan, Math.min(maxIdx, e));

  if (e - s < effectiveMinSpan) {
    s = Math.max(0, e - effectiveMinSpan);
  }

  return { start: s, end: e };
}

const QUARTER_MS = (365.25 / 4) * 24 * 60 * 60 * 1000;
const DEFAULT_PAST_QUARTERS = 13;
const DEFAULT_FUTURE_QUARTERS = 4;

export function getInitialZoomWindowForTimeframe(
  timeline: TimelineSlot[],
  range: TimeframeRange,
): ZoomWindow {
  const total = timeline.length;
  if (total <= 1) return { start: 0, end: 0 };
  if (range === '5y') return { start: 0, end: total - 1 };

  // Anchor lookback & forward window strictly to the latest historical slot
  let lastHistIdx = total - 1;
  for (let i = total - 1; i >= 0; i--) {
    if (!timeline[i].isFuture) {
      lastHistIdx = i;
      break;
    }
  }

  const lastHistMs = timeline[lastHistIdx].timestamp;
  const pastQuarters = range === '1y' ? 4 : DEFAULT_PAST_QUARTERS;
  const startCutoffMs = lastHistMs - pastQuarters * QUARTER_MS;
  const endCutoffMs = lastHistMs + DEFAULT_FUTURE_QUARTERS * QUARTER_MS;

  const startIdx = timeline.findIndex((slot) => slot.timestamp >= startCutoffMs);

  // Cap default right handle at +4 quarters beyond latest historical slot (or end of timeline if shorter)
  let endIdx = lastHistIdx;
  for (let i = lastHistIdx; i < total; i++) {
    if (timeline[i].timestamp <= endCutoffMs) {
      endIdx = i;
    } else {
      break;
    }
  }

  return clampZoomWindow(startIdx >= 0 ? startIdx : 0, endIdx, total);
}

export function zoomWindowAroundCenter(
  current: ZoomWindow,
  totalLength: number,
  factor: number,
  minSpan = MIN_ZOOM_SPAN,
): ZoomWindow {
  if (totalLength <= 1) return { start: 0, end: 0 };
  const maxIdx = totalLength - 1;
  const currentSpan = Math.max(1, current.end - current.start);
  const center = (current.start + current.end) / 2;
  const effectiveMinSpan = Math.min(minSpan, maxIdx);
  const nextSpan = Math.max(
    effectiveMinSpan,
    Math.min(maxIdx, Math.round(currentSpan * factor)),
  );

  let nextStart = Math.round(center - nextSpan / 2);
  let nextEnd = nextStart + nextSpan;

  if (nextStart < 0) {
    nextStart = 0;
    nextEnd = nextSpan;
  }
  if (nextEnd > maxIdx) {
    nextEnd = maxIdx;
    nextStart = Math.max(0, maxIdx - nextSpan);
  }

  return clampZoomWindow(nextStart, nextEnd, totalLength, minSpan);
}

export function panZoomWindow(
  current: ZoomWindow,
  totalLength: number,
  deltaSteps: number,
): ZoomWindow {
  if (totalLength <= 1) return { start: 0, end: 0 };
  const maxIdx = totalLength - 1;
  const span = current.end - current.start;
  let nextStart = Math.round(current.start + deltaSteps);
  nextStart = Math.max(0, Math.min(maxIdx - span, nextStart));
  return { start: nextStart, end: nextStart + span };
}

/**
 * Builds the master synchronized historical weekly timeline across all active peers.
 * Optionally appends future weekly Friday slots (`isFuture: true`) up to `forwardEndMs`
 * strictly when real/custom forward guidance exists (capped at ~3.15 years / 165 weeks).
 */
export function buildMasterWeeklyTimeline(
  peers: CompanyPeerData[],
  range: TimeframeRange,
  forwardEndMs?: number | null,
): TimelineSlot[] {
  const dateMap = new Map<string, number>();

  for (const peer of peers) {
    for (const pt of peer.weeklyPrices) {
      if (!dateMap.has(pt.date)) {
        dateMap.set(pt.date, pt.timestamp);
      }
    }
  }

  // Fallback for Screener-only HTML imports when Yahoo Finance price history is unavailable
  if (dateMap.size === 0 && peers.length > 0) {
    let minPeriodMs = Infinity;
    let maxPeriodMs = -Infinity;

    for (const peer of peers) {
      const allCols = [
        ...peer.screener.quarters.columns,
        ...peer.screener.profitLoss.columns,
        ...peer.screener.balanceSheet.columns,
      ];
      for (const col of allCols) {
        const ms = parsePeriodEndMs(col);
        if (ms !== null) {
          if (ms < minPeriodMs) minPeriodMs = ms;
          if (ms > maxPeriodMs) maxPeriodMs = ms;
        }
      }
    }

    if (Number.isFinite(minPeriodMs) && Number.isFinite(maxPeriodMs)) {
      const weekMs = 7 * 24 * 60 * 60 * 1000;
      const startMs = Math.max(minPeriodMs, maxPeriodMs - 5.2 * 365.25 * 24 * 60 * 60 * 1000);
      const endMs = Math.min(Date.now(), maxPeriodMs + 48 * 24 * 60 * 60 * 1000);
      let cursorMs = startMs;
      let count = 0;
      while (cursorMs <= endMs && count < 320) {
        const d = new Date(cursorMs);
        const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
          d.getUTCDate(),
        ).padStart(2, '0')}`;
        dateMap.set(iso, cursorMs);
        cursorMs += weekMs;
        count++;
      }
    }
  }

  const allSorted: TimelineSlot[] = Array.from(dateMap.entries())
    .map(([date, timestamp]) => ({ date, timestamp }))
    .sort((a, b) => a.timestamp - b.timestamp);

  if (allSorted.length === 0) return [];

  const latestMs = allSorted[allSorted.length - 1].timestamp;
  const cutoffMs = getCutoffMs(latestMs, range);
  const historical = allSorted.filter((d) => d.timestamp >= cutoffMs);

  if (
    typeof forwardEndMs === 'number' &&
    Number.isFinite(forwardEndMs) &&
    forwardEndMs > latestMs
  ) {
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const maxFutureWeeks = 165;
    let cursorMs = latestMs + weekMs;
    let added = 0;

    while (cursorMs <= forwardEndMs + weekMs && added < maxFutureWeeks) {
      const d = new Date(cursorMs);
      const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
        d.getUTCDate(),
      ).padStart(2, '0')}`;
      historical.push({
        date: iso,
        timestamp: cursorMs,
        isFuture: true,
      });
      cursorMs += weekMs;
      added++;
    }
  }

  return historical;
}

/**
 * Builds an aligned historical weekly dataset for a single line-chart pane, supporting
 * shared X-axis zoom, Fair Comparison Mode (0% indexed at start of visible zoomed window),
 * and Reporting Delay Alignment (~45 days). Future slots keep actual peer values null so
 * actual lines always terminate cleanly at latest reported data.
 */
export function buildAlignedPaneData(params: {
  peers: CompanyPeerData[];
  timeline: TimelineSlot[];
  zoomWindow?: ZoomWindow;
  metric: MetricKey;
  fairComparison: boolean;
  reportingLagDays: number;
  customMetrics?: CustomFormulaMetric[];
}): AlignedChartRow[] {
  const {
    peers,
    timeline,
    zoomWindow,
    metric,
    fairComparison,
    reportingLagDays,
    customMetrics = [],
  } = params;

  const visibleTimeline = zoomWindow
    ? timeline.slice(
        Math.max(0, zoomWindow.start),
        Math.min(timeline.length, zoomWindow.end + 1),
      )
    : timeline;

  if (isCustomMetricKey(metric)) {
    const customDef = customMetrics.find((m) => m.key === metric);
    const deps: BuiltInMetricKey[] = customDef
      ? extractFormulaDependencies(customDef.formula, BUILTIN_METRIC_KEYS)
      : [];

    const rows: AlignedChartRow[] = visibleTimeline.map((slot) => {
      const row: AlignedChartRow = {
        date: slot.date,
        timestamp: slot.timestamp,
        ...(slot.isFuture ? { isFuture: true } : {}),
      };
      for (const peer of peers) {
        row[peer.ticker] = null;
      }
      return row;
    });

    if (customDef && deps.length > 0 && rows.length > 0) {
      const depRowsByKey = new Map<BuiltInMetricKey, AlignedChartRow[]>();
      for (const dep of deps) {
        depRowsByKey.set(
          dep,
          buildAlignedPaneData({
            peers,
            timeline,
            zoomWindow,
            metric: dep,
            fairComparison: false,
            reportingLagDays,
          }),
        );
      }

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (row.isFuture) continue;

        let rowActualDots: Record<string, string> | undefined;
        for (const peer of peers) {
          const inputs: Record<string, number | null> = {};
          for (const dep of deps) {
            const depRow = depRowsByKey.get(dep)?.[i];
            const val = depRow?.[peer.ticker];
            inputs[dep] = typeof val === 'number' && Number.isFinite(val) ? val : null;
            if (!rowActualDots?.[peer.ticker] && depRow?.actualDots?.[peer.ticker]) {
              if (!rowActualDots) rowActualDots = {};
              rowActualDots[peer.ticker] = depRow.actualDots[peer.ticker];
            }
          }
          row[peer.ticker] = evaluateFormulaExpression(customDef.formula, inputs);
        }
        if (rowActualDots) {
          row.actualDots = rowActualDots;
        }
      }
    }

    if (fairComparison) {
      const baseByTicker = new Map<string, number>();
      for (const peer of peers) {
        for (const row of rows) {
          const v = row[peer.ticker];
          if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
            baseByTicker.set(peer.ticker, v);
            break;
          }
        }
      }
      for (const row of rows) {
        let rowRaw: Record<string, number> | undefined;
        for (const peer of peers) {
          const v = row[peer.ticker];
          const base = baseByTicker.get(peer.ticker);
          if (typeof v === 'number' && Number.isFinite(v)) {
            if (!rowRaw) rowRaw = {};
            rowRaw[peer.ticker] = v;
            if (base !== undefined && base !== 0) {
              row[peer.ticker] = Math.round(((v - base) / Math.abs(base)) * 10000) / 100;
            }
          }
        }
        if (rowRaw) {
          row.rawValues = rowRaw;
        }
      }
    }

    return rows;
  }

  const historicalTimeline = timeline.filter((slot) => !slot.isFuture);

  // Precompute lookup maps per peer
  const priceMaps = new Map<string, Map<string, number>>();
  const stepMaps = new Map<string, DatedPoint[]>();
  const dotLabelMaps = new Map<string, Map<string, string>>();
  const peMaps = new Map<string, Map<string, number>>();

  for (const peer of peers) {
    if (metric === 'stock_price') {
      const m = new Map<string, number>();
      for (const pt of peer.weeklyPrices) {
        m.set(pt.date, pt.close);
      }
      priceMaps.set(peer.ticker, m);
    } else if (metric === 'hist_pe') {
      const weeklyPe = computeWeeklyPeSeries(peer, reportingLagDays);
      const m = new Map<string, number>();
      for (const pt of weeklyPe) {
        m.set(pt.date, pt.pe);
      }
      peMaps.set(peer.ticker, m);
    } else {
      const rawSeries = getMetricStepSeriesForPeer(peer, metric, reportingLagDays);
      const { snappedPoints, dotLabelByDate } = snapSeriesToWeeklyTimeline(
        rawSeries,
        historicalTimeline,
      );
      stepMaps.set(peer.ticker, snappedPoints);
      dotLabelMaps.set(peer.ticker, dotLabelByDate);
    }
  }

  // Raw historical values per row (future slots stay null for actuals)
  const rows: AlignedChartRow[] = visibleTimeline.map((slot) => {
    const row: AlignedChartRow = {
      date: slot.date,
      timestamp: slot.timestamp,
      ...(slot.isFuture ? { isFuture: true } : {}),
    };

    if (slot.isFuture) {
      for (const peer of peers) {
        row[peer.ticker] = null;
      }
      return row;
    }

    let rowActualDots: Record<string, string> | undefined;

    for (const peer of peers) {
      let val: number | null = null;
      if (metric === 'stock_price') {
        val = priceMaps.get(peer.ticker)?.get(slot.date) ?? null;
      } else if (metric === 'hist_pe') {
        val = peMaps.get(peer.ticker)?.get(slot.date) ?? null;
      } else {
        const series = stepMaps.get(peer.ticker) ?? [];
        val = interpolateSeriesAtTimestamp(series, slot.timestamp);
        const dotLabel = dotLabelMaps.get(peer.ticker)?.get(slot.date);
        if (dotLabel && val !== null && Number.isFinite(val)) {
          if (!rowActualDots) rowActualDots = {};
          rowActualDots[peer.ticker] = dotLabel;
        }
      }
      row[peer.ticker] = val;
    }

    if (rowActualDots) {
      row.actualDots = rowActualDots;
    }
    return row;
  });

  // Track first non-null base value per peer across the visible zoomed window
  const baseByTicker = new Map<string, number>();
  if (fairComparison) {
    for (const peer of peers) {
      for (const row of rows) {
        const v = row[peer.ticker];
        if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
          baseByTicker.set(peer.ticker, v);
          break;
        }
      }
    }

    for (const row of rows) {
      let rowRaw: Record<string, number> | undefined;
      for (const peer of peers) {
        const v = row[peer.ticker];
        const base = baseByTicker.get(peer.ticker);
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (!rowRaw) rowRaw = {};
          rowRaw[peer.ticker] = v;
          if (base !== undefined && base !== 0) {
            row[peer.ticker] = Math.round(((v - base) / Math.abs(base)) * 10000) / 100;
          }
        }
      }
      if (rowRaw) {
        row.rawValues = rowRaw;
      }
    }
  }

  return rows;
}

/**
 * Computes tight independent [min, max] Y-axis domains per peer across the currently
 * visible chart rows so each peer's line fits the full height of the chart pane
 * regardless of differences in company scale. Includes active guidance range bounds
 * for `guidanceTicker` so dashed Low/Mid/High lines never clip.
 */
export function computePeerAxisDomains(
  rows: AlignedChartRow[],
  tickers: string[],
  guidanceTickers?: string | string[] | null,
): Record<string, [number, number]> {
  const domains: Record<string, [number, number]> = {};
  const guidedSet = new Set<string>(
    Array.isArray(guidanceTickers)
      ? guidanceTickers
      : guidanceTickers
        ? [guidanceTickers]
        : [],
  );

  for (const ticker of tickers) {
    let min = Infinity;
    let max = -Infinity;
    const includeLegacyGuidance =
      typeof guidanceTickers === 'string' && guidanceTickers === ticker;
    const includePeerGuidance = guidedSet.size === 0 || guidedSet.has(ticker);
    const lowKey = `guidLow__${ticker}`;
    const midKey = `guidMid__${ticker}`;
    const highKey = `guidHigh__${ticker}`;

    for (const row of rows) {
      const v = row[ticker];
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (includePeerGuidance) {
        for (const gv of [row[lowKey], row[midKey], row[highKey]]) {
          if (typeof gv === 'number' && Number.isFinite(gv)) {
            if (gv < min) min = gv;
            if (gv > max) max = gv;
          }
        }
      }
      if (includeLegacyGuidance) {
        for (const gv of [row.guidLow, row.guidMid, row.guidHigh]) {
          if (typeof gv === 'number' && Number.isFinite(gv)) {
            if (gv < min) min = gv;
            if (gv > max) max = gv;
          }
        }
      }
    }

    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      domains[ticker] = [0, 1];
      continue;
    }

    if (min === max) {
      const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
      const lower = min >= 0 ? Math.max(0, min - pad) : min - pad;
      domains[ticker] = [
        Math.floor(lower * 100) / 100,
        Math.ceil((max + pad) * 100) / 100,
      ];
      continue;
    }

    const span = max - min;
    const pad = span * 0.06;
    const lower = min >= 0 ? Math.max(0, min - pad) : min - pad;
    const upper = max + pad;

    domains[ticker] = [
      Math.floor(lower * 100) / 100,
      Math.ceil(upper * 100) / 100,
    ];
  }

  return domains;
}

const RADAR_AXES: {
  key: PeerRadarAxisKey;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'revenue_growth', label: 'Revenue Growth', shortLabel: 'Rev Growth' },
  { key: 'opm', label: 'OPM', shortLabel: 'OPM %' },
  { key: 'net_profit_margin', label: 'Net Profit Margin', shortLabel: 'NPM %' },
  { key: 'eps_growth', label: 'EPS Growth', shortLabel: 'EPS Growth' },
];

function computeYoYGrowthPctFromTables(
  peer: CompanyPeerData,
  keywords: string[],
): number | null {
  // 1) Prefer trailing 4Q sum vs prior 4Q sum when >= 8 dated quarterly columns exist
  const qTable = peer.screener.quarters;
  const qRow = findRowByKeywords(qTable, keywords);
  if (qRow) {
    const datedVals: { ms: number; val: number }[] = [];
    for (let i = 0; i < qTable.columns.length; i++) {
      const ms = parsePeriodEndMs(qTable.columns[i]);
      const val = qRow.values[i];
      if (ms !== null && typeof val === 'number' && Number.isFinite(val)) {
        datedVals.push({ ms, val });
      }
    }
    datedVals.sort((a, b) => a.ms - b.ms);
    if (datedVals.length >= 8) {
      const recent4 = datedVals.slice(-4).reduce((sum, p) => sum + p.val, 0);
      const prior4 = datedVals.slice(-8, -4).reduce((sum, p) => sum + p.val, 0);
      if (Math.abs(prior4) > 0.001) {
        return Math.round(((recent4 - prior4) / Math.abs(prior4)) * 1000) / 10;
      }
    }
  }

  // 2) Fallback to latest two dated annual Profit & Loss columns (or TTM vs latest FY if distinct)
  const plTable = peer.screener.profitLoss;
  const plRow = findRowByKeywords(plTable, keywords);
  if (!plRow) return null;

  const datedAnnual: { ms: number; val: number }[] = [];
  for (let i = 0; i < plTable.columns.length; i++) {
    const ms = parsePeriodEndMs(plTable.columns[i]);
    const val = plRow.values[i];
    if (ms !== null && typeof val === 'number' && Number.isFinite(val)) {
      datedAnnual.push({ ms, val });
    }
  }
  datedAnnual.sort((a, b) => a.ms - b.ms);

  if (datedAnnual.length >= 2) {
    const curr = datedAnnual[datedAnnual.length - 1].val;
    const prev = datedAnnual[datedAnnual.length - 2].val;
    if (Math.abs(prev) > 0.001) {
      return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
    }
  }

  return null;
}

/**
 * Extracts Revenue Growth (YoY %), OPM (%), Net Profit Margin (%), and EPS Growth (YoY %)
 * for every active peer and normalizes each axis onto a peer-relative 0–100 scale.
 * Edge cases:
 *  - Single peer or identical values across peers => neutral score 50
 *  - Missing metric for a peer => null (preserves valid peer bounds without NaN)
 */
export function computePeerRadarMetrics(peers: CompanyPeerData[]): PeerRadarChartData {
  const peerMetrics: PeerRadarRawMetrics[] = peers.map((peer) => {
    const baseline = getLatestTtmBaseline(peer);
    const revenueGrowth = computeYoYGrowthPctFromTables(peer, ['sales', 'revenue']);
    const opm =
      baseline.opmPct !== null && Number.isFinite(baseline.opmPct)
        ? Math.round(baseline.opmPct * 10) / 10
        : null;
    const netProfitMargin =
      baseline.sales !== null &&
      baseline.sales > 0 &&
      baseline.netProfit !== null &&
      Number.isFinite(baseline.netProfit)
        ? Math.round((baseline.netProfit / baseline.sales) * 1000) / 10
        : null;
    const epsGrowth = computeYoYGrowthPctFromTables(peer, ['eps in rs', 'eps']);

    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      revenue_growth: revenueGrowth,
      opm,
      net_profit_margin: netProfitMargin,
      eps_growth: epsGrowth,
    };
  });

  let hasAnyMetricData = false;

  const axes: PeerRadarAxisPoint[] = RADAR_AXES.map((axis) => {
    const validVals = peerMetrics
      .map((pm) => pm[axis.key])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const minRaw = validVals.length > 0 ? Math.min(...validVals) : null;
    const maxRaw = validVals.length > 0 ? Math.max(...validVals) : null;

    if (validVals.length > 0) {
      hasAnyMetricData = true;
    }

    const rawByTicker: Record<string, number | null> = {};
    const scoresByTicker: Record<string, number | null> = {};

    const point: PeerRadarAxisPoint = {
      axisKey: axis.key,
      axisLabel: axis.label,
      shortLabel: axis.shortLabel,
      minRaw,
      maxRaw,
      rawByTicker,
      scoresByTicker,
    };

    for (const pm of peerMetrics) {
      const rawVal = pm[axis.key];
      rawByTicker[pm.ticker] = rawVal;

      let score: number | null = null;
      if (rawVal !== null && minRaw !== null && maxRaw !== null) {
        if (Math.abs(maxRaw - minRaw) < 1e-9) {
          score = 50;
        } else {
          score = Math.round(((rawVal - minRaw) / (maxRaw - minRaw)) * 1000) / 10;
        }
      }
      scoresByTicker[pm.ticker] = score;
      point[pm.ticker] = score ?? 0;
    }

    return point;
  });

  return {
    axes,
    peerMetrics,
    isSinglePeer: peers.length <= 1,
    hasAnyMetricData,
  };
}

/**
 * Returns true if the peer reports Screener banking/NBFC statements (Financing Profit / Deposits)
 * rather than corporate Operating Profit (EBITDA), where EV/EBITDA is structurally not applicable.
 */
export function isBankOrFinancePeer(peer: CompanyPeerData): boolean {
  const hasOperatingProfit =
    findRowByKeywords(peer.screener.quarters, ['operating profit']) !== null ||
    findRowByKeywords(peer.screener.profitLoss, ['operating profit']) !== null;
  if (hasOperatingProfit) return false;

  const hasFinancingSignals =
    findRowByKeywords(peer.screener.quarters, ['financing profit', 'financing margin']) !== null ||
    findRowByKeywords(peer.screener.profitLoss, ['financing profit', 'financing margin']) !== null ||
    findRowByKeywords(peer.screener.balanceSheet, ['deposits']) !== null;

  return hasFinancingSignals;
}

/**
 * Extracts latest reported Balance Sheet Borrowings (₹ Cr) across chronological columns.
 */
export function getLatestBorrowingsCr(peer: CompanyPeerData): number | null {
  const row = findRowByKeywords(peer.screener.balanceSheet, ['borrowings', 'borrowing']);
  if (!row) return null;
  const cols = peer.screener.balanceSheet.columns;
  let bestMs = -Infinity;
  let bestVal: number | null = null;
  for (let i = 0; i < cols.length; i++) {
    const val = row.values[i];
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;
    const ms = parsePeriodEndMs(cols[i]);
    if (ms !== null) {
      if (ms >= bestMs) {
        bestMs = ms;
        bestVal = val;
      }
    } else if (bestVal === null) {
      bestVal = val;
    }
  }
  return bestVal;
}

/**
 * Computes current trailing EV/EBITDA = (Market Cap + Latest Borrowings) ÷ TTM Operating Profit.
 * Returns null for banks/NBFCs, missing inputs, or out-of-range ratios.
 */
export function computeTrailingEvEbitda(peer: CompanyPeerData): number | null {
  if (isBankOrFinancePeer(peer)) return null;
  const mcapCr = peer.screener.topRatios.marketCapCr;
  const baseline = getLatestTtmBaseline(peer);
  if (mcapCr === null || !Number.isFinite(mcapCr) || mcapCr <= 0) return null;
  if (
    baseline.operatingProfit === null ||
    !Number.isFinite(baseline.operatingProfit) ||
    baseline.operatingProfit <= 0
  ) {
    return null;
  }
  const borrowings = getLatestBorrowingsCr(peer);
  const evCr = mcapCr + Math.max(0, borrowings ?? 0);
  const ratio = evCr / baseline.operatingProfit;
  if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 250) return null;
  return Math.round(ratio * 100) / 100;
}
