import type {
  HeatmapQuarterStatus,
  ManagementStyle,
  ReliabilityTier,
} from '../../types/financial.ts';

export type CoreScorecardMetric = 'sales' | 'opm' | 'ebitda' | 'net_profit' | 'eps';
export type MetricFilter = 'all' | CoreScorecardMetric;
export type VerdictFilter = 'all' | 'has_misses' | 'full_hit' | 'conservative';
export type ScorecardSortBy = 'hit_rate' | 'evaluated' | 'avg_drift' | 'ticker';

export const CORE_METRICS: { key: CoreScorecardMetric; label: string }[] = [
  { key: 'sales', label: 'Sales' },
  { key: 'opm', label: 'OPM %' },
  { key: 'ebitda', label: 'EBITDA' },
  { key: 'net_profit', label: 'PAT' },
  { key: 'eps', label: 'EPS' },
];

export const METRIC_FILTER_OPTIONS: { key: MetricFilter; label: string }[] = [
  { key: 'all', label: 'All Metrics' },
  ...CORE_METRICS,
];

export const VERDICT_FILTER_OPTIONS: { key: VerdictFilter; label: string }[] = [
  { key: 'all', label: 'All Peers' },
  { key: 'full_hit', label: '100% Hit' },
  { key: 'conservative', label: 'Conservative' },
  { key: 'has_misses', label: 'Has Misses' },
];

export function tierBadgeClass(tier: ReliabilityTier): string {
  switch (tier) {
    case 'High':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80';
    case 'Moderate':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80';
    case 'Low':
      return 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800/80';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700';
  }
}

export function styleTextClass(style: ManagementStyle): string {
  switch (style) {
    case 'Conservative':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Accurate':
      return 'text-blue-700 dark:text-blue-400';
    case 'Aggressive':
      return 'text-red-700 dark:text-red-400';
    case 'Mixed':
      return 'text-amber-700 dark:text-amber-400';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
}

export function quarterBoxStyle(status: HeatmapQuarterStatus): {
  shortText: string;
  label: string;
  className: string;
} {
  switch (status) {
    case 'beat':
      return {
        shortText: 'Beat',
        label: 'Beat Range',
        className:
          'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
      };
    case 'in_range':
      return {
        shortText: 'In',
        label: 'In Range',
        className:
          'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800',
      };
    case 'mixed':
      return {
        shortText: 'Mix',
        label: 'Mixed',
        className:
          'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
      };
    case 'missed':
      return {
        shortText: 'Miss',
        label: 'Missed',
        className:
          'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-300 dark:border-red-800',
      };
    case 'pending':
      return {
        shortText: 'Pend',
        label: 'Pending',
        className:
          'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700',
      };
    default:
      return {
        shortText: '—',
        label: 'Not Guided',
        className:
          'bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800',
      };
  }
}
