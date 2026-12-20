import type {
  GuidanceDriverSector,
  GuidanceMetric,
  GuidanceRevisionDirection,
  GuidanceSourceType,
  GuidanceValueType,
  GuidanceVerdict,
} from '../../types/financial.ts';
import { isLowerBetterMetric } from '../../utils/guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatPercent,
} from '../../utils/formatters.ts';

export const SECTOR_LABELS: Record<GuidanceDriverSector, string> = {
  retail: 'Retail',
  manufacturing: 'Mfg / Chem / EMS',
  it_banks: 'IT / Banks',
  general: 'General',
};

export const VALUE_TYPE_LABELS: Record<GuidanceValueType, string> = {
  growth_pct: 'YoY Growth (%)',
  margin_pct: 'Rate / Margin (%)',
  absolute_cr: 'Absolute (₹ Cr)',
  eps_inr: 'EPS (₹)',
  days: 'Days',
};

export const SOURCE_TYPE_OPTIONS: GuidanceSourceType[] = [
  'concall',
  'ppt',
  'business_update',
  'quarterly_report',
  'annual_report',
  'filing',
  'analyst',
];

export const SECTOR_DRIVER_TEMPLATES: Record<
  GuidanceDriverSector,
  { name: string; placeholder: string; metrics: GuidanceMetric[]; note: string }[]
> = {
  retail: [
    {
      name: 'Store Additions',
      placeholder: 'e.g. 200-240 net new stores in FY27',
      metrics: ['sales'],
      note: 'Store footprint expansion drives incremental revenue runway.',
    },
    {
      name: 'SSSG % (Like-for-Like)',
      placeholder: 'e.g. high single-digit / 8-10% LFL',
      metrics: ['sales', 'opm'],
      note: 'Same-store sales growth lifts top-line and operating leverage.',
    },
    {
      name: 'Revenue per Sq.Ft',
      placeholder: 'e.g. ₹14,500–₹15,200 / sq.ft',
      metrics: ['sales'],
      note: 'Store throughput productivity multiplied by total retail area.',
    },
  ],
  manufacturing: [
    {
      name: 'Capex & Asset Turn',
      placeholder: 'e.g. ₹1,200 Cr capex at 2.0–2.2x asset turn',
      metrics: ['sales', 'opm'],
      note: 'New gross block capitalization translates into incremental revenue over 12–18 months.',
    },
    {
      name: 'Capacity Ramp-up',
      placeholder: 'e.g. 75–85% utilization by Q4 FY27',
      metrics: ['sales', 'opm'],
      note: 'Higher plant utilization improves fixed-cost absorption and EBITDA margin.',
    },
    {
      name: 'Order Book Visibility',
      placeholder: 'e.g. ₹8,500 Cr executable over 18 months',
      metrics: ['sales', 'net_profit'],
      note: 'Executable backlog anchors forward revenue growth floor.',
    },
  ],
  it_banks: [
    {
      name: 'Deal TCV / Bookings',
      placeholder: 'e.g. $2.2B–$2.5B quarterly TCV',
      metrics: ['sales'],
      note: 'Large deal ramp-ups flow directly into forward constant-currency revenue.',
    },
    {
      name: 'Credit Growth & NIM %',
      placeholder: 'e.g. 15–17% loan growth, 3.8–4.0% NIM',
      metrics: ['sales', 'opm'],
      note: 'Loan book expansion and net interest margin govern NII and core profitability.',
    },
    {
      name: 'Credit Cost (bps)',
      placeholder: 'e.g. 45–55 bps benign credit cost',
      metrics: ['net_profit', 'eps'],
      note: 'Stable provisioning directly protects PAT and ROE trajectory.',
    },
  ],
  general: [
    {
      name: 'Volume / Pricing Mix',
      placeholder: 'e.g. 12–15% volume growth, flat realizations',
      metrics: ['sales', 'opm'],
      note: 'Volume expansion with stable realizations drives revenue and margin stability.',
    },
  ],
};

export function formatRangeVal(val: number, valueType: GuidanceValueType): string {
  if (valueType === 'growth_pct') return formatPercent(val, 1, true);
  if (valueType === 'margin_pct') return formatPercent(val, 1);
  if (valueType === 'eps_inr') return formatCurrencyInr(val, 1);
  if (valueType === 'days') return `${formatIndianNumber(val, 0)} d`;
  return formatCrores(val, 0);
}

export function formatActualVal(val: number, metric: GuidanceMetric): string {
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return formatPercent(val, 1);
  }
  if (metric === 'eps') return formatCurrencyInr(val, 1);
  if (metric === 'inventory_days') return `${formatIndianNumber(val, 0)} days`;
  return formatCrores(val, 0);
}

export function directionDisplay(
  dir: GuidanceRevisionDirection,
  metric: GuidanceMetric = 'sales',
): {
  text: string;
  className: string;
} {
  const lowerBetter = isLowerBetterMetric(metric);
  switch (dir) {
    case 'raised':
      return {
        text: '↑ Raised',
        className: lowerBetter
          ? 'text-red-700 dark:text-red-400'
          : 'text-emerald-700 dark:text-emerald-400',
      };
    case 'lowered':
      return {
        text: '↓ Lowered',
        className: lowerBetter
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
      };
    case 'narrowed':
      return { text: '↔ Narrowed', className: 'text-blue-700 dark:text-blue-400' };
    case 'widened':
      return { text: '↔ Widened', className: 'text-amber-700 dark:text-amber-400' };
    case 'reiterated':
      return { text: '→ Reiterated', className: 'text-slate-600 dark:text-slate-400' };
    default:
      return { text: '• Initial', className: 'text-slate-500 dark:text-slate-400' };
  }
}

export function verdictDisplay(verdict: GuidanceVerdict): { text: string; className: string } {
  switch (verdict) {
    case 'beat':
      return { text: 'Beat', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'in_range':
      return { text: 'In-Range', className: 'text-blue-700 dark:text-blue-400' };
    case 'missed':
      return { text: 'Missed', className: 'text-red-700 dark:text-red-400' };
    default:
      return { text: 'Forward', className: 'text-slate-600 dark:text-slate-400' };
  }
}
