import type { CompanyPeerData } from '../types/financial.ts';
import { computeValuationSeriesForPeer } from './valuation.ts';

export type RelativeRatioMetric =
  | 'val_q_pe'
  | 'val_q_ev_ebitda'
  | 'val_q_pb'
  | 'val_q_mcap_sales';

export type RelativeLookback = '1y' | '3y' | '5y' | 'all';

export interface RelativeRatioPoint {
  dateMs: number;
  dateLabel: string;
  periodLabel: string;
  ratio: number;
  multipleA: number;
  multipleB: number;
  pctVsMedian: number | null;
}

export interface RelativeRatioStats {
  current: number;
  median: number;
  mean: number;
  stdDev: number;
  upper1Sd: number;
  lower1Sd: number;
  min: number;
  max: number;
  zScore: number | null;
  pctVsMedian: number | null;
  sampleCount: number;
  currentDateLabel: string;
  currentMultipleA: number;
  currentMultipleB: number;
}

export interface RelativeRatioResult {
  metric: RelativeRatioMetric;
  metricLabel: string;
  tickerA: string;
  tickerB: string;
  points: RelativeRatioPoint[];
  stats: RelativeRatioStats | null;
  unavailableReason: string | null;
}

export const RELATIVE_RATIO_METRIC_OPTIONS: ReadonlyArray<{
  value: RelativeRatioMetric;
  label: string;
  shortLabel: string;
}> = [
  { value: 'val_q_pe', label: 'P/E Ratio (A ÷ B)', shortLabel: 'P/E' },
  { value: 'val_q_ev_ebitda', label: 'EV/EBITDA Ratio (A ÷ B)', shortLabel: 'EV/EBITDA' },
  { value: 'val_q_pb', label: 'P/B Ratio (A ÷ B)', shortLabel: 'P/B' },
  { value: 'val_q_mcap_sales', label: 'MCap/Sales Ratio (A ÷ B)', shortLabel: 'MCap/Sales' },
] as const;

export const RELATIVE_LOOKBACK_OPTIONS: ReadonlyArray<{
  value: RelativeLookback;
  label: string;
}> = [
  { value: '1y', label: '1Y' },
  { value: '3y', label: '3Y' },
  { value: '5y', label: '5Y' },
  { value: 'all', label: 'All' },
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ALIGN_GAP_MS = 100 * DAY_MS;

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function formatDateIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function lookbackWindowMs(lookback: RelativeLookback): number | null {
  switch (lookback) {
    case '1y':
      return 365 * DAY_MS;
    case '3y':
      return 3 * 365 * DAY_MS;
    case '5y':
      return 5 * 365 * DAY_MS;
    case 'all':
      return null;
  }
}

export function getRelativeMetricShortLabel(metric: RelativeRatioMetric): string {
  return (
    RELATIVE_RATIO_METRIC_OPTIONS.find((opt) => opt.value === metric)?.shortLabel ?? 'Multiple'
  );
}

export function computeRelativeValuationSeries(
  peerA: CompanyPeerData,
  peerB: CompanyPeerData,
  metric: RelativeRatioMetric,
  reportingLagDays = 45,
  lookback: RelativeLookback = '5y',
): RelativeRatioResult {
  const metricLabel = getRelativeMetricShortLabel(metric);
  if (peerA.ticker === peerB.ticker) {
    return {
      metric,
      metricLabel,
      tickerA: peerA.ticker,
      tickerB: peerB.ticker,
      points: [],
      stats: null,
      unavailableReason: 'Select two different stocks to compare relative valuation multiples.',
    };
  }

  const seriesA = computeValuationSeriesForPeer(peerA, metric, reportingLagDays).filter(
    (p) => Number.isFinite(p.value) && p.value > 0,
  );
  const seriesB = computeValuationSeriesForPeer(peerB, metric, reportingLagDays).filter(
    (p) => Number.isFinite(p.value) && p.value > 0,
  );

  if (seriesA.length === 0 || seriesB.length === 0) {
    const missing =
      seriesA.length === 0 && seriesB.length === 0
        ? `${peerA.ticker} and ${peerB.ticker}`
        : seriesA.length === 0
          ? peerA.ticker
          : peerB.ticker;
    return {
      metric,
      metricLabel,
      tickerA: peerA.ticker,
      tickerB: peerB.ticker,
      points: [],
      stats: null,
      unavailableReason:
        metric === 'val_q_ev_ebitda'
          ? `Insufficient ${metricLabel} history for ${missing} (banks/NBFCs or missing positive EBITDA are excluded).`
          : `Insufficient historical ${metricLabel} data for ${missing}.`,
    };
  }

  // Align each dated point of A to the nearest dated point of B within MAX_ALIGN_GAP_MS
  const aligned: Array<{
    dateMs: number;
    dateLabel: string;
    periodLabel: string;
    ratio: number;
    multipleA: number;
    multipleB: number;
  }> = [];

  for (const ptA of seriesA) {
    let bestB = seriesB[0];
    let bestGap = Math.abs(ptA.effectiveMs - bestB.effectiveMs);
    for (let i = 1; i < seriesB.length; i++) {
      const gap = Math.abs(ptA.effectiveMs - seriesB[i].effectiveMs);
      if (gap < bestGap) {
        bestGap = gap;
        bestB = seriesB[i];
      }
    }
    if (bestGap > MAX_ALIGN_GAP_MS || bestB.value <= 0) continue;
    const ratio = ptA.value / bestB.value;
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 50) continue;
    aligned.push({
      dateMs: ptA.effectiveMs,
      dateLabel: formatDateIso(ptA.effectiveMs),
      periodLabel: ptA.periodLabel,
      ratio: round3(ratio),
      multipleA: round2(ptA.value),
      multipleB: round2(bestB.value),
    });
  }

  if (aligned.length === 0) {
    return {
      metric,
      metricLabel,
      tickerA: peerA.ticker,
      tickerB: peerB.ticker,
      points: [],
      stats: null,
      unavailableReason: `No overlapping ${metricLabel} reporting dates found between ${peerA.ticker} and ${peerB.ticker}.`,
    };
  }

  aligned.sort((a, b) => a.dateMs - b.dateMs);

  const windowMs = lookbackWindowMs(lookback);
  const maxDateMs = aligned[aligned.length - 1].dateMs;
  const filtered =
    windowMs !== null
      ? aligned.filter((pt) => pt.dateMs >= maxDateMs - windowMs)
      : aligned;

  const activePoints = filtered.length >= 2 ? filtered : aligned;
  const ratios = activePoints.map((p) => p.ratio);
  const median = computeMedian(ratios);
  const mean = ratios.reduce((acc, v) => acc + v, 0) / ratios.length;
  const variance =
    ratios.length > 1
      ? ratios.reduce((acc, v) => acc + (v - mean) ** 2, 0) / ratios.length
      : 0;
  const stdDev = Math.sqrt(variance);
  const upper1Sd = Math.max(0, mean + stdDev);
  const lower1Sd = Math.max(0, mean - stdDev);
  const min = Math.min(...ratios);
  const max = Math.max(...ratios);
  const latest = activePoints[activePoints.length - 1];
  const zScore = stdDev > 1e-6 ? (latest.ratio - mean) / stdDev : null;
  const pctVsMedian = median > 1e-6 ? ((latest.ratio - median) / median) * 100 : null;

  const points: RelativeRatioPoint[] = activePoints.map((p) => ({
    ...p,
    pctVsMedian: median > 1e-6 ? round2(((p.ratio - median) / median) * 100) : null,
  }));

  return {
    metric,
    metricLabel,
    tickerA: peerA.ticker,
    tickerB: peerB.ticker,
    points,
    stats: {
      current: round3(latest.ratio),
      median: round3(median),
      mean: round3(mean),
      stdDev: round3(stdDev),
      upper1Sd: round3(upper1Sd),
      lower1Sd: round3(lower1Sd),
      min: round3(min),
      max: round3(max),
      zScore: zScore !== null ? round2(zScore) : null,
      pctVsMedian: pctVsMedian !== null ? round2(pctVsMedian) : null,
      sampleCount: activePoints.length,
      currentDateLabel: latest.periodLabel || latest.dateLabel,
      currentMultipleA: latest.multipleA,
      currentMultipleB: latest.multipleB,
    },
    unavailableReason: null,
  };
}

export function generateRelativeRatioCsv(result: RelativeRatioResult): string {
  const header = [
    'Date',
    'Period',
    `${result.tickerA} ${result.metricLabel}`,
    `${result.tickerB} ${result.metricLabel}`,
    `Relative Ratio (${result.tickerA}/${result.tickerB})`,
    '% vs Period Median',
  ];
  const lines = [header.join(',')];
  for (const pt of result.points) {
    lines.push(
      [
        pt.dateLabel,
        `"${pt.periodLabel.replace(/"/g, '""')}"`,
        pt.multipleA.toFixed(2),
        pt.multipleB.toFixed(2),
        pt.ratio.toFixed(3),
        pt.pctVsMedian !== null ? `${pt.pctVsMedian.toFixed(1)}%` : '',
      ].join(','),
    );
  }
  return lines.join('\n');
}
