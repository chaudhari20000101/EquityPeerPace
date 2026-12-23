import type {
  GuidanceMetric,
  HeatmapCellStatus,
  HeatmapQuarterStatus,
  ReliabilityTier,
} from '../../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatPercent,
} from '../../utils/formatters.ts';

export function formatMetricActual(val: number, metric: GuidanceMetric): string {
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return formatPercent(val, 1);
  }
  if (metric === 'eps') return formatCurrencyInr(val, 1);
  if (metric === 'inventory_days') return `${formatIndianNumber(val, 0)}d`;
  return formatCrores(val, 0);
}

export function formatMetricBand(low: number, high: number, metric: GuidanceMetric): string {
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return `${low.toFixed(1)}–${high.toFixed(1)}%`;
  }
  if (metric === 'eps') {
    return `₹${low.toFixed(1)}–${high.toFixed(1)}`;
  }
  if (metric === 'inventory_days') {
    return `${Math.round(low)}–${Math.round(high)}d`;
  }
  return `${formatCrores(low, 0)}–${formatCrores(high, 0)}`;
}

export function getTierBadgeStyle(tier: ReliabilityTier): {
  label: string;
  className: string;
} {
  switch (tier) {
    case 'High':
      return {
        label: 'High Reliability',
        className:
          'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80',
      };
    case 'Moderate':
      return {
        label: 'Moderate',
        className:
          'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80',
      };
    case 'Low':
      return {
        label: 'Low Reliability',
        className:
          'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800/80',
      };
    default:
      return {
        label: 'No 4Q Data',
        className:
          'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700',
      };
  }
}

export function getQuarterBadgeStyle(status: HeatmapQuarterStatus): {
  shortText: string;
  label: string;
  className: string;
} {
  switch (status) {
    case 'in_range':
      return {
        shortText: 'In',
        label: 'In Range',
        className:
          'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80',
      };
    case 'beat':
      return {
        shortText: 'Beat',
        label: 'Beat Range',
        className:
          'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80',
      };
    case 'mixed':
      return {
        shortText: 'Mix',
        label: 'Mixed',
        className:
          'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80',
      };
    case 'missed':
      return {
        shortText: 'Miss',
        label: 'Missed',
        className:
          'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800/80',
      };
    case 'pending':
      return {
        shortText: 'Pend',
        label: 'Pending',
        className:
          'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
      };
    default:
      return {
        shortText: '—',
        label: 'Not Guided',
        className:
          'bg-slate-50 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 border border-slate-200/80 dark:border-slate-700/80',
      };
  }
}

export function getCellBadgeStyle(status: HeatmapCellStatus): {
  label: string;
  cellClass: string;
  badgeClass: string;
} {
  switch (status) {
    case 'in_range':
      return {
        label: 'In Range',
        cellClass:
          'bg-blue-50/70 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/70',
        badgeClass:
          'bg-blue-100 dark:bg-blue-900/70 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-700',
      };
    case 'beat':
      return {
        label: 'Beat',
        cellClass:
          'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/70',
        badgeClass:
          'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700',
      };
    case 'missed':
      return {
        label: 'Missed',
        cellClass:
          'bg-red-50/70 dark:bg-red-950/40 border-red-200 dark:border-red-800/80 hover:bg-red-50 dark:hover:bg-red-950/70',
        badgeClass:
          'bg-red-100 dark:bg-red-900/70 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-700',
      };
    case 'pending':
      return {
        label: 'Pending',
        cellClass:
          'bg-amber-50/50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/80 hover:bg-amber-50 dark:hover:bg-amber-950/60',
        badgeClass:
          'bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-700',
      };
    default:
      return {
        label: '—',
        cellClass:
          'bg-slate-50/60 dark:bg-slate-800/40 border-dashed border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/30 dark:hover:bg-blue-950/30',
        badgeClass: 'text-slate-400 dark:text-slate-500',
      };
  }
}
