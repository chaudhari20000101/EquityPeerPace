export type HeatmapMetricKey =
  | 'marketCapCr'
  | 'stockPE'
  | 'trailingEvEbitda'
  | 'forwardPE'
  | 'forwardEvEbitda'
  | 'ttmSales'
  | 'ttmOpmPct'
  | 'ttmPat'
  | 'rocePct'
  | 'roePct'
  | 'guidedSalesMid'
  | 'credibilityHitRate';

export type HeatmapDirection = 'higher' | 'lower';

export type HeatmapTier = 1 | 2 | 3 | 4 | 5;

export interface HeatmapMetricMeta {
  key: HeatmapMetricKey;
  label: string;
  direction: HeatmapDirection;
  /** When true, non-positive values (<= 0) are excluded from ranking (e.g. negative P/E). */
  positiveOnly?: boolean;
}

export const HEATMAP_METRICS: Record<HeatmapMetricKey, HeatmapMetricMeta> = {
  marketCapCr: { key: 'marketCapCr', label: 'Market Cap', direction: 'higher' },
  stockPE: { key: 'stockPE', label: 'P/E', direction: 'lower', positiveOnly: true },
  trailingEvEbitda: {
    key: 'trailingEvEbitda',
    label: 'EV/EBITDA',
    direction: 'lower',
    positiveOnly: true,
  },
  forwardPE: { key: 'forwardPE', label: 'Forward P/E', direction: 'lower', positiveOnly: true },
  forwardEvEbitda: {
    key: 'forwardEvEbitda',
    label: 'Forward EV/EBITDA',
    direction: 'lower',
    positiveOnly: true,
  },
  ttmSales: { key: 'ttmSales', label: 'TTM Sales', direction: 'higher' },
  ttmOpmPct: { key: 'ttmOpmPct', label: 'TTM OPM', direction: 'higher' },
  ttmPat: { key: 'ttmPat', label: 'TTM PAT', direction: 'higher' },
  rocePct: { key: 'rocePct', label: 'ROCE', direction: 'higher' },
  roePct: { key: 'roePct', label: 'ROE', direction: 'higher' },
  guidedSalesMid: { key: 'guidedSalesMid', label: 'Guided Sales', direction: 'higher' },
  credibilityHitRate: { key: 'credibilityHitRate', label: 'Credibility', direction: 'higher' },
};

export interface PeerHeatmapScores {
  marketCapCr: number | null;
  stockPE: number | null;
  trailingEvEbitda: number | null;
  forwardPE: number | null;
  forwardEvEbitda: number | null;
  ttmSales: number | null;
  ttmOpmPct: number | null;
  ttmPat: number | null;
  rocePct: number | null;
  roePct: number | null;
  /** Combined ROCE/ROE percentile (average of available ROCE and ROE percentiles). */
  roceRoeCombined: number | null;
  guidedSalesMid: number | null;
  credibilityHitRate: number | null;
}

export interface HeatmapCellStyle {
  tier: HeatmapTier;
  className: string;
  label: string;
}

export const HEATMAP_LEGEND_STEPS: ReadonlyArray<{
  tier: HeatmapTier;
  shortLabel: string;
  rangeLabel: string;
  swatchClassName: string;
}> = [
  {
    tier: 1,
    shortLabel: 'Bottom',
    rangeLabel: '0–19th',
    swatchClassName:
      'bg-rose-100 border-rose-300 dark:bg-rose-900/60 dark:border-rose-700/80',
  },
  {
    tier: 2,
    shortLabel: 'Low',
    rangeLabel: '20–39th',
    swatchClassName:
      'bg-rose-50 border-rose-200 dark:bg-rose-950/60 dark:border-rose-800/70',
  },
  {
    tier: 3,
    shortLabel: 'Mid',
    rangeLabel: '40–59th',
    swatchClassName:
      'bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:border-amber-800/70',
  },
  {
    tier: 4,
    shortLabel: 'High',
    rangeLabel: '60–79th',
    swatchClassName:
      'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-800/70',
  },
  {
    tier: 5,
    shortLabel: 'Top',
    rangeLabel: '80–100th',
    swatchClassName:
      'bg-emerald-100 border-emerald-300 dark:bg-emerald-900/60 dark:border-emerald-700/80',
  },
];
