import type { CompanyPeerData, FinancialTable } from '../types/financial.ts';
import { findRowByKeywords } from './valuation/tableHelpers.ts';
import { parsePeriodEndMs } from './valuation/timelineAndZoom.ts';

export type ShareholdingCategory = 'promoters' | 'fii' | 'dii' | 'institutional';

export interface ShareholdingQuarterPoint {
  periodLabel: string;
  periodDate: string;
  promoters: number | null;
  fii: number | null;
  dii: number | null;
  govt: number | null;
  public: number | null;
  others: number | null;
  institutional: number | null;
  shareholders: number | null;
}

export interface PeerShareholdingSummary {
  ticker: string;
  companyName: string;
  latestPeriodLabel: string | null;
  quarters: ShareholdingQuarterPoint[];
  latestPromoters: number | null;
  latestFii: number | null;
  latestDii: number | null;
  latestInstitutional: number | null;
  latestPublic: number | null;
  latestShareholders: number | null;
  promotersDelta1qPp: number | null;
  promotersDelta4qPp: number | null;
  fiiDelta1qPp: number | null;
  fiiDelta4qPp: number | null;
  diiDelta1qPp: number | null;
  diiDelta4qPp: number | null;
  instDelta1qPp: number | null;
  instDelta4qPp: number | null;
  hasData: boolean;
}

export interface ShareholdingPeerTimelineRow {
  periodLabel: string;
  periodDate: string;
  values: Record<string, number | null>;
}

export interface ShareholdingComparisonResult {
  summaries: PeerShareholdingSummary[];
  timelineLabels: string[];
  hasAnyData: boolean;
}

const ROUND2 = (n: number) => Math.round(n * 100) / 100;

export function getShareholdingCategoryLabel(cat: ShareholdingCategory): string {
  switch (cat) {
    case 'promoters':
      return 'Promoters %';
    case 'fii':
      return 'FIIs %';
    case 'dii':
      return 'DIIs %';
    case 'institutional':
      return 'FII + DII %';
  }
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

function roundDelta(latest: number | null, prev: number | null): number | null {
  if (latest === null || prev === null) return null;
  return ROUND2(latest - prev);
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

export function extractPeerShareholdingSummary(
  peer: CompanyPeerData,
  maxQuarters = 12,
): PeerShareholdingSummary {
  const table = peer.screener?.shareholdingQuarterly;
  const columns = Array.isArray(table?.columns) ? table.columns : [];

  const parsed: ShareholdingQuarterPoint[] = columns
    .map((label, idx) => {
      const promoters = getRowValueAt(table, ['promoters'], idx);
      const fii = getRowValueAt(table, ['fiis', 'fii'], idx);
      const dii = getRowValueAt(table, ['diis', 'dii'], idx);
      const govt = getRowValueAt(table, ['government', 'govt'], idx);
      const pub = getRowValueAt(table, ['public'], idx);
      const others = getRowValueAt(table, ['others'], idx);
      const shareholders = getRowValueAt(table, ['no. of shareholders', 'number of shareholders'], idx);
      const hasAnyPct =
        promoters !== null || fii !== null || dii !== null || govt !== null || pub !== null;
      if (!hasAnyPct) return null;

      const periodMs = parsePeriodEndMs(label);
      const instSum =
        fii !== null || dii !== null ? ROUND2((fii ?? 0) + (dii ?? 0)) : null;

      return {
        periodLabel: label,
        periodDate: periodMs !== null ? new Date(periodMs).toISOString().slice(0, 10) : label,
        promoters: promoters !== null ? ROUND2(promoters) : null,
        fii: fii !== null ? ROUND2(fii) : null,
        dii: dii !== null ? ROUND2(dii) : null,
        govt: govt !== null ? ROUND2(govt) : null,
        public: pub !== null ? ROUND2(pub) : null,
        others: others !== null ? ROUND2(others) : null,
        institutional: instSum,
        shareholders: shareholders !== null ? Math.round(shareholders) : null,
      };
    })
    .filter((pt): pt is ShareholdingQuarterPoint => pt !== null)
    .sort((a, b) => a.periodDate.localeCompare(b.periodDate));

  const trimmed = maxQuarters > 0 ? parsed.slice(-maxQuarters) : parsed;
  const last = trimmed.length > 0 ? trimmed[trimmed.length - 1] : null;
  const prev1q = trimmed.length >= 2 ? trimmed[trimmed.length - 2] : null;
  const prev4q = trimmed.length >= 5 ? trimmed[trimmed.length - 5] : null;

  return {
    ticker: peer.ticker,
    companyName: peer.companyName,
    latestPeriodLabel: last?.periodLabel ?? null,
    quarters: trimmed,
    latestPromoters: last?.promoters ?? null,
    latestFii: last?.fii ?? null,
    latestDii: last?.dii ?? null,
    latestInstitutional: last?.institutional ?? null,
    latestPublic: last?.public ?? null,
    latestShareholders: last?.shareholders ?? null,
    promotersDelta1qPp: roundDelta(last?.promoters ?? null, prev1q?.promoters ?? null),
    promotersDelta4qPp: roundDelta(last?.promoters ?? null, prev4q?.promoters ?? null),
    fiiDelta1qPp: roundDelta(last?.fii ?? null, prev1q?.fii ?? null),
    fiiDelta4qPp: roundDelta(last?.fii ?? null, prev4q?.fii ?? null),
    diiDelta1qPp: roundDelta(last?.dii ?? null, prev1q?.dii ?? null),
    diiDelta4qPp: roundDelta(last?.dii ?? null, prev4q?.dii ?? null),
    instDelta1qPp: roundDelta(last?.institutional ?? null, prev1q?.institutional ?? null),
    instDelta4qPp: roundDelta(last?.institutional ?? null, prev4q?.institutional ?? null),
    hasData: trimmed.length > 0,
  };
}

export function computeShareholdingComparison(
  peers: CompanyPeerData[],
  maxQuarters = 12,
): ShareholdingComparisonResult {
  const summaries = peers.map((peer) => extractPeerShareholdingSummary(peer, maxQuarters));
  const labelMap = new Map<string, string>();
  for (const s of summaries) {
    for (const q of s.quarters) {
      if (!labelMap.has(q.periodDate)) {
        labelMap.set(q.periodDate, q.periodLabel);
      }
    }
  }
  const sortedDates = Array.from(labelMap.keys()).sort().slice(-maxQuarters);
  return {
    summaries,
    timelineLabels: sortedDates.map((d) => labelMap.get(d) ?? d),
    hasAnyData: summaries.some((s) => s.hasData),
  };
}

export function buildPeerShareholdingTrendSeries(
  summaries: PeerShareholdingSummary[],
  category: ShareholdingCategory,
  maxQuarters = 12,
): Array<Record<string, string | number | null>> {
  const dateToLabel = new Map<string, string>();
  const valueByDateTicker = new Map<string, Map<string, number | null>>();

  for (const s of summaries) {
    for (const q of s.quarters) {
      if (!dateToLabel.has(q.periodDate)) {
        dateToLabel.set(q.periodDate, q.periodLabel);
      }
      let inner = valueByDateTicker.get(q.periodDate);
      if (!inner) {
        inner = new Map<string, number | null>();
        valueByDateTicker.set(q.periodDate, inner);
      }
      const val =
        category === 'promoters'
          ? q.promoters
          : category === 'fii'
            ? q.fii
            : category === 'dii'
              ? q.dii
              : q.institutional;
      inner.set(s.ticker, val);
    }
  }

  const dates = Array.from(dateToLabel.keys()).sort().slice(-maxQuarters);
  return dates.map((d) => {
    const row: Record<string, string | number | null> = {
      periodDate: d,
      periodLabel: dateToLabel.get(d) ?? d,
    };
    const inner = valueByDateTicker.get(d);
    for (const s of summaries) {
      row[s.ticker] = inner?.get(s.ticker) ?? null;
    }
    return row;
  });
}

export function generateShareholdingTrendCsv(
  summaries: PeerShareholdingSummary[],
  category: ShareholdingCategory,
): string {
  const header = [
    'Ticker',
    'Company',
    'Latest Quarter',
    'Focus Category',
    'Promoters %',
    'Promoters 1Q pp',
    'Promoters YoY pp',
    'FIIs %',
    'FIIs 1Q pp',
    'FIIs YoY pp',
    'DIIs %',
    'DIIs 1Q pp',
    'DIIs YoY pp',
    'FII+DII %',
    'FII+DII YoY pp',
    'Public %',
    'No. of Shareholders',
  ];
  const lines = [header.map(csvSafeCell).join(',')];
  const catLabel = getShareholdingCategoryLabel(category);
  for (const s of summaries) {
    lines.push(
      [
        s.ticker,
        s.companyName,
        s.latestPeriodLabel ?? '',
        catLabel,
        s.latestPromoters ?? '',
        s.promotersDelta1qPp ?? '',
        s.promotersDelta4qPp ?? '',
        s.latestFii ?? '',
        s.fiiDelta1qPp ?? '',
        s.fiiDelta4qPp ?? '',
        s.latestDii ?? '',
        s.diiDelta1qPp ?? '',
        s.diiDelta4qPp ?? '',
        s.latestInstitutional ?? '',
        s.instDelta4qPp ?? '',
        s.latestPublic ?? '',
        s.latestShareholders ?? '',
      ]
        .map(csvSafeCell)
        .join(','),
    );
  }
  return lines.join('\n');
}
