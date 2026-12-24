import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { CompanyPeerData, PeerFetchError } from '../../types/financial.ts';
import {
  getSummaryOnlyTickers,
  isFullCachedPeer,
} from '../../utils/stockSummaryHydration.ts';
import { orderPeersByTickers } from '../../utils/appWorkspaceHelpers.ts';

export async function preparePeerLoadQueue(params: {
  targetTickers: string[];
  refresh: boolean;
  onlyTickers?: string[];
  reqId: number;
  activeRequestIdRef: MutableRefObject<number>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  hydrateFullStocksFromServer: (
    tickers: string[],
    signal?: AbortSignal,
  ) => Promise<Record<string, CompanyPeerData> | void>;
  hydrateGuidanceForTickers: (tickers: string[], signal?: AbortSignal) => Promise<void>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setFetchErrors: Dispatch<SetStateAction<PeerFetchError[]>>;
  setIsLoadingPeers: Dispatch<SetStateAction<boolean>>;
  setFocalTicker: Dispatch<SetStateAction<string | null>>;
}): Promise<{
  aborted: boolean;
  retainedPeers: CompanyPeerData[];
  queueTickers: string[];
}> {
  const {
    targetTickers,
    refresh,
    onlyTickers,
    reqId,
    activeRequestIdRef,
    peersRef,
    localCacheByTickerRef,
    hydrateFullStocksFromServer,
    hydrateGuidanceForTickers,
    setPeers,
    setFetchErrors,
    setIsLoadingPeers,
    setFocalTicker,
  } = params;

  const targetSet = new Set(targetTickers);
  const currentPeers = peersRef.current.filter((p) => targetSet.has(p.ticker));
  const existingMap = new Map(currentPeers.map((p) => [p.ticker, p]));

  if (!refresh && !onlyTickers) {
    const summaryTickers = getSummaryOnlyTickers(targetTickers, localCacheByTickerRef.current);
    void hydrateGuidanceForTickers(targetTickers);
    if (summaryTickers.length > 0) {
      setIsLoadingPeers(true);
      await hydrateFullStocksFromServer(summaryTickers);
      if (reqId !== activeRequestIdRef.current) {
        return { aborted: true, retainedPeers: [], queueTickers: [] };
      }
    }
    for (const t of targetTickers) {
      const cached = localCacheByTickerRef.current[t];
      if (!existingMap.has(t) && isFullCachedPeer(cached)) {
        existingMap.set(t, cached);
      }
    }
  }

  const retainedPeers = orderPeersByTickers(Array.from(existingMap.values()), targetTickers);
  setPeers(retainedPeers);
  peersRef.current = retainedPeers;

  if (retainedPeers.length > 0) {
    setFocalTicker((prev) =>
      prev && retainedPeers.some((p) => p.ticker === prev) ? prev : retainedPeers[0].ticker,
    );
  }

  let queueTickers: string[];
  if (onlyTickers && onlyTickers.length > 0) {
    queueTickers = onlyTickers.filter((t) => targetSet.has(t));
  } else if (refresh) {
    queueTickers = targetTickers.filter(
      (t) => existingMap.get(t)?.dataSource !== 'screener_html',
    );
  } else {
    queueTickers = targetTickers.filter((t) => !existingMap.has(t));
  }

  const queueSet = new Set(queueTickers);
  setFetchErrors((prev) =>
    prev.filter((err) => targetSet.has(err.ticker) && !queueSet.has(err.ticker)),
  );

  return { aborted: false, retainedPeers, queueTickers };
}
