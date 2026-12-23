import type { jsPDF } from 'jspdf';
import type {
  GuidanceDriverSector,
  GuidanceMetric,
  GuidanceRevisionDirection,
  GuidanceValueType,
} from '../../types/financial.ts';
import { isLowerBetterMetric } from '../guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatPercent,
} from '../formatters.ts';
import { sanitizePdfText } from '../pdfChartExport.ts';

export const SECTOR_LABELS: Record<GuidanceDriverSector, string> = {
  retail: 'Retail',
  manufacturing: 'Mfg / Chem / EMS',
  it_banks: 'IT / Banks',
  general: 'General',
};

export interface GuidancePdfLayoutCtx {
  doc: jsPDF;
  pageW: number;
  pageH: number;
  marginX: number;
  marginTop: number;
  maxY: number;
  contentW: number;
  tickerClean: string;
  companyClean: string;
  generatedStr: string;
  getCursorY: () => number;
  setCursorY: (y: number) => void;
  addNewPage: () => number;
  ensureSpace: (neededHeight: number, onNewPage?: () => void) => void;
  drawSectionHeading: (title: string, subtitle?: string) => void;
}

export function pdfText(text: string | null | undefined): string {
  if (!text) return '';
  return sanitizePdfText(text);
}

export function formatRangeValPdf(val: number, valueType: GuidanceValueType): string {
  if (!Number.isFinite(val)) return '-';
  if (valueType === 'growth_pct') return pdfText(formatPercent(val, 1, true));
  if (valueType === 'margin_pct') return pdfText(formatPercent(val, 1));
  if (valueType === 'eps_inr') return pdfText(formatCurrencyInr(val, 1));
  if (valueType === 'days') return pdfText(`${formatIndianNumber(val, 0)} d`);
  return pdfText(formatCrores(val, 0));
}

export function formatRangeTripletPdf(
  low: number,
  mid: number,
  high: number,
  valueType: GuidanceValueType,
): string {
  return `${formatRangeValPdf(low, valueType)} / ${formatRangeValPdf(mid, valueType)} / ${formatRangeValPdf(
    high,
    valueType,
  )}`;
}

export function formatActualValPdf(val: number, metric: GuidanceMetric): string {
  if (!Number.isFinite(val)) return '-';
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return pdfText(formatPercent(val, 1));
  }
  if (metric === 'eps') return pdfText(formatCurrencyInr(val, 1));
  if (metric === 'inventory_days') return pdfText(`${formatIndianNumber(val, 0)} d`);
  return pdfText(formatCrores(val, 0));
}

export function formatIsoTimestamp(iso: string | null | undefined): string {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return pdfText(iso);
  const d = new Date(ms);
  return pdfText(
    d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }) + ' IST',
  );
}

export function formatShortDateOnly(iso: string | null | undefined): string {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return pdfText(iso);
  const d = new Date(ms);
  return pdfText(
    d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }),
  );
}

export function getDirectionStyle(
  dir: GuidanceRevisionDirection,
  metric: GuidanceMetric = 'sales',
): { label: string; rgb: [number, number, number] } {
  const lowerBetter = isLowerBetterMetric(metric);
  switch (dir) {
    case 'raised':
      return {
        label: '+ Raised',
        rgb: lowerBetter ? [185, 28, 28] : [4, 120, 87],
      };
    case 'lowered':
      return {
        label: '- Lowered',
        rgb: lowerBetter ? [4, 120, 87] : [185, 28, 28],
      };
    case 'narrowed':
      return { label: '<> Narrowed', rgb: [29, 78, 216] };
    case 'widened':
      return { label: '<> Widened', rgb: [180, 83, 9] };
    case 'reiterated':
      return { label: '-> Reiterated', rgb: [71, 85, 105] };
    default:
      return { label: '* Initial', rgb: [100, 116, 139] };
  }
}

export function getVerdictStyle(verdict: string): { label: string; rgb: [number, number, number] } {
  switch (verdict) {
    case 'beat':
      return { label: 'Beat', rgb: [4, 120, 87] };
    case 'in_range':
      return { label: 'In-Range', rgb: [29, 78, 216] };
    case 'missed':
      return { label: 'Missed', rgb: [185, 28, 28] };
    default:
      return { label: 'Forward', rgb: [71, 85, 105] };
  }
}

export function getOriginLabel(origin?: string): string {
  if (origin === 'manual') return 'Manual';
  if (origin === 'document') return 'Doc';
  return 'AI';
}
