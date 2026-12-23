import type { CompanyPeerData, FinancialTable } from '../../types/financial.ts';
import { parsePeriodEndMs } from './timelineAndZoom.ts';
import { findRowByKeywords } from './tableHelpers.ts';

/**
 * Extracts latest TTM (or latest FY) baseline figures from Screener Profit & Loss table.
 */
export function getLatestTtmBaseline(peer: CompanyPeerData): {
  sales: number | null;
  expenses: number | null;
  operatingProfit: number | null;
  opmPct: number | null;
  netProfit: number | null;
  eps: number | null;
  priorSales: number | null;
  priorNetProfit: number | null;
} {
  const pl = peer.screener.profitLoss;
  const cols = pl.columns;
  const ttmIdx = cols.findIndex((c) => c.trim().toUpperCase() === 'TTM');
  const latestIdx = ttmIdx >= 0 ? ttmIdx : cols.length - 1;
  const prevAnnualIdx =
    ttmIdx >= 0 ? Math.max(0, ttmIdx - 1) : Math.max(0, latestIdx - 1);
  const twoYearAgoIdx = Math.max(0, prevAnnualIdx - 1);

  const readVal = (keywords: string[], idx: number): number | null => {
    if (idx < 0 || idx >= cols.length) return null;
    const row = findRowByKeywords(pl, keywords);
    return row?.values[idx] ?? null;
  };

  let sales = readVal(['sales', 'revenue'], latestIdx);
  const expenses = readVal(['expenses'], latestIdx);
  let operatingProfit = readVal(['operating profit', 'financing profit'], latestIdx);
  let opmPct = readVal(['opm %', 'financing margin %'], latestIdx);
  let netProfit = readVal(['net profit'], latestIdx);
  let eps = readVal(['eps in rs', 'eps'], latestIdx);

  // Fallback to sum of last 4 quarters if TTM cell is blank
  if (sales === null && peer.screener.quarters.columns.length >= 4) {
    const qSalesRow = findRowByKeywords(peer.screener.quarters, ['sales', 'revenue']);
    if (qSalesRow) {
      const last4 = qSalesRow.values.slice(-4).filter((v): v is number => v !== null);
      if (last4.length === 4) sales = last4.reduce((a, b) => a + b, 0);
    }
  }
  if (operatingProfit === null && sales !== null && opmPct !== null) {
    operatingProfit = Math.round(((sales * opmPct) / 100) * 100) / 100;
  }
  if (opmPct === null && sales && operatingProfit !== null) {
    opmPct = Math.round((operatingProfit / sales) * 1000) / 10;
  }
  if (netProfit === null && peer.screener.quarters.columns.length >= 4) {
    const qNpRow = findRowByKeywords(peer.screener.quarters, ['net profit']);
    if (qNpRow) {
      const last4 = qNpRow.values.slice(-4).filter((v): v is number => v !== null);
      if (last4.length === 4) netProfit = last4.reduce((a, b) => a + b, 0);
    }
  }
  if (eps === null && peer.latestPrice && peer.screener.topRatios.stockPE) {
    eps = Math.round((peer.latestPrice / peer.screener.topRatios.stockPE) * 100) / 100;
  }

  const priorSales =
    readVal(['sales', 'revenue'], prevAnnualIdx) === sales
      ? readVal(['sales', 'revenue'], twoYearAgoIdx)
      : readVal(['sales', 'revenue'], prevAnnualIdx);

  const priorNetProfit =
    readVal(['net profit'], prevAnnualIdx) === netProfit
      ? readVal(['net profit'], twoYearAgoIdx)
      : readVal(['net profit'], prevAnnualIdx);

  return {
    sales,
    expenses,
    operatingProfit,
    opmPct,
    netProfit,
    eps,
    priorSales,
    priorNetProfit,
  };
}

/**
 * Returns true if the peer reports Screener banking/NBFC statements (Financing Profit / Deposits)
 * rather than corporate Operating Profit (EBITDA), where EV/EBITDA is structurally not applicable.
 */
export function isBankOrFinancePeer(peer: CompanyPeerData): boolean {
  const hasOperatingProfit =
    findRowByKeywords(peer.screener.quarters, ['operating profit']) !== null ||
    findRowByKeywords(peer.screener.profitLoss, ['operating profit']) !== null;
  if (hasOperatingProfit) return false;

  const hasFinancingSignals =
    findRowByKeywords(peer.screener.quarters, ['financing profit', 'financing margin']) !== null ||
    findRowByKeywords(peer.screener.profitLoss, ['financing profit', 'financing margin']) !== null ||
    findRowByKeywords(peer.screener.balanceSheet, ['deposits']) !== null;

  return hasFinancingSignals;
}

/**
 * Extracts latest reported Balance Sheet Borrowings (₹ Cr) across chronological columns.
 */
export function getLatestBorrowingsCr(peer: CompanyPeerData): number | null {
  const row = findRowByKeywords(peer.screener.balanceSheet, ['borrowings', 'borrowing']);
  if (!row) return null;
  const cols = peer.screener.balanceSheet.columns;
  let bestMs = -Infinity;
  let bestVal: number | null = null;
  for (let i = 0; i < cols.length; i++) {
    const val = row.values[i];
    if (typeof val !== 'number' || !Number.isFinite(val)) continue;
    const ms = parsePeriodEndMs(cols[i]);
    if (ms !== null) {
      if (ms >= bestMs) {
        bestMs = ms;
        bestVal = val;
      }
    } else if (bestVal === null) {
      bestVal = val;
    }
  }
  return bestVal;
}

export type { FinancialTable };
