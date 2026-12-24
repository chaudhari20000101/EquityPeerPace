import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import { getLatestTtmBaseline } from './valuation/peerBaselineHelpers.ts';
import { findRowByKeywords } from './valuation/tableHelpers.ts';
import { computeTrailingEvEbitda } from './valuation/valuationMultiples.ts';

function toFiniteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Extracts annual column indices (excluding TTM) in chronological order.
 */
function getAnnualColumnIndices(table: FinancialTable): number[] {
  const indices: number[] = [];
  for (let i = 0; i < table.columns.length; i += 1) {
    const label = table.columns[i]?.trim().toUpperCase() ?? '';
    if (!label || label === 'TTM') continue;
    indices.push(i);
  }
  return indices;
}

function hasTableShape(table: unknown): table is FinancialTable {
  return Boolean(
    table &&
      typeof table === 'object' &&
      Array.isArray((table as FinancialTable).columns) &&
      Array.isArray((table as FinancialTable).rows),
  );
}

/**
 * Computes annualized trailing CAGR (%) over `years` fiscal years from annual Profit & Loss columns.
 * Returns null if fewer than `years + 1` annual periods exist or start/end values are non-positive.
 */
export function computeTrailingAnnualCagrPct(
  table: FinancialTable,
  rowKeywords: string[],
  years = 3,
): number | null {
  if (!hasTableShape(table) || table.columns.length === 0 || years <= 0) return null;
  const row = findRowByKeywords(table, rowKeywords);
  if (!row) return null;

  const annualIndices = getAnnualColumnIndices(table);
  if (annualIndices.length < years + 1) return null;

  const endIdx = annualIndices[annualIndices.length - 1];
  const startIdx = annualIndices[annualIndices.length - 1 - years];
  const endVal = toFiniteOrNull(row.values[endIdx]);
  const startVal = toFiniteOrNull(row.values[startIdx]);
  if (endVal === null || startVal === null || endVal <= 0 || startVal <= 0) {
    return null;
  }

  const cagr = (Math.pow(endVal / startVal, 1 / years) - 1) * 100;
  if (!Number.isFinite(cagr) || Math.abs(cagr) > 500) return null;
  return round1(cagr);
}

export interface ScreenerExtendedMetrics {
  opmPct: number | null;
  evToEbitda: number | null;
  dividendYieldPct: number | null;
  salesCagr3Y: number | null;
  patCagr3Y: number | null;
}

export function extractScreenerExtendedMetrics(peer: CompanyPeerData): ScreenerExtendedMetrics {
  const pl = peer.screener?.profitLoss;
  const quarters = peer.screener?.quarters;
  const balanceSheet = peer.screener?.balanceSheet;
  const hasCoreTables = hasTableShape(pl) && hasTableShape(quarters);
  const rawOpm = hasCoreTables ? toFiniteOrNull(getLatestTtmBaseline(peer).opmPct) : null;
  const rawDiv = toFiniteOrNull(peer.screener?.topRatios?.dividendYieldPct);
  const evEbitda =
    hasCoreTables && hasTableShape(balanceSheet) ? computeTrailingEvEbitda(peer) : null;

  return {
    opmPct: rawOpm !== null ? round1(rawOpm) : null,
    evToEbitda: evEbitda !== null ? round1(evEbitda) : null,
    dividendYieldPct: rawDiv !== null ? Math.round(rawDiv * 100) / 100 : null,
    salesCagr3Y: hasTableShape(pl) ? computeTrailingAnnualCagrPct(pl, ['sales', 'revenue'], 3) : null,
    patCagr3Y: hasTableShape(pl) ? computeTrailingAnnualCagrPct(pl, ['net profit'], 3) : null,
  };
}

export interface ScreenerFilterThresholds {
  industry: string;
  minRoce: number | null;
  minRoe: number | null;
  maxPe: number | null;
  minMcapCr: number | null;
  minOpm: number | null;
  maxEvEbitda: number | null;
  minDivYield: number | null;
  minSalesCagr3Y: number | null;
}

export function normalizeFilterThresholds(custom?: {
  industry?: string;
  minRoce?: number | null;
  minRoe?: number | null;
  maxPe?: number | null;
  minMcapCr?: number | null;
  minOpm?: number | null;
  maxEvEbitda?: number | null;
  minDivYield?: number | null;
  minSalesCagr3Y?: number | null;
}): ScreenerFilterThresholds {
  return {
    industry: custom?.industry?.trim() || '',
    minRoce: toFiniteOrNull(custom?.minRoce),
    minRoe: toFiniteOrNull(custom?.minRoe),
    maxPe: toFiniteOrNull(custom?.maxPe),
    minMcapCr: toFiniteOrNull(custom?.minMcapCr),
    minOpm: toFiniteOrNull(custom?.minOpm),
    maxEvEbitda: toFiniteOrNull(custom?.maxEvEbitda),
    minDivYield: toFiniteOrNull(custom?.minDivYield),
    minSalesCagr3Y: toFiniteOrNull(custom?.minSalesCagr3Y),
  };
}

export function countFilterThresholds(t: ScreenerFilterThresholds): number {
  let count = 0;
  if (t.industry) count += 1;
  if (t.minRoce !== null) count += 1;
  if (t.minRoe !== null) count += 1;
  if (t.maxPe !== null) count += 1;
  if (t.minMcapCr !== null) count += 1;
  if (t.minOpm !== null) count += 1;
  if (t.maxEvEbitda !== null) count += 1;
  if (t.minDivYield !== null) count += 1;
  if (t.minSalesCagr3Y !== null) count += 1;
  return count;
}

export function matchesScreenerThresholds(
  row: {
    industry: string | null;
    rocePct: number | null;
    roePct: number | null;
    stockPE: number | null;
    marketCapCr: number | null;
    opmPct: number | null;
    evToEbitda: number | null;
    dividendYieldPct: number | null;
    salesCagr3Y: number | null;
  },
  t: ScreenerFilterThresholds,
): boolean {
  if (t.industry && row.industry !== t.industry) return false;
  if (t.minRoce !== null && (row.rocePct === null || row.rocePct < t.minRoce)) return false;
  if (t.minRoe !== null && (row.roePct === null || row.roePct < t.minRoe)) return false;
  if (t.maxPe !== null && (row.stockPE === null || row.stockPE <= 0 || row.stockPE > t.maxPe)) {
    return false;
  }
  if (t.minMcapCr !== null && (row.marketCapCr === null || row.marketCapCr < t.minMcapCr)) {
    return false;
  }
  if (t.minOpm !== null && (row.opmPct === null || row.opmPct < t.minOpm)) return false;
  if (
    t.maxEvEbitda !== null &&
    (row.evToEbitda === null || row.evToEbitda <= 0 || row.evToEbitda > t.maxEvEbitda)
  ) {
    return false;
  }
  if (
    t.minDivYield !== null &&
    (row.dividendYieldPct === null || row.dividendYieldPct < t.minDivYield)
  ) {
    return false;
  }
  if (
    t.minSalesCagr3Y !== null &&
    (row.salesCagr3Y === null || row.salesCagr3Y < t.minSalesCagr3Y)
  ) {
    return false;
  }
  return true;
}
