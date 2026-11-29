import type { CompanyPeerData } from '../types/financial.ts';

export type CorrelationWindow = '1Y' | '3Y' | '5Y' | 'ALL';
export type CorrelationOrderMode = 'basket' | 'clustered' | 'avg_corr';

export const CORRELATION_WINDOWS: ReadonlyArray<{
  key: CorrelationWindow;
  label: string;
  days: number | null;
}> = [
  { key: '1Y', label: '1Y', days: 365 },
  { key: '3Y', label: '3Y', days: 365 * 3 },
  { key: '5Y', label: '5Y', days: 365 * 5 },
  { key: 'ALL', label: 'All', days: null },
];

export const CORRELATION_ORDER_MODES: ReadonlyArray<{
  key: CorrelationOrderMode;
  label: string;
}> = [
  { key: 'basket', label: 'Basket' },
  { key: 'clustered', label: 'Clustered' },
  { key: 'avg_corr', label: 'Avg r' },
];

export const MIN_CORRELATION_OVERLAP_WEEKS = 4;

export interface CorrelationPairInsight {
  tickerA: string;
  tickerB: string;
  correlation: number;
  overlapWeeks: number;
}

export interface CorrelationCellData {
  rowTicker: string;
  colTicker: string;
  isDiagonal: boolean;
  correlation: number | null;
  overlapWeeks: number;
}

export interface PriceCorrelationMatrixResult {
  window: CorrelationWindow;
  tickers: string[];
  /** Lookup by [rowTicker][colTicker] */
  cellsByTicker: Record<string, Record<string, CorrelationCellData>>;
  /** Flat matrix rows aligned with `tickers` */
  rows: CorrelationCellData[][];
  validPairCount: number;
  totalPairCount: number;
  avgCorrelation: number | null;
  strongestPair: CorrelationPairInsight | null;
  weakestPair: CorrelationPairInsight | null;
  hasAnyCorrelation: boolean;
  dateRange: { start: string; end: string } | null;
}

export type CorrelationBand =
  | 'diagonal'
  | 'strong_pos'
  | 'mod_pos'
  | 'mild_pos'
  | 'neutral'
  | 'mild_neg'
  | 'mod_neg'
  | 'strong_neg'
  | 'missing';

export interface CorrelationCellStyle {
  band: CorrelationBand;
  strengthLabel: string;
  className: string;
}

export const CORRELATION_LEGEND_STEPS: ReadonlyArray<{
  band: Exclude<CorrelationBand, 'diagonal' | 'missing'>;
  label: string;
  range: string;
  swatchClassName: string;
}> = [
  {
    band: 'strong_neg',
    label: '-1.0',
    range: '≤ -0.70 (Strong inverse)',
    swatchClassName:
      'bg-rose-200 border-rose-400 dark:bg-rose-800/75 dark:border-rose-600',
  },
  {
    band: 'mod_neg',
    label: '-0.5',
    range: '-0.69 to -0.35 (Moderate inverse)',
    swatchClassName:
      'bg-rose-100 border-rose-300 dark:bg-rose-900/55 dark:border-rose-700',
  },
  {
    band: 'mild_neg',
    label: '-0.2',
    range: '-0.34 to -0.15 (Mild inverse)',
    swatchClassName:
      'bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:border-rose-800',
  },
  {
    band: 'neutral',
    label: '0.0',
    range: '-0.14 to +0.14 (Uncorrelated)',
    swatchClassName:
      'bg-slate-100 border-slate-300 dark:bg-slate-800 dark:border-slate-600',
  },
  {
    band: 'mild_pos',
    label: '+0.2',
    range: '+0.15 to +0.34 (Mild positive)',
    swatchClassName:
      'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-800',
  },
  {
    band: 'mod_pos',
    label: '+0.5',
    range: '+0.35 to +0.69 (Moderate positive)',
    swatchClassName:
      'bg-emerald-100 border-emerald-300 dark:bg-emerald-900/55 dark:border-emerald-700',
  },
  {
    band: 'strong_pos',
    label: '+1.0',
    range: '≥ +0.70 (Strong positive)',
    swatchClassName:
      'bg-emerald-200 border-emerald-400 dark:bg-emerald-800/75 dark:border-emerald-600',
  },
];

const MS_PER_DAY = 86_400_000;

/**
 * Anchors any UTC timestamp to the Monday of its calendar week (`YYYY-MM-DD`)
 * so weekly closes from different feeds (Yahoo / Moneycontrol / Groww) align cleanly.
 */
export function toIsoWeekMondayKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMonday)
  );
  const y = monday.getUTCFullYear();
  const m = String(monday.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(monday.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function resolvePointTimestamp(point: { date: string; timestamp?: number }): number | null {
  if (typeof point.timestamp === 'number' && Number.isFinite(point.timestamp)) {
    return point.timestamp;
  }
  const parsed = Date.parse(point.date);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Extracts weekly percentage returns keyed by Monday week key for a peer,
 * optionally constrained to timestamps >= minTimestampMs.
 */
function extractWeeklyReturnMap(
  peer: CompanyPeerData,
  minTimestampMs: number | null
): { returns: Map<string, number>; count: number } {
  const points = (peer.weeklyPrices ?? [])
    .map((pt) => {
      const ts = resolvePointTimestamp(pt);
      return ts !== null && typeof pt.close === 'number' && Number.isFinite(pt.close) && pt.close > 0
        ? { ts, close: pt.close }
        : null;
    })
    .filter((p): p is { ts: number; close: number } => p !== null)
    .sort((a, b) => a.ts - b.ts);

  // Deduplicate by ISO week Monday (keep latest close within each week)
  const weeklyCloses: Array<{ weekKey: string; ts: number; close: number }> = [];
  for (const pt of points) {
    const weekKey = toIsoWeekMondayKey(pt.ts);
    const prev = weeklyCloses[weeklyCloses.length - 1];
    if (prev && prev.weekKey === weekKey) {
      prev.ts = pt.ts;
      prev.close = pt.close;
    } else {
      weeklyCloses.push({ weekKey, ts: pt.ts, close: pt.close });
    }
  }

  const returns = new Map<string, number>();
  for (let i = 1; i < weeklyCloses.length; i++) {
    const curr = weeklyCloses[i];
    const prev = weeklyCloses[i - 1];
    if (minTimestampMs !== null && curr.ts < minTimestampMs) continue;
    if (prev.close > 0) {
      const ret = (curr.close - prev.close) / prev.close;
      if (Number.isFinite(ret)) {
        returns.set(curr.weekKey, ret);
      }
    }
  }

  return { returns, count: returns.size };
}

/**
 * Computes exact Pearson correlation coefficient for two aligned numeric arrays.
 * Returns null if fewer than MIN_CORRELATION_OVERLAP_WEEKS points or zero variance.
 */
export function computePearsonCorrelation(xs: readonly number[], ys: readonly number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < MIN_CORRELATION_OVERLAP_WEEKS) return null;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }

  if (varX < 1e-15 || varY < 1e-15) return null;

  const r = cov / Math.sqrt(varX * varY);
  if (!Number.isFinite(r)) return null;
  const clamped = Math.max(-1, Math.min(1, r));
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Computes an N x N symmetric Pearson correlation matrix of weekly price returns
 * across the selected peer basket for the given lookback window.
 */
export function computePriceCorrelationMatrix(
  peers: ReadonlyArray<CompanyPeerData>,
  window: CorrelationWindow = '1Y'
): PriceCorrelationMatrixResult {
  const tickers = peers.map((p) => p.ticker);
  const totalPairCount = (peers.length * (peers.length - 1)) / 2;

  // Determine anchor timestamp (latest price date across active basket)
  let maxTs: number | null = null;
  for (const peer of peers) {
    for (const pt of peer.weeklyPrices ?? []) {
      const ts = resolvePointTimestamp(pt);
      if (ts !== null && (maxTs === null || ts > maxTs)) {
        maxTs = ts;
      }
    }
  }

  const windowSpec = CORRELATION_WINDOWS.find((w) => w.key === window);
  const minTimestampMs =
    maxTs !== null && windowSpec?.days != null ? maxTs - windowSpec.days * MS_PER_DAY : null;

  const returnMapByTicker: Record<string, Map<string, number>> = {};
  let minWeekKey: string | null = null;
  let maxWeekKey: string | null = null;

  for (const peer of peers) {
    const { returns } = extractWeeklyReturnMap(peer, minTimestampMs);
    returnMapByTicker[peer.ticker] = returns;
    for (const wk of returns.keys()) {
      if (minWeekKey === null || wk < minWeekKey) minWeekKey = wk;
      if (maxWeekKey === null || wk > maxWeekKey) maxWeekKey = wk;
    }
  }

  const cellsByTicker: Record<string, Record<string, CorrelationCellData>> = {};
  for (const t of tickers) {
    cellsByTicker[t] = {};
  }

  let validPairSum = 0;
  let validPairCount = 0;
  let strongestPair: CorrelationPairInsight | null = null;
  let weakestPair: CorrelationPairInsight | null = null;

  for (let i = 0; i < tickers.length; i++) {
    const tA = tickers[i];
    const mapA = returnMapByTicker[tA];

    // Diagonal cell
    cellsByTicker[tA][tA] = {
      rowTicker: tA,
      colTicker: tA,
      isDiagonal: true,
      correlation: mapA.size >= MIN_CORRELATION_OVERLAP_WEEKS ? 1 : null,
      overlapWeeks: mapA.size,
    };

    for (let j = i + 1; j < tickers.length; j++) {
      const tB = tickers[j];
      const mapB = returnMapByTicker[tB];

      const xs: number[] = [];
      const ys: number[] = [];
      for (const [wk, retA] of mapA.entries()) {
        const retB = mapB.get(wk);
        if (retB !== undefined) {
          xs.push(retA);
          ys.push(retB);
        }
      }

      const overlapWeeks = xs.length;
      const r = computePearsonCorrelation(xs, ys);

      cellsByTicker[tA][tB] = {
        rowTicker: tA,
        colTicker: tB,
        isDiagonal: false,
        correlation: r,
        overlapWeeks,
      };
      cellsByTicker[tB][tA] = {
        rowTicker: tB,
        colTicker: tA,
        isDiagonal: false,
        correlation: r,
        overlapWeeks,
      };

      if (r !== null) {
        validPairSum += r;
        validPairCount++;
        const insight: CorrelationPairInsight = {
          tickerA: tA,
          tickerB: tB,
          correlation: r,
          overlapWeeks,
        };
        if (strongestPair === null || r > strongestPair.correlation) {
          strongestPair = insight;
        }
        if (weakestPair === null || r < weakestPair.correlation) {
          weakestPair = insight;
        }
      }
    }
  }

  const rows: CorrelationCellData[][] = tickers.map((rowT) =>
    tickers.map((colT) => cellsByTicker[rowT][colT])
  );

  const avgCorrelation =
    validPairCount > 0 ? Math.round((validPairSum / validPairCount) * 1000) / 1000 : null;

  return {
    window,
    tickers,
    cellsByTicker,
    rows,
    validPairCount,
    totalPairCount,
    avgCorrelation,
    strongestPair,
    weakestPair,
    hasAnyCorrelation: validPairCount > 0,
    dateRange: minWeekKey && maxWeekKey ? { start: minWeekKey, end: maxWeekKey } : null,
  };
}

export function getCorrelationCellStyle(
  correlation: number | null,
  isDiagonal: boolean
): CorrelationCellStyle {
  if (isDiagonal) {
    return {
      band: 'diagonal',
      strengthLabel: 'Self',
      className:
        'bg-slate-100/90 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 font-medium',
    };
  }
  if (correlation === null || !Number.isFinite(correlation)) {
    return {
      band: 'missing',
      strengthLabel: 'Insufficient overlap',
      className: 'bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-600',
    };
  }
  if (correlation >= 0.7) {
    return {
      band: 'strong_pos',
      strengthLabel: 'Strong positive',
      className:
        'bg-emerald-200/90 dark:bg-emerald-800/65 text-emerald-950 dark:text-emerald-50 font-semibold',
    };
  }
  if (correlation >= 0.35) {
    return {
      band: 'mod_pos',
      strengthLabel: 'Moderate positive',
      className:
        'bg-emerald-100/85 dark:bg-emerald-900/45 text-emerald-950 dark:text-emerald-100',
    };
  }
  if (correlation >= 0.15) {
    return {
      band: 'mild_pos',
      strengthLabel: 'Mild positive',
      className:
        'bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200',
    };
  }
  if (correlation > -0.15) {
    return {
      band: 'neutral',
      strengthLabel: 'Uncorrelated',
      className: 'bg-slate-50 dark:bg-slate-800/45 text-slate-700 dark:text-slate-300',
    };
  }
  if (correlation > -0.35) {
    return {
      band: 'mild_neg',
      strengthLabel: 'Mild inverse',
      className:
        'bg-rose-50/90 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200',
    };
  }
  if (correlation > -0.7) {
    return {
      band: 'mod_neg',
      strengthLabel: 'Moderate inverse',
      className:
        'bg-rose-100/85 dark:bg-rose-900/45 text-rose-950 dark:text-rose-100',
    };
  }
  return {
    band: 'strong_neg',
    strengthLabel: 'Strong inverse',
    className:
      'bg-rose-200/90 dark:bg-rose-800/65 text-rose-950 dark:text-rose-50 font-semibold',
  };
}

export function formatCorrelationValue(r: number | null, isDiagonal = false): string {
  if (isDiagonal) return '1.00';
  if (r === null || !Number.isFinite(r)) return '—';
  const sign = r > 0 ? '+' : '';
  return `${sign}${r.toFixed(2)}`;
}

/**
 * Computes ticker row/column ordering for the D3 Correlation Matrix:
 * - 'basket': preserves active basket order
 * - 'avg_corr': descending by mean off-diagonal correlation (sector leaders first, diversifiers last)
 * - 'clustered': greedy nearest-neighbor seriation so strongly correlated stocks cluster adjacent along the diagonal
 */
export function computeCorrelationTickerOrder(
  matrix: PriceCorrelationMatrixResult,
  mode: CorrelationOrderMode
): string[] {
  const tickers = [...matrix.tickers];
  if (mode === 'basket' || tickers.length <= 2) {
    return tickers;
  }

  const avgCorrByTicker = new Map<string, number>();
  for (const t of tickers) {
    let sum = 0;
    let count = 0;
    for (const other of tickers) {
      if (other === t) continue;
      const r = matrix.cellsByTicker[t]?.[other]?.correlation;
      if (typeof r === 'number' && Number.isFinite(r)) {
        sum += r;
        count++;
      }
    }
    avgCorrByTicker.set(t, count > 0 ? sum / count : -2);
  }

  if (mode === 'avg_corr') {
    return tickers.sort((a, b) => {
      const diff = (avgCorrByTicker.get(b) ?? -2) - (avgCorrByTicker.get(a) ?? -2);
      return Math.abs(diff) > 1e-9 ? diff : matrix.tickers.indexOf(a) - matrix.tickers.indexOf(b);
    });
  }

  // Greedy nearest-neighbor similarity seriation ('clustered')
  // Seed with the ticker from the strongest correlated pair that has higher avg correlation
  const seed = matrix.strongestPair
    ? (avgCorrByTicker.get(matrix.strongestPair.tickerA) ?? -2) >=
      (avgCorrByTicker.get(matrix.strongestPair.tickerB) ?? -2)
      ? matrix.strongestPair.tickerA
      : matrix.strongestPair.tickerB
    : tickers[0];

  const ordered: string[] = [seed];
  const remaining = new Set<string>(tickers.filter((t) => t !== seed));

  while (remaining.size > 0) {
    const last = ordered[ordered.length - 1];
    let bestTicker: string | null = null;
    let bestScore = -Infinity;

    for (const cand of remaining) {
      const r = matrix.cellsByTicker[last]?.[cand]?.correlation;
      const score = typeof r === 'number' && Number.isFinite(r) ? r : -2;
      if (score > bestScore + 1e-9) {
        bestScore = score;
        bestTicker = cand;
      }
    }

    const next = bestTicker ?? Array.from(remaining)[0];
    ordered.push(next);
    remaining.delete(next);
  }

  return ordered;
}

