import type { CheerioAPI, Cheerio } from 'cheerio';
import type { Element } from 'domhandler';
import type {
  FinancialRow,
  FinancialTable,
  ScreenerTopRatios,
} from '../../src/types/financial.ts';

const VALID_TICKER_RE = /^[A-Z0-9&-]{1,20}$/;

/**
 * Sanitizes and validates an Indian NSE/BSE stock symbol.
 * Returns normalized uppercase ticker or null if invalid.
 */
export function sanitizeTicker(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, '');
  if (!cleaned || !VALID_TICKER_RE.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Parses Screener.in formatted numbers (Indian/Western commas, %, Cr., Rs, +/-).
 */
export function parseScreenerNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/₹|Rs\.?|Cr\.?|%/gi, '')
    .replace(/,/g, '')
    .replace(/\u2212/g, '-') // unicode minus
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '--' || cleaned.toLowerCase() === 'n/a') {
    return null;
  }
  const match = cleaned.match(/^([+-]?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Converts a Screener period header (e.g. "Sep 2026", "Mar 2025") into its month-end UTC Date.
 * Returns null for "TTM" or non-date labels.
 */
export function parseScreenerPeriodToDate(label: string): Date | null {
  const trimmed = label.trim();
  if (!trimmed || trimmed.toUpperCase() === 'TTM') return null;

  const months: Record<string, number> = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11,
  };

  const match = trimmed.match(/^([A-Za-z]{3})\s+(\d{4})(?:\s*\([^)]*\))?$/);
  if (!match) return null;

  const monthIdx = months[match[1].toLowerCase()];
  const year = Number.parseInt(match[2], 10);
  if (monthIdx === undefined || !Number.isFinite(year)) return null;

  // Day 0 of next month is last day of monthIdx
  return new Date(Date.UTC(year, monthIdx + 1, 0));
}

function cleanRowLabel($: CheerioAPI, firstCell: Cheerio<Element>): string {
  const cloned = firstCell.clone();
  // Remove expandable '+' icons, tooltips, helper text, and nested schedule descriptions
  cloned.find('.blue-icon, .tooltip, .sub-text, .ink-600, small, .help, div').remove();
  const text = cloned
    .text()
    .replace(/\s+/g, ' ')
    .replace(/\s*\+\s*$/, '')
    .replace(/\s*-\s*$/, '')
    .trim();
  return text;
}

function isNestedOrExcludedRow(
  cls: string,
  label: string,
  trEl: Cheerio<Element>,
  sectionId: string,
): boolean {
  const lowerCls = cls.toLowerCase();
  const lowerLabel = label.toLowerCase();

  // Strictly exclude child drill-down schedules, nested sub-rows, and PDF download rows
  if (!label || lowerLabel === 'raw pdf' || lowerLabel === 'pdf') return true;
  if (trEl.attr('data-parent') || trEl.attr('data-child')) return true;
  if (/\b(child|nested|detail|hidden|sub-row)\b/.test(lowerCls)) return true;

  // Exclude Screener inline compact YoY growth sparkline rows from main 1st-level statement items
  if (/\bcompact\b/.test(lowerCls)) return true;

  // In Cash Flow, allow Screener's 1st-level summary rows ("Free Cash Flow", "CFO/EBITDA")
  // even when styled with class "sub", while excluding any other unrecognized sub-rows.
  if (
    sectionId === 'cash-flow' &&
    /\bsub\b/.test(lowerCls) &&
    lowerLabel !== 'free cash flow' &&
    lowerLabel !== 'cfo/ebitda' &&
    lowerLabel !== 'cfo / ebitda'
  ) {
    return true;
  }

  return false;
}

export function extractFirstLevelTable(
  $: CheerioAPI,
  tableEl: Cheerio<Element>,
  sectionId: string,
): FinancialTable {
  if (!tableEl.length) {
    return { columns: [], rows: [] };
  }

  const columns: string[] = [];
  tableEl.find('thead th').each((idx, th) => {
    if (idx === 0) return; // first header cell is blank row-label header
    const colText = $(th).text().replace(/\s+/g, ' ').trim();
    if (colText) columns.push(colText);
  });

  const rows: FinancialRow[] = [];
  tableEl.find('tbody > tr').each((_, tr) => {
    const trEl = $(tr);
    const cls = trEl.attr('class') || '';
    const cells = trEl.children('td');
    if (cells.length < 2) return;

    const label = cleanRowLabel($, cells.eq(0));
    if (isNestedOrExcludedRow(cls, label, trEl, sectionId)) return;

    const rawValues: string[] = [];
    const values: (number | null)[] = [];
    let percentHits = 0;

    for (let i = 1; i <= columns.length; i++) {
      const cellText = cells.eq(i).text().replace(/\s+/g, ' ').trim();
      rawValues.push(cellText);
      if (cellText.includes('%')) percentHits++;
      values.push(parseScreenerNumber(cellText));
    }

    const isPercent =
      label.includes('%') ||
      (percentHits > 0 && percentHits >= Math.ceil(columns.length / 3));

    rows.push({
      label,
      values,
      rawValues,
      isStrong: /\bstrong\b/i.test(cls),
      isPercent,
    });
  });

  return { columns, rows };
}

export function extractTopRatios($: CheerioAPI): ScreenerTopRatios {
  const ratios: ScreenerTopRatios = {
    marketCapCr: null,
    currentPrice: null,
    high52W: null,
    low52W: null,
    stockPE: null,
    bookValue: null,
    dividendYieldPct: null,
    rocePct: null,
    roePct: null,
    faceValue: null,
  };

  $('#top-ratios li').each((_, li) => {
    const name = $(li).find('.name').text().replace(/\s+/g, ' ').trim().toLowerCase();
    const valText = $(li).find('.value').text().replace(/\s+/g, ' ').trim();

    if (name.includes('market cap')) {
      ratios.marketCapCr = parseScreenerNumber(valText);
    } else if (name.includes('current price')) {
      ratios.currentPrice = parseScreenerNumber(valText);
    } else if (name.includes('high / low')) {
      const parts = valText.split('/');
      if (parts.length === 2) {
        ratios.high52W = parseScreenerNumber(parts[0]);
        ratios.low52W = parseScreenerNumber(parts[1]);
      }
    } else if (name.includes('stock p/e')) {
      ratios.stockPE = parseScreenerNumber(valText);
    } else if (name.includes('book value')) {
      ratios.bookValue = parseScreenerNumber(valText);
    } else if (name.includes('dividend yield')) {
      ratios.dividendYieldPct = parseScreenerNumber(valText);
    } else if (name === 'roce') {
      ratios.rocePct = parseScreenerNumber(valText);
    } else if (name === 'roe') {
      ratios.roePct = parseScreenerNumber(valText);
    } else if (name.includes('face value')) {
      ratios.faceValue = parseScreenerNumber(valText);
    }
  });

  return ratios;
}

export {
  detectScreenerHtmlMetadata,
  extractScreenerBasicIndustry,
  type DetectedScreenerHtmlMeta,
} from './screenerHtmlMeta.ts';
