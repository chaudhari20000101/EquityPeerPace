import type {
  FundamentalCagrMetric,
  FundamentalCagrPeerEntry,
} from './fundamentalCagrComparison.ts';

export const METRIC_LABELS: Record<FundamentalCagrMetric, { short: string; full: string }> = {
  revenue: { short: 'Revenue', full: 'Revenue (Sales)' },
  pat: { short: 'PAT', full: 'Net Profit (PAT)' },
};

export function getFundamentalCagrMetricLabel(metric: FundamentalCagrMetric): {
  short: string;
  full: string;
} {
  return METRIC_LABELS[metric];
}

function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? String(raw) : '';
  }
  const str = String(raw);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateFundamentalCagrCsv(
  entries: FundamentalCagrPeerEntry[],
  metric: FundamentalCagrMetric,
): string {
  const short = METRIC_LABELS[metric].short;
  const headers = [
    'Ticker',
    'Company',
    'Metric',
    'Latest FY',
    `Latest ${short} (INR Cr)`,
    '3Y Base FY',
    `3Y Base ${short} (INR Cr)`,
    `3Y ${short} CAGR (%)`,
    '5Y Base FY',
    `5Y Base ${short} (INR Cr)`,
    `5Y ${short} CAGR (%)`,
    '3Y vs 5Y Acceleration (pp)',
  ];
  const rows = entries.map((e) =>
    [
      escapeCsvCell(e.ticker),
      escapeCsvCell(e.companyName),
      escapeCsvCell(short),
      escapeCsvCell(e.endYearLabel ?? ''),
      escapeCsvCell(e.endValueCr),
      escapeCsvCell(e.startYearLabel3y ?? ''),
      escapeCsvCell(e.startValue3yCr),
      escapeCsvCell(e.cagr3yPct),
      escapeCsvCell(e.startYearLabel5y ?? ''),
      escapeCsvCell(e.startValue5yCr),
      escapeCsvCell(e.cagr5yPct),
      escapeCsvCell(e.accelDeltaPct),
    ].join(','),
  );
  return `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
}
