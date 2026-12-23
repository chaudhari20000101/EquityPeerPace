export type CorrelationBand =
  | 'diagonal'
  | 'strong_pos'
  | 'mod_pos'
  | 'mild_pos'
  | 'neutral'
  | 'mild_neg'
  | 'mod_neg'
  | 'strong_neg'
  | 'missing';

export interface CorrelationCellStyle {
  band: CorrelationBand;
  strengthLabel: string;
  className: string;
}

export const CORRELATION_LEGEND_STEPS: ReadonlyArray<{
  band: Exclude<CorrelationBand, 'diagonal' | 'missing'>;
  label: string;
  range: string;
  swatchClassName: string;
}> = [
  {
    band: 'strong_neg',
    label: '-1.0',
    range: '≤ -0.70 (Strong inverse)',
    swatchClassName:
      'bg-rose-200 border-rose-400 dark:bg-rose-800/75 dark:border-rose-600',
  },
  {
    band: 'mod_neg',
    label: '-0.5',
    range: '-0.69 to -0.35 (Moderate inverse)',
    swatchClassName:
      'bg-rose-100 border-rose-300 dark:bg-rose-900/55 dark:border-rose-700',
  },
  {
    band: 'mild_neg',
    label: '-0.2',
    range: '-0.34 to -0.15 (Mild inverse)',
    swatchClassName:
      'bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:border-rose-800',
  },
  {
    band: 'neutral',
    label: '0.0',
    range: '-0.14 to +0.14 (Uncorrelated)',
    swatchClassName:
      'bg-slate-100 border-slate-300 dark:bg-slate-800 dark:border-slate-600',
  },
  {
    band: 'mild_pos',
    label: '+0.2',
    range: '+0.15 to +0.34 (Mild positive)',
    swatchClassName:
      'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-800',
  },
  {
    band: 'mod_pos',
    label: '+0.5',
    range: '+0.35 to +0.69 (Moderate positive)',
    swatchClassName:
      'bg-emerald-100 border-emerald-300 dark:bg-emerald-900/55 dark:border-emerald-700',
  },
  {
    band: 'strong_pos',
    label: '+1.0',
    range: '≥ +0.70 (Strong positive)',
    swatchClassName:
      'bg-emerald-200 border-emerald-400 dark:bg-emerald-800/75 dark:border-emerald-600',
  },
];

export function getCorrelationCellStyle(
  correlation: number | null,
  isDiagonal: boolean
): CorrelationCellStyle {
  if (isDiagonal) {
    return {
      band: 'diagonal',
      strengthLabel: 'Self',
      className:
        'bg-slate-100/90 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 font-medium',
    };
  }
  if (correlation === null || !Number.isFinite(correlation)) {
    return {
      band: 'missing',
      strengthLabel: 'Insufficient overlap',
      className: 'bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-600',
    };
  }
  if (correlation >= 0.7) {
    return {
      band: 'strong_pos',
      strengthLabel: 'Strong positive',
      className:
        'bg-emerald-200/90 dark:bg-emerald-800/65 text-emerald-950 dark:text-emerald-50 font-semibold',
    };
  }
  if (correlation >= 0.35) {
    return {
      band: 'mod_pos',
      strengthLabel: 'Moderate positive',
      className:
        'bg-emerald-100/85 dark:bg-emerald-900/45 text-emerald-950 dark:text-emerald-100',
    };
  }
  if (correlation >= 0.15) {
    return {
      band: 'mild_pos',
      strengthLabel: 'Mild positive',
      className:
        'bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200',
    };
  }
  if (correlation > -0.15) {
    return {
      band: 'neutral',
      strengthLabel: 'Uncorrelated',
      className: 'bg-slate-50 dark:bg-slate-800/45 text-slate-700 dark:text-slate-300',
    };
  }
  if (correlation > -0.35) {
    return {
      band: 'mild_neg',
      strengthLabel: 'Mild inverse',
      className:
        'bg-rose-50/90 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200',
    };
  }
  if (correlation > -0.7) {
    return {
      band: 'mod_neg',
      strengthLabel: 'Moderate inverse',
      className:
        'bg-rose-100/85 dark:bg-rose-900/45 text-rose-950 dark:text-rose-100',
    };
  }
  return {
    band: 'strong_neg',
    strengthLabel: 'Strong inverse',
    className:
      'bg-rose-200/90 dark:bg-rose-800/65 text-rose-950 dark:text-rose-50 font-semibold',
  };
}

export function formatCorrelationValue(r: number | null, isDiagonal = false): string {
  if (isDiagonal) return '1.00';
  if (r === null || !Number.isFinite(r)) return '—';
  const sign = r > 0 ? '+' : '';
  return `${sign}${r.toFixed(2)}`;
}
