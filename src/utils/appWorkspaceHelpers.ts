import type {
  CompanyPeerData,
  GuidanceMetric,
  MetricKey,
  PeerFetchProgressState,
} from '../types/financial.ts';
import { getScreenerTableForGuidanceMetric } from './guidance.ts';
import { findRowByKeywords, parsePeriodEndMs } from './valuation.ts';

export const INTER_STOCK_PACING_MS = 1500;

export const IDLE_PROGRESS_STATE: PeerFetchProgressState = {
  active: false,
  total: 0,
  completed: 0,
  currentTicker: null,
  phase: 'idle',
  pacingRemainingMs: 0,
  statusMessage: '',
  tickers: [],
  itemStatus: {},
  listId: null,
  listName: null,
};

export const EXTRA_PANE_DEFAULTS: MetricKey[] = [
  'q_net_profit',
  'hist_pe',
  'ratio_roce',
  'ratio_roe',
  'y_sales',
  'y_opm',
  'y_net_profit',
  'ttm_sales',
  'ttm_net_profit',
  'bs_reserves',
  'bs_deposits',
  'cf_fcf',
];

export function orderPeersByTickers(
  peersList: CompanyPeerData[],
  tickerOrder: string[],
): CompanyPeerData[] {
  const map = new Map(peersList.map((p) => [p.ticker, p]));
  const ordered: CompanyPeerData[] = [];
  for (const t of tickerOrder) {
    const found = map.get(t);
    if (found) ordered.push(found);
  }
  return ordered;
}

export function abortablePacingDelay(
  totalMs: number,
  signal: AbortSignal,
  onTick: (remainingMs: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }

    const start = Date.now();
    onTick(totalMs);

    const intervalId = window.setInterval(() => {
      const remaining = Math.max(0, totalMs - (Date.now() - start));
      onTick(remaining);
    }, 250);

    const finish = (completed: boolean) => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
      signal.removeEventListener('abort', onAbort);
      resolve(completed);
    };

    const onAbort = () => finish(false);
    signal.addEventListener('abort', onAbort, { once: true });

    const timeoutId = window.setTimeout(() => {
      onTick(0);
      finish(true);
    }, totalMs);
  });
}

export function parseRawTickerInput(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((token) => token.trim().toUpperCase().replace(/\.(NS|BO)$/i, ''))
    .filter(Boolean);
}

export function extractRecentQuartersForApi(peer: CompanyPeerData) {
  const qTable = peer.screener.quarters;
  const salesRow = findRowByKeywords(qTable, ['sales', 'revenue']);
  const opmRow = findRowByKeywords(qTable, ['opm %', 'financing margin %']);
  const npRow = findRowByKeywords(qTable, ['net profit']);
  const epsRow = findRowByKeywords(qTable, ['eps in rs', 'eps']);

  const datedIndices: number[] = [];
  for (let i = 0; i < qTable.columns.length; i++) {
    if (parsePeriodEndMs(qTable.columns[i]) !== null) {
      datedIndices.push(i);
    }
  }

  return datedIndices.slice(-4).map((idx) => ({
    period: qTable.columns[idx].trim(),
    sales: salesRow?.values[idx] ?? null,
    opmPct: opmRow?.values[idx] ?? null,
    netProfit: npRow?.values[idx] ?? null,
    eps: epsRow?.values[idx] ?? null,
  }));
}

export function getLatestFyLabel(peer: CompanyPeerData): string | null {
  const cols = peer.screener.profitLoss.columns.filter((c) => parsePeriodEndMs(c) !== null);
  return cols.length > 0 ? cols[cols.length - 1].trim() : null;
}

export function isHistoricalPeriodForPeer(
  peer: CompanyPeerData,
  metric: GuidanceMetric,
  periodEndDate: string,
  frequency: 'quarterly' | 'yearly',
): boolean {
  const targetMs = Date.parse(`${periodEndDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return false;

  const table = getScreenerTableForGuidanceMetric(peer, metric, frequency);
  let maxReportedMs = 0;
  for (const col of table.columns) {
    const ms = parsePeriodEndMs(col);
    if (ms !== null && ms > maxReportedMs) maxReportedMs = ms;
  }
  if (maxReportedMs > 0) {
    return targetMs <= maxReportedMs + 15 * 24 * 60 * 60 * 1000;
  }
  const latestPriceMs =
    peer.weeklyPrices.length > 0
      ? peer.weeklyPrices[peer.weeklyPrices.length - 1].timestamp
      : Date.now();
  return targetMs <= latestPriceMs;
}
