/**
 * Formatting helpers for Indian equity financials (INR, Crores, %, multiples).
 */

export function formatIndianNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCurrencyInr(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  return `${sign}₹${formatIndianNumber(Math.abs(value), decimals)}`;
}

export function formatCrores(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  return `${sign}₹${formatIndianNumber(Math.abs(value), decimals)} Cr`;
}

export function formatPercent(
  value: number | null | undefined,
  decimals = 1,
  showSign = false,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const prefix = showSign && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(decimals)}%`;
}

export function formatMultiple(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)}x`;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  const yearShort = parts[0].slice(2);
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${months[monthIdx]} '${yearShort}`;
}

export function formatFullDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  const day = Number.parseInt(parts[2], 10);
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${months[monthIdx]} ${parts[0]}`;
}

export const PEER_PALETTE = [
  '#1D4ED8', // Institutional Cobalt
  '#0D9488', // Deep Teal
  '#D97706', // Warm Amber
  '#7C3AED', // Indigo Violet
  '#E11D48', // Crimson Rose
  '#0284C7', // Cerulean
  '#65A30D', // Olive Green
  '#EA580C', // Burnt Orange
  '#4F46E5', // Royal Indigo
  '#059669', // Emerald
  '#C026D3', // Fuchsia
  '#CA8A04', // Ochre
  '#2563EB', // Bright Blue
  '#DB2777', // Deep Pink
  '#475569', // Cool Slate
];

export const PEER_PALETTE_DARK = [
  '#60A5FA', // Luminous Cobalt
  '#2DD4BF', // Bright Teal
  '#FBBF24', // Warm Amber
  '#A78BFA', // Soft Violet
  '#FB7185', // Bright Rose
  '#38BDF8', // Sky Cerulean
  '#A3E635', // Crisp Lime
  '#FB923C', // Vibrant Orange
  '#818CF8', // Luminous Indigo
  '#34D399', // Bright Emerald
  '#E879F9', // Bright Fuchsia
  '#FACC15', // Warm Gold
  '#93C5FD', // Ice Blue
  '#F472B6', // Bright Pink
  '#94A3B8', // Light Cool Slate
];

export function getPeerColor(index: number, isDark = false): string {
  const palette = isDark ? PEER_PALETTE_DARK : PEER_PALETTE;
  return palette[index % palette.length];
}
