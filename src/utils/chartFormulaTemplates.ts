import type { CustomMetricKey, MetricUnit } from '../types/financial.ts';

export const CUSTOM_FORMULA_TEMPLATES: {
  id: string;
  label: string;
  shortLabel: string;
  formula: string;
  unit: MetricUnit;
  description: string;
}[] = [
  {
    id: 'tpl-peg-roe',
    label: 'P/E ÷ ROE (Valuation vs Return Proxy)',
    shortLabel: 'P/E ÷ ROE',
    formula: 'val_q_pe / ratio_roe',
    unit: 'x',
    description: 'Compares trailing P/E multiple relative to Return on Equity percentage.',
  },
  {
    id: 'tpl-ttm-npm',
    label: 'TTM Net Profit Margin (%)',
    shortLabel: 'TTM NPM %',
    formula: '(ttm_net_profit / ttm_sales) * 100',
    unit: '%',
    description: 'Trailing 12-month PAT as a percentage of trailing 12-month revenue.',
  },
  {
    id: 'tpl-fcf-op',
    label: 'FCF / Operating Profit Conversion (%)',
    shortLabel: 'FCF / OP %',
    formula: '(cf_fcf / y_op) * 100',
    unit: '%',
    description: 'Measures how effectively yearly operating profit converts into free cash flow.',
  },
  {
    id: 'tpl-debt-op',
    label: 'Debt / TTM Operating Profit (x)',
    shortLabel: 'Debt / OP',
    formula: 'bs_borrowings / ttm_op',
    unit: 'x',
    description: 'Balance-sheet leverage measured against trailing 12-month operating profit.',
  },
  {
    id: 'tpl-asset-turn',
    label: 'Fixed Asset Turnover (TTM Sales ÷ Fixed Assets)',
    shortLabel: 'Asset Turn',
    formula: 'ttm_sales / bs_fixed_assets',
    unit: 'x',
    description: 'Capital efficiency ratio showing revenue generated per rupee of fixed assets.',
  },
];

export function createCustomMetricKey(label: string): CustomMetricKey {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = Math.random().toString(36).slice(2, 6);
  return `custom_${slug || 'ratio'}_${rand}`;
}
