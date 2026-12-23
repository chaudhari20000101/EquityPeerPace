import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import { findRowByKeywords } from './valuation/tableHelpers.ts';
import { parsePeriodEndMs } from './valuation/timelineAndZoom.ts';

export type CapitalReturnMetric = 'roce' | 'roe';

export interface CapitalReturnYearPoint {
  periodLabel: string;
  yearKey: string;
  sortMs: number;
  roce: number | null;
  roe: number | null;
}

export interface PeerCapitalReturnSummary {
  ticker: string;
  companyName: string;
  latestPeriodLabel: string | null;
  years: CapitalReturnYearPoint[];
  latestRoce: number | null;
  latestRoe: number | null;
  roceDelta1yPp: number | null;
  roeDelta1yPp: number | null;
  roceAvg3y: number | null;
  roeAvg3y: number | null;
  roceAvg5y: number | null;
  roeAvg5y: number | null;
  spreadPp: number | null;
  hasData: boolean;
}

export interface CapitalReturnComparisonResult {
  summaries: PeerCapitalReturnSummary[];
  timelineLabels: string[];
  medianRoce: number | null;
  medianRoe: number | null;
  validRoceCount: number;
  validRoeCount: number;
  hasAnyData: boolean;
}

const ROUND1 = (n: number) => Math.round(n * 10) / 10;

export function getCapitalReturnMetricLabel(metric: CapitalReturnMetric): string {
  return metric === 'roce' ? 'ROCE %' : 'ROE %';
}

function getRowValueAt(
  table: FinancialTable,
  keywords: string[],
  idx: number,
): number | null {
  const row = findRowByKeywords(table, keywords);
  if (!row) return null;
  const val = row.values[idx];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function computeAverage(values: Array<number | null>, window: number): number | null {
  const recent = values.slice(-window).filter((v): v is number => v !== null && Number.isFinite(v));
  if (recent.length === 0) return null;
  const sum = recent.reduce((acc, v) => acc + v, 0);
  return ROUND1(sum / recent.length);
}

function computeMedian(values: Array<number | null>): number | null {
  const valid = values
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 === 1) return ROUND1(valid[mid]);
  return ROUND1((valid[mid - 1] + valid[mid]) / 2);
}

function roundDelta(latest: number | null, prev: number | null): number | null {
  if (latest === null || prev === null) return null;
  return ROUND1(latest - prev);
}

function csvSafeCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const guarded = needsFormulaGuard && !/^[+-]?\d+(\.\d+)?%?$/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

export function extractPeerCapitalReturnSummary(
  peer: CompanyPeerData,
  maxYears = 10,
): PeerCapitalReturnSummary {
  const ratiosTable = peer.screener?.ratios;
  const columns = Array.isArray(ratiosTable?.columns) ? ratiosTable.columns : [];

  const parsed: CapitalReturnYearPoint[] = columns
    .map((label, idx) => {
      const cleanLabel = label.trim();
      if (!cleanLabel || cleanLabel.toUpperCase() === 'TTM') return null;

      const sortMs = parsePeriodEndMs(cleanLabel);
      if (sortMs === null) return null;

      const roce = getRowValueAt(ratiosTable, ['roce %', 'roce'], idx);
      const roe = getRowValueAt(ratiosTable, ['roe %', 'roe'], idx);
      if (roce === null && roe === null) return null;

      const yearKey = new Date(sortMs).toISOString().slice(0, 7);
      return {
        periodLabel: cleanLabel,
        yearKey,
        sortMs,
        roce: roce !== null ? ROUND1(roce) : null,
        roe: roe !== null ? ROUND1(roe) : null,
      };
    })
    .filter((pt): pt is CapitalReturnYearPoint => pt !== null)
    .sort((a, b) => a.sortMs - b.sortMs);

  const trimmed = maxYears > 0 ? parsed.slice(-maxYears) : parsed;
  const last = trimmed.length > 0 ? trimmed[trimmed.length - 1] : null;
  const prev = trimmed.length >= 2 ? trimmed[trimmed.length - 2] : null;

  const topRoce =
    typeof peer.screener?.topRatios?.rocePct === 'number' &&
    Number.isFinite(peer.screener.topRatios.rocePct)
      ? ROUND1(peer.screener.topRatios.rocePct)
      : null;
  const topRoe =
    typeof peer.screener?.topRatios?.roePct === 'number' &&
    Number.isFinite(peer.screener.topRatios.roePct)
      ? ROUND1(peer.screener.topRatios.roePct)
      : null;

  const latestRoce = last?.roce ?? topRoce;
  const latestRoe = last?.roe ?? topRoe;
  const spreadPp =
    latestRoce !== null && latestRoe !== null ? ROUND1(latestRoce - latestRoe) : null;

  return {
    ticker: peer.ticker,
    companyName: peer.companyName,
    latestPeriodLabel: last?.periodLabel ?? (latestRoce !== null || latestRoe !== null ? 'Latest' : null),
    years: trimmed,
    latestRoce,
    latestRoe,
    roceDelta1yPp: roundDelta(last?.roce ?? null, prev?.roce ?? null),
    roeDelta1yPp: roundDelta(last?.roe ?? null, prev?.roe ?? null),
    roceAvg3y: computeAverage(trimmed.map((y) => y.roce), 3),
    roeAvg3y: computeAverage(trimmed.map((y) => y.roe), 3),
    roceAvg5y: computeAverage(trimmed.map((y) => y.roce), 5),
    roeAvg5y: computeAverage(trimmed.map((y) => y.roe), 5),
    spreadPp,
    hasData: trimmed.length > 0 || latestRoce !== null || latestRoe !== null,
  };
}

export function computeCapitalReturnComparison(
  peers: CompanyPeerData[],
  maxYears = 10,
): CapitalReturnComparisonResult {
  const summaries = peers.map((peer) => extractPeerCapitalReturnSummary(peer, maxYears));
  const labelMap = new Map<string, { label: string; sortMs: number }>();

  for (const s of summaries) {
    for (const y of s.years) {
      if (!labelMap.has(y.yearKey)) {
        labelMap.set(y.yearKey, { label: y.periodLabel, sortMs: y.sortMs });
      }
    }
  }

  const orderedEntries = Array.from(labelMap.entries())
    .sort((a, b) => a[1].sortMs - b[1].sortMs)
    .slice(-maxYears);

  const roceValues = summaries.map((s) => s.latestRoce);
  const roeValues = summaries.map((s) => s.latestRoe);

  return {
    summaries,
    timelineLabels: orderedEntries.map(([, meta]) => meta.label),
    medianRoce: computeMedian(roceValues),
    medianRoe: computeMedian(roeValues),
    validRoceCount: roceValues.filter((v): v is number => v !== null).length,
    validRoeCount: roeValues.filter((v): v is number => v !== null).length,
    hasAnyData: summaries.some((s) => s.hasData),
  };
}

export function buildCapitalReturnTrendSeries(
  summaries: PeerCapitalReturnSummary[],
  metric: CapitalReturnMetric,
  maxYears = 10,
): Array<Record<string, string | number | null>> {
  const keyToMeta = new Map<string, { label: string; sortMs: number }>();
  const valueByKeyTicker = new Map<string, Map<string, number | null>>();

  for (const s of summaries) {
    for (const y of s.years) {
      if (!keyToMeta.has(y.yearKey)) {
        keyToMeta.set(y.yearKey, { label: y.periodLabel, sortMs: y.sortMs });
      }
      let inner = valueByKeyTicker.get(y.yearKey);
      if (!inner) {
        inner = new Map<string, number | null>();
        valueByKeyTicker.set(y.yearKey, inner);
      }
      inner.set(s.ticker, metric === 'roce' ? y.roce : y.roe);
    }
  }

  const keys = Array.from(keyToMeta.entries())
    .sort((a, b) => a[1].sortMs - b[1].sortMs)
    .slice(-maxYears);

  return keys.map(([yearKey, meta]) => {
    const row: Record<string, string | number | null> = {
      yearKey,
      periodLabel: meta.label,
    };
    const inner = valueByKeyTicker.get(yearKey);
    for (const s of summaries) {
      row[s.ticker] = inner?.get(s.ticker) ?? null;
    }
    return row;
  });
}

export function generateCapitalReturnCsv(
  summaries: PeerCapitalReturnSummary[],
  metric: CapitalReturnMetric,
): string {
  const header = [
    'Ticker',
    'Company',
    'Latest Period',
    'Focus Metric',
    'Latest ROCE %',
    'ROCE 1Y pp',
    'ROCE 3Y Avg %',
    'ROCE 5Y Avg %',
    'Latest ROE %',
    'ROE 1Y pp',
    'ROE 3Y Avg %',
    'ROE 5Y Avg %',
    'ROCE - ROE Spread pp',
  ];
  const lines = [header.map(csvSafeCell).join(',')];
  const metricLabel = getCapitalReturnMetricLabel(metric);
  for (const s of summaries) {
    lines.push(
      [
        s.ticker,
        s.companyName,
        s.latestPeriodLabel ?? '',
        metricLabel,
        s.latestRoce ?? '',
        s.roceDelta1yPp ?? '',
        s.roceAvg3y ?? '',
        s.roceAvg5y ?? '',
        s.latestRoe ?? '',
        s.roeDelta1yPp ?? '',
        s.roeAvg3y ?? '',
        s.roeAvg5y ?? '',
        s.spreadPp ?? '',
      ]
        .map(csvSafeCell)
        .join(','),
    );
  }
  return lines.join('\n');
}
