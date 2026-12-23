import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerFetchProgressState,
  PeerQueueItemStatus,
  RefetchScope,
} from '../../types/financial.ts';
import { savePeersToLocalDb } from '../../utils/localWorkspaceDb.ts';
import {
  abortablePacingDelay,
  INTER_STOCK_PACING_MS,
  orderPeersByTickers,
} from '../../utils/appWorkspaceHelpers.ts';

export const REFETCH_SCOPE_LABELS: Record<RefetchScope, string> = {
  fundamentals: 'Fundamentals (Screener.in)',
  prices: 'Weekly Prices (Yahoo / Moneycontrol / Groww)',
  guidance: 'AI Management Guidance (preserving manual entries)',
  all: 'Fundamentals & Prices',
};

export const REFETCH_SCOPE_ACTION_LABELS: Record<RefetchScope, string> = {
  fundamentals: 'refetch Screener.in fundamentals',
  prices: 'refetch weekly prices from Yahoo / Moneycontrol / Groww',
  guidance: 'refetch AI management guidance',
  all: 'refetch fundamentals and weekly prices',
};

export function createInitialQueueStatus(
  queueTickers: string[],
): Record<string, PeerQueueItemStatus> {
  const initialStatus: Record<string, PeerQueueItemStatus> = {};
  for (const t of queueTickers) {
    initialStatus[t] = 'pending';
  }
  return initialStatus;
}

export function createInitialProgressState(
  queueTickers: string[],
  statusMessage: string,
  extra?: { listId?: string | null; listName?: string | null },
): PeerFetchProgressState {
  return {
    active: true,
    total: queueTickers.length,
    completed: 0,
    currentTicker: queueTickers[0],
    phase: 'fetching',
    pacingRemainingMs: 0,
    statusMessage,
    tickers: queueTickers,
    itemStatus: createInitialQueueStatus(queueTickers),
    ...(extra ?? {}),
  };
}

export function buildJsonAuthHeaders(token?: string | null): HeadersInit {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function formatFailedTickersSummary(failedTickers: string[]): string {
  return `${failedTickers.slice(0, 5).join(', ')}${failedTickers.length > 5 ? '…' : ''}`;
}

export function persistPeerToCacheAndDb(params: {
  peer: CompanyPeerData;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setLocalCacheStatus?: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
}): void {
  const { peer, localCacheByTickerRef, setCachedPeersByTicker, setLocalCacheStatus } = params;
  const nextCache = {
    ...localCacheByTickerRef.current,
    [peer.ticker]: peer,
  };
  localCacheByTickerRef.current = nextCache;
  setCachedPeersByTicker(nextCache);
  const totalCached = Object.keys(nextCache).length;
  void savePeersToLocalDb([peer]).then((savedAt) => {
    if (setLocalCacheStatus) {
      setLocalCacheStatus((prev) => ({
        ...prev,
        cachedPeerCount: totalCached,
        lastSavedAt: savedAt ?? peer.fetchedAt,
      }));
    }
  });
}

export function upsertOrderedPeer(params: {
  ticker: string;
  peer: CompanyPeerData;
  targetOrder: string[];
  peersRef: MutableRefObject<CompanyPeerData[]>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
}): CompanyPeerData[] {
  const { ticker, peer, targetOrder, peersRef, setPeers } = params;
  const nextList = orderPeersByTickers(
    [...peersRef.current.filter((p) => p.ticker !== ticker), peer],
    targetOrder,
  );
  peersRef.current = nextList;
  setPeers(nextList);
  return nextList;
}

export function replacePeerIfPresent(params: {
  peer: CompanyPeerData;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
}): void {
  const { peer, peersRef, setPeers } = params;
  if (peersRef.current.some((p) => p.ticker === peer.ticker)) {
    const updatedPeers = peersRef.current.map((p) => (p.ticker === peer.ticker ? peer : p));
    peersRef.current = updatedPeers;
    setPeers(updatedPeers);
  }
}

export async function waitWithPacing(params: {
  nextTicker: string;
  messagePrefix: string;
  signal: AbortSignal;
  reqId: number;
  activeRequestIdRef: MutableRefObject<number>;
  setFetchProgress: Dispatch<SetStateAction<PeerFetchProgressState>>;
}): Promise<boolean> {
  const { nextTicker, messagePrefix, signal, reqId, activeRequestIdRef, setFetchProgress } = params;
  return abortablePacingDelay(INTER_STOCK_PACING_MS, signal, (remainingMs) => {
    if (reqId !== activeRequestIdRef.current) return;
    setFetchProgress((prev) => ({
      ...prev,
      phase: 'pacing',
      currentTicker: nextTicker,
      pacingRemainingMs: remainingMs,
      statusMessage: `${messagePrefix} ${nextTicker}`,
    }));
  });
}
