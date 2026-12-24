import type {
  CompanyPeerData,
  FinancialRow,
  FinancialTable,
} from '../../types/financial.ts';
import { getLatestTtmBaseline } from '../valuation.ts';
import { findRowByKeywords } from '../valuation/tableHelpers.ts';
import { parsePeriodEndMs } from '../valuation/timelineAndZoom.ts';
import type { MarginTrendMetrics } from './radarMatrixTypes.ts';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function getWeightedQuarterWindowOpm(
  salesVals: number[],
  opVals: number[],
): number | null {
  const sumSales = salesVals.reduce((acc, v) => acc + v, 0);
  const sumOp = opVals.reduce((acc, v) => acc + v, 0);
  if (!Number.isFinite(sumSales) || Math.abs(sumSales) <= 1e-6) return null;
  return round1((sumOp / sumSales) * 100);
}

interface DatedTableColumn {
  colIdx: number;
  ms: number;
  label: string;
}

function extractDatedColumns(table: FinancialTable | undefined): DatedTableColumn[] {
  if (!table || !Array.isArray(table.columns)) return [];
  const cols: DatedTableColumn[] = [];
  for (let i = 0; i < table.columns.length; i++) {
    const raw = table.columns[i].trim();
    if (!raw || raw.toUpperCase() === 'TTM') continue;
    const ms = parsePeriodEndMs(raw);
    if (ms !== null) {
      cols.push({ colIdx: i, ms, label: raw });
    }
  }
  cols.sort((a, b) => a.ms - b.ms);
  return cols;
}

function readNumericRowAt(row: FinancialRow | null, colIdx: number): number | null {
  if (!row) return null;
  const val = row.values[colIdx];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

/**
 * Extracts latest Operating Margin (%) and YoY margin change in percentage points (pp).
 * Priority:
 * 1) Trailing 4 quarters vs prior 4 quarters weighted OPM (eliminates seasonality)
 * 2) Direct quarterly OPM % 4Q average vs prior 4Q average
 * 3) Annual Profit & Loss dated FY vs prior FY (or TTM vs latest annual FY)
 */
export function extractMarginTrendMetrics(peer: CompanyPeerData): MarginTrendMetrics {
  const baseline = getLatestTtmBaseline(peer);
  const baselineOpm =
    baseline.opmPct !== null && Number.isFinite(baseline.opmPct)
      ? round1(baseline.opmPct)
      : null;

  const qTable = peer.screener?.quarters;
  const datedQuarters = extractDatedColumns(qTable);

  if (qTable && datedQuarters.length >= 8) {
    const salesRow = findRowByKeywords(qTable, ['sales', 'revenue']);
    const opRow = findRowByKeywords(qTable, ['operating profit', 'financing profit']);
    const opmRow = findRowByKeywords(qTable, ['opm %', 'opm', 'financing margin %']);

    const recentCols = datedQuarters.slice(-4);
    const priorCols = datedQuarters.slice(-8, -4);

    if (salesRow && opRow) {
      const rSales = recentCols.map((c) => readNumericRowAt(salesRow, c.colIdx));
      const rOp = recentCols.map((c) => readNumericRowAt(opRow, c.colIdx));
      const pSales = priorCols.map((c) => readNumericRowAt(salesRow, c.colIdx));
      const pOp = priorCols.map((c) => readNumericRowAt(opRow, c.colIdx));

      const hasAllRecent =
        rSales.every((v): v is number => v !== null) &&
        rOp.every((v): v is number => v !== null);
      const hasAllPrior =
        pSales.every((v): v is number => v !== null) &&
        pOp.every((v): v is number => v !== null);

      if (hasAllRecent && hasAllPrior) {
        const recentOpm = getWeightedQuarterWindowOpm(rSales, rOp);
        const priorOpm = getWeightedQuarterWindowOpm(pSales, pOp);
        if (recentOpm !== null && priorOpm !== null) {
          return {
            ttmOpmPct: baselineOpm ?? recentOpm,
            priorOpmPct: priorOpm,
            opmDeltaYoYPp: round1(recentOpm - priorOpm),
            opmPeriodBasis: '4Q vs Prior 4Q',
          };
        }
      }
    }

    if (opmRow) {
      const recentOpms = recentCols
        .map((c) => readNumericRowAt(opmRow, c.colIdx))
        .filter((v): v is number => v !== null);
      const priorOpms = priorCols
        .map((c) => readNumericRowAt(opmRow, c.colIdx))
        .filter((v): v is number => v !== null);

      if (recentOpms.length === 4 && priorOpms.length === 4) {
        const recentAvg = round1(recentOpms.reduce((s, v) => s + v, 0) / 4);
        const priorAvg = round1(priorOpms.reduce((s, v) => s + v, 0) / 4);
        return {
          ttmOpmPct: baselineOpm ?? recentAvg,
          priorOpmPct: priorAvg,
          opmDeltaYoYPp: round1(recentAvg - priorAvg),
          opmPeriodBasis: '4Q avg vs Prior 4Q',
        };
      }
    }
  }

  const plTable = peer.screener?.profitLoss;
  if (plTable) {
    const datedAnnual = extractDatedColumns(plTable);
    const salesRow = findRowByKeywords(plTable, ['sales', 'revenue']);
    const opRow = findRowByKeywords(plTable, ['operating profit', 'financing profit']);
    const opmRow = findRowByKeywords(plTable, ['opm %', 'opm', 'financing margin %']);
    const ttmColIdx = plTable.columns.findIndex((c) => c.trim().toUpperCase() === 'TTM');

    const readAnnualOpm = (colIdx: number): number | null => {
      const direct = readNumericRowAt(opmRow, colIdx);
      if (direct !== null) return round1(direct);
      const s = readNumericRowAt(salesRow, colIdx);
      const op = readNumericRowAt(opRow, colIdx);
      if (s !== null && op !== null && Math.abs(s) > 1e-6) {
        return round1((op / s) * 100);
      }
      return null;
    };

    if (ttmColIdx >= 0 && datedAnnual.length >= 1) {
      const ttmOpm = baselineOpm ?? readAnnualOpm(ttmColIdx);
      const latestFy = datedAnnual[datedAnnual.length - 1];
      const latestFyOpm = readAnnualOpm(latestFy.colIdx);
      if (ttmOpm !== null && latestFyOpm !== null) {
        return {
          ttmOpmPct: ttmOpm,
          priorOpmPct: latestFyOpm,
          opmDeltaYoYPp: round1(ttmOpm - latestFyOpm),
          opmPeriodBasis: `TTM vs ${latestFy.label}`,
        };
      }
    }

    if (datedAnnual.length >= 2) {
      const currFy = datedAnnual[datedAnnual.length - 1];
      const prevFy = datedAnnual[datedAnnual.length - 2];
      const currOpm = readAnnualOpm(currFy.colIdx);
      const prevOpm = readAnnualOpm(prevFy.colIdx);
      if (currOpm !== null && prevOpm !== null) {
        return {
          ttmOpmPct: baselineOpm ?? currOpm,
          priorOpmPct: prevOpm,
          opmDeltaYoYPp: round1(currOpm - prevOpm),
          opmPeriodBasis: `${currFy.label} vs ${prevFy.label}`,
        };
      }
    }
  }

  return {
    ttmOpmPct: baselineOpm,
    priorOpmPct: null,
    opmDeltaYoYPp: null,
    opmPeriodBasis: baselineOpm !== null ? 'TTM only' : null,
  };
}
