import type {
  CustomFormulaMetric,
  MetricCategory,
  MetricDefinition,
  MetricKey,
  ScreenerSectionKey,
  UserChartSettings,
} from '../../types/financial.ts';
import {
  extractFormulaDependencies,
  isCustomMetricKey,
} from '../chartEnhancements.ts';

export interface ScreenerMetricSpec extends MetricDefinition {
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

export const METRIC_SPECS: ScreenerMetricSpec[] = [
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

export const METRIC_SPEC_BY_KEY = new Map<MetricKey, ScreenerMetricSpec>(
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
