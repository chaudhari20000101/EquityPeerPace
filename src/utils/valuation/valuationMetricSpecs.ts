import type { ScreenerMetricSpec } from './metricSpecCatalog.ts';

/**
 * Quarterly Shareholding Pattern and historical/forward Valuation metric specs.
 */
export const SHAREHOLDING_AND_VALUATION_SPECS: ScreenerMetricSpec[] = [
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
