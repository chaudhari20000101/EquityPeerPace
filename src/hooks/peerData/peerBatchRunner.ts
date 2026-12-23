import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerFetchProgressState,
} from '../../types/financial.ts';
import { IDLE_PROGRESS_STATE } from '../../utils/appWorkspaceHelpers.ts';
import {
  buildJsonAuthHeaders,
  createInitialProgressState,
  formatFailedTickersSummary,
  persistPeerToCacheAndDb,
  replacePeerIfPresent,
  waitWithPacing,
} from './peerLoaderHelpers.ts';

export interface PeerBatchPayload {
  peer?: CompanyPeerData;
  error?: string;
  rateLimited?: boolean;
  requiresAdmin?: boolean;
  fromCache?: boolean;
  skippedCooldown?: boolean;
}

export interface RunPeerBatchQueueParams {
  queueTickers: string[];
  listId?: string | null;
  listName?: string | null;
  listLabel: string;
  token: string | null;
  verb: 'Fetching' | 'Refetching';
  pacingPrefix: string;
  buildRequest: (ticker: string) => { url: string; body: Record<string, unknown> };
  isCachedResult: (payload: PeerBatchPayload) => boolean;
  formatSuccessMessage: (count: number, listLabel: string) => string;
  formatPartialMessage: (
    successCount: number,
    totalCount: number,
    listLabel: string,
    failedCount: number,
    failedSummary: string,
  ) => string;
  formatUnauthorizedReason: (payloadError: string | undefined, listLabel: string) => string;
  onUnauthorized: (remainingTickers: string[], reason: string) => void;
  abortControllerRef: MutableRefObject<AbortController | null>;
  activeRequestIdRef: MutableRefObject<number>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setFetchProgress: Dispatch<SetStateAction<PeerFetchProgressState>>;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
}

export async function runPeerBatchQueue(params: RunPeerBatchQueueParams): Promise<void> {
  const {
    queueTickers,
    listId,
    listName,
    listLabel,
    token,
    verb,
    pacingPrefix,
    buildRequest,
    isCachedResult,
    formatSuccessMessage,
    formatPartialMessage,
    formatUnauthorizedReason,
    onUnauthorized,
    abortControllerRef,
    activeRequestIdRef,
    localCacheByTickerRef,
    peersRef,
    setPeers,
    setCachedPeersByTicker,
    setValidationError,
    setPeerImportNotice,
    setFetchProgress,
    setLocalCacheStatus,
    refreshAdminStatusFromServer,
  } = params;

  abortControllerRef.current?.abort();
  const reqId = ++activeRequestIdRef.current;
  const controller = new AbortController();
  abortControllerRef.current = controller;

  setValidationError(null);
  setPeerImportNotice(null);
  setFetchProgress(
    createInitialProgressState(
      queueTickers,
      `${verb} ${queueTickers[0]} (1 of ${queueTickers.length})…`,
      { listId: listId ?? null, listName: listName ?? null },
    ),
  );

  let successCount = 0;
  let failedCount = 0;
  const failedTickers: string[] = [];

  try {
    for (let i = 0; i < queueTickers.length; i++) {
      if (reqId !== activeRequestIdRef.current || controller.signal.aborted) return;

      const ticker = queueTickers[i];
      setFetchProgress((prev) => ({
        ...prev,
        currentTicker: ticker,
        phase: 'fetching',
        pacingRemainingMs: 0,
        statusMessage: `${verb} ${ticker} (${i + 1} of ${queueTickers.length})…`,
        itemStatus: { ...prev.itemStatus, [ticker]: 'fetching' },
      }));

      let cachedOrSkipped = false;
      try {
        const req = buildRequest(ticker);
        const res = await fetch(req.url, {
          method: 'POST',
          headers: buildJsonAuthHeaders(token),
          signal: controller.signal,
          body: JSON.stringify(req.body),
        });

        const payload = (await res.json()) as PeerBatchPayload;

        if (reqId !== activeRequestIdRef.current || controller.signal.aborted) return;

        if (res.status === 401 && payload.requiresAdmin) {
          setFetchProgress(IDLE_PROGRESS_STATE);
          onUnauthorized(
            queueTickers.slice(i),
            formatUnauthorizedReason(payload.error, listLabel),
          );
          return;
        }

        if (!res.ok || !payload.peer) {
          failedCount += 1;
          failedTickers.push(ticker);
          setFetchProgress((prev) => ({
            ...prev,
            completed: i + 1,
            itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
          }));
        } else {
          cachedOrSkipped = isCachedResult(payload);
          successCount += 1;
          persistPeerToCacheAndDb({
            peer: payload.peer,
            localCacheByTickerRef,
            setCachedPeersByTicker,
            setLocalCacheStatus,
          });
          replacePeerIfPresent({ peer: payload.peer, peersRef, setPeers });

          setFetchProgress((prev) => ({
            ...prev,
            completed: i + 1,
            itemStatus: {
              ...prev.itemStatus,
              [ticker]: cachedOrSkipped ? 'cached' : 'done',
            },
          }));
        }
      } catch {
        if (controller.signal.aborted || reqId !== activeRequestIdRef.current) return;
        failedCount += 1;
        failedTickers.push(ticker);
        setFetchProgress((prev) => ({
          ...prev,
          completed: i + 1,
          itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
        }));
      }

      if (i < queueTickers.length - 1 && !cachedOrSkipped) {
        const completedWait = await waitWithPacing({
          nextTicker: queueTickers[i + 1],
          messagePrefix: pacingPrefix,
          signal: controller.signal,
          reqId,
          activeRequestIdRef,
          setFetchProgress,
        });
        if (!completedWait) return;
      }
    }

    if (reqId === activeRequestIdRef.current) {
      if (failedCount === 0) {
        setPeerImportNotice({
          kind: 'success',
          message: formatSuccessMessage(successCount, listLabel),
        });
      } else {
        setPeerImportNotice({
          kind: 'warning',
          message: formatPartialMessage(
            successCount,
            queueTickers.length,
            listLabel,
            failedCount,
            formatFailedTickersSummary(failedTickers),
          ),
        });
      }
      void refreshAdminStatusFromServer(token);
    }
  } finally {
    if (reqId === activeRequestIdRef.current) {
      setFetchProgress(IDLE_PROGRESS_STATE);
    }
  }
}
