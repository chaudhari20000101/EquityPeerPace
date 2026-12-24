import type {
  CorrelationOrderMode,
  PriceCorrelationMatrixResult,
} from './priceCorrelationMatrix.ts';

/**
 * Anchors any UTC timestamp to the Monday of its calendar week (`YYYY-MM-DD`)
 * so weekly closes from different feeds (Yahoo / Moneycontrol / Groww) align cleanly.
 */
export function toIsoWeekMondayKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMonday),
  );
  const y = monday.getUTCFullYear();
  const m = String(monday.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(monday.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

export function resolvePointTimestamp(point: { date: string; timestamp?: number }): number | null {
  if (typeof point.timestamp === 'number' && Number.isFinite(point.timestamp)) {
    return point.timestamp;
  }
  const parsed = Date.parse(point.date);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Computes ticker row/column ordering for the D3 Correlation Matrix:
 * - 'basket': preserves active basket order
 * - 'avg_corr': descending by mean off-diagonal correlation (sector leaders first, diversifiers last)
 * - 'clustered': greedy nearest-neighbor seriation so strongly correlated stocks cluster adjacent along the diagonal
 */
export function computeCorrelationTickerOrder(
  matrix: PriceCorrelationMatrixResult,
  mode: CorrelationOrderMode,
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
