import type { MetricCategory, MetricDefinition, ScreenerSectionKey } from '../../types/financial.ts';
import { SHAREHOLDING_AND_VALUATION_SPECS } from './valuationMetricSpecs.ts';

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

/**
 * Balance Sheet, Cash Flows, Ratios, Shareholding Pattern, and Valuation metric specs.
 * Combined with core Market / P&L / TTM specs inside `metricSpecs.ts`.
 */
export const EXTENDED_METRIC_SPECS: ScreenerMetricSpec[] = [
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

  ...SHAREHOLDING_AND_VALUATION_SPECS,
];
