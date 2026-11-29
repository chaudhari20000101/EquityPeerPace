import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  GuidanceCredibilitySummary,
  GuidanceDriverReference,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
  ImportPriceCsvResponse,
  LocalCacheStatusSummary,
  ManagementGuidance,
  MetricKey,
  PeerFetchError,
  PeerFetchProgressState,
  PeerQueueItemStatus,
  ProjectedPeriodColumn,
  SavedPeerList,
  SinglePeerApiResponse,
  TimeframeRange,
} from './types/financial.ts';
import {
  buildDefaultChartPanes,
  findRowByKeywords,
  getAvailableMetricOptions,
  getLatestTtmBaseline,
  parsePeriodEndMs,
  reconcileChartPanesForAvailable,
} from './utils/valuation.ts';
import {
  computeGuidanceCredibility,
  computeProjectedColumnsFromGuidance,
  createGuidanceExportJson,
  getScreenerTableForGuidanceMetric,
  loadStoredGuidanceMap,
  mergeManagementGuidance,
  normalizeGuidanceRange,
  normalizeManagementGuidance,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
  saveStoredGuidanceMap,
  syncGuidanceSummaryFromEntries,
} from './utils/guidance.ts';
import {
  parseExternalLlmGuidanceText,
  type ParsedExternalGuidanceResult,
} from './utils/guidancePrompt.ts';
import {
  createWorkspaceExportJson,
  deletePeerListFromLocalDb,
  loadLocalWorkspaceFromDb,
  parseWorkspaceImportJson,
  saveActiveTickersToLocalDb,
  saveAllPeerListsToLocalDb,
  savePeerListToLocalDb,
  savePeersToLocalDb,
  sortSavedPeerLists,
} from './utils/localWorkspaceDb.ts';
import {
  generateReadOnlySnapshotHtml,
  getSnapshotExportFilename,
} from './utils/htmlSnapshotExport.ts';
import { TopBar } from './components/TopBar.tsx';
import { PeerBasketBar } from './components/PeerBasketBar.tsx';
import { PeerStudyLauncher } from './components/PeerStudyLauncher.tsx';
import {
  ScreenerMarketExplorerModal,
  type SaveMarketPeerListPayload,
} from './components/ScreenerMarketExplorerModal.tsx';
import { FetchProgressBanner } from './components/FetchProgressBanner.tsx';
import { ImportScreenerHtmlModal } from './components/ImportScreenerHtmlModal.tsx';
import { ImportPriceCsvModal } from './components/ImportPriceCsvModal.tsx';
import { MultiPaneCharts } from './components/MultiPaneCharts.tsx';
import {
  GuidanceSection,
  type NewGuidanceDriverInput,
  type NewGuidanceEntryInput,
} from './components/GuidanceSection.tsx';
import { GuidanceTrailDrawer } from './components/GuidanceTrailDrawer.tsx';
import { ExternalLlmPromptModal } from './components/ExternalLlmPromptModal.tsx';
import { ScreenerTables } from './components/ScreenerTables.tsx';
import { PeerComparisonMatrix } from './components/PeerComparisonMatrix.tsx';
import { DocumentationModal } from './components/DocumentationModal.tsx';

const INTER_STOCK_PACING_MS = 1500;

const IDLE_PROGRESS_STATE: PeerFetchProgressState = {
  active: false,
  total: 0,
  completed: 0,
  currentTicker: null,
  phase: 'idle',
  pacingRemainingMs: 0,
  statusMessage: '',
  tickers: [],
  itemStatus: {},
};

function orderPeersByTickers(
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

function abortablePacingDelay(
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

const DEFAULT_PANES: ChartPaneConfig[] = buildDefaultChartPanes();

const EXTRA_PANE_DEFAULTS: MetricKey[] = [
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

function parseRawTickerInput(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((token) => token.trim().toUpperCase().replace(/\.(NS|BO)$/i, ''))
    .filter(Boolean);
}

function extractRecentQuartersForApi(peer: CompanyPeerData) {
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

function getLatestFyLabel(peer: CompanyPeerData): string | null {
  const cols = peer.screener.profitLoss.columns.filter((c) => parsePeriodEndMs(c) !== null);
  return cols.length > 0 ? cols[cols.length - 1].trim() : null;
}

function isHistoricalPeriodForPeer(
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

export default function App() {
  const [tickers, setTickers] = useState<string[]>([]);
  const [peers, setPeers] = useState<CompanyPeerData[]>([]);
  const [cachedPeersByTicker, setCachedPeersByTicker] = useState<Record<string, CompanyPeerData>>(
    {},
  );
  const [savedPeerLists, setSavedPeerLists] = useState<SavedPeerList[]>([]);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [isLauncherOpen, setIsLauncherOpen] = useState<boolean>(true);
  const [marketExplorerModal, setMarketExplorerModal] = useState<{
    open: boolean;
    initialTickers?: string[];
  }>({ open: false });

  const [fetchErrors, setFetchErrors] = useState<PeerFetchError[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isLoadingPeers, setIsLoadingPeers] = useState<boolean>(false);

  const [timeframe, setTimeframe] = useState<TimeframeRange>('3y');
  const [fairComparison, setFairComparison] = useState<boolean>(true);
  const [multiYAxis, setMultiYAxis] = useState<boolean>(false);
  const [reportingLagEnabled, setReportingLagEnabled] = useState<boolean>(true);
  const [focalTicker, setFocalTicker] = useState<string | null>(null);

  const [panes, setPanes] = useState<ChartPaneConfig[]>(DEFAULT_PANES);
  const [hasCustomizedPanes, setHasCustomizedPanes] = useState(false);
  const [hiddenTickers, setHiddenTickers] = useState<Set<string>>(() => new Set());
  const [soloTicker, setSoloTicker] = useState<string | null>(null);

  // Persisted locally in browser localStorage with JSON export/import
  const [guidanceByTicker, setGuidanceByTicker] = useState<Record<string, ManagementGuidance>>(
    () => loadStoredGuidanceMap(),
  );
  const [guidanceLoading, setGuidanceLoading] = useState<Record<string, boolean>>({});
  const [guidanceErrors, setGuidanceErrors] = useState<Record<string, string>>({});
  const [showGuidanceOverlay, setShowGuidanceOverlay] = useState<boolean>(true);
  const [activeTrailSelection, setActiveTrailSelection] = useState<{
    ticker: string;
    entryId: string;
  } | null>(null);
  const [externalPromptModal, setExternalPromptModal] = useState<{
    open: boolean;
    ticker: string | null;
    scope: 'single' | 'batch';
    apiErrorReason: string | null;
  }>({
    open: false,
    ticker: null,
    scope: 'single',
    apiErrorReason: null,
  });
  const [externalImportNotice, setExternalImportNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [peerImportNotice, setPeerImportNotice] = useState<{
    kind: 'success' | 'warning';
    message: string;
  } | null>(null);
  const [fetchProgress, setFetchProgress] = useState<PeerFetchProgressState>(IDLE_PROGRESS_STATE);
  const [htmlImportModal, setHtmlImportModal] = useState<{
    open: boolean;
    targetTicker: string | null;
  }>({ open: false, targetTicker: null });
  const [priceCsvModal, setPriceCsvModal] = useState<{
    open: boolean;
    targetTicker: string | null;
  }>({ open: false, targetTicker: null });
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);
  const [localCacheStatus, setLocalCacheStatus] = useState<LocalCacheStatusSummary>({
    cachedPeerCount: 0,
    savedListCount: 0,
    lastSavedAt: null,
    source: 'indexeddb',
  });

  const activeRequestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const peersRef = useRef<CompanyPeerData[]>([]);
  const localCacheByTickerRef = useRef<Record<string, CompanyPeerData>>({});
  const reportingLagDays = reportingLagEnabled ? 45 : 0;

  useEffect(() => {
    peersRef.current = peers;
  }, [peers]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Persist guidance history automatically in localStorage
  useEffect(() => {
    saveStoredGuidanceMap(guidanceByTicker);
  }, [guidanceByTicker]);

  const loadPeers = useCallback(
    async (
      targetTickers: string[],
      options?: { refresh?: boolean; onlyTickers?: string[] },
    ) => {
      const refresh = options?.refresh === true;
      const onlyTickers = options?.onlyTickers;

      // Cancel any in-flight sequential batch cleanly
      abortControllerRef.current?.abort();
      const reqId = ++activeRequestIdRef.current;

      if (targetTickers.length < 1) {
        setPeers([]);
        setFetchErrors([]);
        setIsLoadingPeers(false);
        setFetchProgress(IDLE_PROGRESS_STATE);
        return;
      }

      const targetSet = new Set(targetTickers);
      const currentPeers = peersRef.current.filter((p) => targetSet.has(p.ticker));
      const existingMap = new Map(currentPeers.map((p) => [p.ticker, p]));

      // Hydrate any target tickers already stored in local IndexedDB cache when not forcing refresh
      if (!refresh && !onlyTickers) {
        for (const t of targetTickers) {
          if (!existingMap.has(t) && localCacheByTickerRef.current[t]) {
            existingMap.set(t, localCacheByTickerRef.current[t]);
          }
        }
      }

      // Immediately retain already-loaded, IndexedDB-cached, or HTML-imported peers in basket order
      const retainedPeers = orderPeersByTickers(Array.from(existingMap.values()), targetTickers);
      setPeers(retainedPeers);
      peersRef.current = retainedPeers;

      if (retainedPeers.length > 0) {
        setFocalTicker((prev) =>
          prev && retainedPeers.some((p) => p.ticker === prev) ? prev : retainedPeers[0].ticker,
        );
      }

      // Determine which tickers actually need to be fetched from upstream
      let queueTickers: string[];
      if (onlyTickers && onlyTickers.length > 0) {
        queueTickers = onlyTickers.filter((t) => targetSet.has(t));
      } else if (refresh) {
        // Preserve manually imported HTML stocks on global Refresh so user uploads are never lost
        queueTickers = targetTickers.filter(
          (t) => existingMap.get(t)?.dataSource !== 'screener_html',
        );
      } else {
        queueTickers = targetTickers.filter((t) => !existingMap.has(t));
      }

      // Drop errors for tickers no longer in the basket or about to be re-fetched
      const queueSet = new Set(queueTickers);
      setFetchErrors((prev) =>
        prev.filter((err) => targetSet.has(err.ticker) && !queueSet.has(err.ticker)),
      );

      if (queueTickers.length === 0) {
        setIsLoadingPeers(false);
        setFetchProgress(IDLE_PROGRESS_STATE);
        if (refresh && retainedPeers.some((p) => p.dataSource === 'screener_html')) {
          setPeerImportNotice({
            kind: 'warning',
            message:
              'HTML-imported stocks are preserved during Refresh. Use "Import HTML" to re-upload or remove them to fetch live.',
          });
        }
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const initialStatus: Record<string, PeerQueueItemStatus> = {};
      for (const t of queueTickers) {
        initialStatus[t] = 'pending';
      }

      setIsLoadingPeers(true);
      setFetchProgress({
        active: true,
        total: queueTickers.length,
        completed: 0,
        currentTicker: queueTickers[0],
        phase: 'fetching',
        pacingRemainingMs: 0,
        statusMessage: `Fetching ${queueTickers[0]} (1 of ${queueTickers.length})…`,
        tickers: queueTickers,
        itemStatus: initialStatus,
      });

      const warningsCollected: string[] = [];

      try {
        for (let i = 0; i < queueTickers.length; i++) {
          if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
            return;
          }

          const ticker = queueTickers[i];
          setFetchProgress((prev) => ({
            ...prev,
            currentTicker: ticker,
            phase: 'fetching',
            pacingRemainingMs: 0,
            statusMessage: `Fetching ${ticker} (${i + 1} of ${queueTickers.length}) from Screener.in & live price feeds…`,
            itemStatus: { ...prev.itemStatus, [ticker]: 'fetching' },
          }));

          let servedFromCache = false;

          try {
            // Always fetch 5y weekly history from Yahoo so switching 1Y/3Y/5Y timeframe is instant in-memory
            const res = await fetch('/api/peer', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                ticker,
                range: '5y',
                refresh,
              }),
            });

            const payload = (await res.json()) as Partial<SinglePeerApiResponse> & {
              error?: string;
              rateLimited?: boolean;
            };

            if (reqId !== activeRequestIdRef.current || controller.signal.aborted) {
              return;
            }

            if (!res.ok || !payload.peer) {
              const msg =
                payload.error || `Failed to fetch live data for ${ticker} (HTTP ${res.status}).`;
              setFetchErrors((prev) => [
                ...prev.filter((e) => e.ticker !== ticker),
                { ticker, message: msg, rateLimited: payload.rateLimited || res.status === 429 },
              ]);
              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
              }));
            } else {
              servedFromCache = payload.fromCache === true;
              const fetchedPeer = payload.peer;

              if (payload.warning) {
                warningsCollected.push(payload.warning);
              }

              // Persist newly fetched peer immediately in Browser IndexedDB so future sessions reload offline
              const nextCache = {
                ...localCacheByTickerRef.current,
                [fetchedPeer.ticker]: fetchedPeer,
              };
              localCacheByTickerRef.current = nextCache;
              setCachedPeersByTicker(nextCache);
              const cachedCount = Object.keys(nextCache).length;
              void savePeersToLocalDb([fetchedPeer]).then((savedAt) => {
                setLocalCacheStatus((prev) => ({
                  ...prev,
                  cachedPeerCount: cachedCount,
                  lastSavedAt: savedAt ?? fetchedPeer.fetchedAt,
                  source: 'indexeddb',
                }));
              });

              // Progressively merge the newly loaded peer into state so charts render immediately
              const nextList = orderPeersByTickers(
                [...peersRef.current.filter((p) => p.ticker !== ticker), fetchedPeer],
                targetTickers,
              );
              peersRef.current = nextList;
              setPeers(nextList);

              setFocalTicker((prev) => {
                if (prev && nextList.some((p) => p.ticker === prev)) return prev;
                return nextList[0]?.ticker ?? null;
              });
              setSoloTicker((prev) => {
                if (nextList.length <= 1) return null;
                return prev && nextList.some((p) => p.ticker === prev) ? prev : null;
              });

              setFetchProgress((prev) => ({
                ...prev,
                completed: i + 1,
                itemStatus: {
                  ...prev.itemStatus,
                  [ticker]: servedFromCache ? 'cached' : 'done',
                },
              }));
            }
          } catch (err) {
            if (controller.signal.aborted || reqId !== activeRequestIdRef.current) {
              return;
            }
            const msg =
              err instanceof Error ? err.message : `Network error loading live data for ${ticker}.`;
            setFetchErrors((prev) => [
              ...prev.filter((e) => e.ticker !== ticker),
              { ticker, message: msg },
            ]);
            setFetchProgress((prev) => ({
              ...prev,
              completed: i + 1,
              itemStatus: { ...prev.itemStatus, [ticker]: 'failed' },
            }));
          }

          // Polite ~1.5s delay between uncached live upstream requests so Screener.in / Yahoo don't block
          const hasMore = i < queueTickers.length - 1;
          if (hasMore && !servedFromCache) {
            const nextTicker = queueTickers[i + 1];
            const completedWait = await abortablePacingDelay(
              INTER_STOCK_PACING_MS,
              controller.signal,
              (remainingMs) => {
                if (reqId !== activeRequestIdRef.current) return;
                setFetchProgress((prev) => ({
                  ...prev,
                  phase: 'pacing',
                  currentTicker: nextTicker,
                  pacingRemainingMs: remainingMs,
                  statusMessage: `Polite delay before fetching ${nextTicker} to prevent rate limits`,
                }));
              },
            );
            if (!completedWait) return;
          }
        }

        if (warningsCollected.length > 0 && reqId === activeRequestIdRef.current) {
          setPeerImportNotice({
            kind: 'warning',
            message: warningsCollected.join(' '),
          });
        }
      } finally {
        if (reqId === activeRequestIdRef.current) {
          setIsLoadingPeers(false);
          setFetchProgress(IDLE_PROGRESS_STATE);
        }
      }
    },
    [],
  );

  // Startup: hydrate cached stocks and saved peer lists from Browser IndexedDB ONLY (zero automatic network fetches)
  useEffect(() => {
    let cancelled = false;

    async function hydrateWorkspace() {
      const stored = await loadLocalWorkspaceFromDb();
      if (cancelled) return;

      localCacheByTickerRef.current = stored.peersByTicker;
      setCachedPeersByTicker(stored.peersByTicker);
      setSavedPeerLists(stored.savedPeerLists);

      const cachedCount = Object.keys(stored.peersByTicker).length;
      setLocalCacheStatus({
        cachedPeerCount: cachedCount,
        savedListCount: stored.savedPeerLists.length,
        lastSavedAt: stored.lastSavedAt,
        source: stored.supported ? 'indexeddb' : 'memory',
      });
    }

    void hydrateWorkspace();
    return () => {
      cancelled = true;
    };
  }, []);

  const availableMetrics = useMemo(() => getAvailableMetricOptions(peers), [peers]);

  const defaultPanesForBasket = useMemo(
    () => buildDefaultChartPanes(peers.length > 0 ? availableMetrics : undefined),
    [peers.length, availableMetrics],
  );

  // Sync default panes cleanly for the active basket (e.g. Retail vs Banks) or reconcile custom panes without duplicates
  useEffect(() => {
    if (peers.length === 0 || availableMetrics.length === 0) return;
    setPanes((prev) => {
      const target = hasCustomizedPanes
        ? reconcileChartPanesForAvailable(prev, availableMetrics)
        : defaultPanesForBasket;
      const same =
        prev.length === target.length &&
        prev.every((p, idx) => p.metric === target[idx]?.metric);
      return same ? prev : target;
    });
  }, [peers.length, availableMetrics, hasCustomizedPanes, defaultPanesForBasket]);

  const credibilityByTicker = useMemo(() => {
    const map: Record<string, GuidanceCredibilitySummary> = {};
    for (const peer of peers) {
      map[peer.ticker] = computeGuidanceCredibility(
        peer,
        guidanceByTicker[peer.ticker] ?? null,
      );
    }
    return map;
  }, [peers, guidanceByTicker]);

  const projectedColumnsByTicker = useMemo(() => {
    const map: Record<string, ProjectedPeriodColumn[]> = {};
    for (const peer of peers) {
      map[peer.ticker] = computeProjectedColumnsFromGuidance(
        peer,
        guidanceByTicker[peer.ticker] ?? null,
      );
    }
    return map;
  }, [peers, guidanceByTicker]);

  const handleAddTickers = (rawInput: string) => {
    const parsed = parseRawTickerInput(rawInput);
    if (parsed.length === 0) {
      setValidationError('Enter valid NSE ticker symbols separated by commas or spaces.');
      return;
    }

    const invalid = parsed.filter((t) => !/^[A-Z0-9&-]{1,20}$/.test(t));
    if (invalid.length > 0) {
      setValidationError(
        `Invalid ticker format: ${invalid.join(', ')}. Use standard NSE/BSE symbols (e.g., DMART, TCS).`,
      );
      return;
    }

    const merged = Array.from(new Set([...tickers, ...parsed]));
    if (merged.length > 15) {
      setValidationError(
        `Basket limit is 15 companies (attempted ${merged.length}). Remove tickers before adding more.`,
      );
      return;
    }

    if (merged.length < 1) {
      setTickers(merged);
      setValidationError('Enter at least 1 valid Indian ticker symbol to analyze.');
      return;
    }

    setValidationError(null);
    setIsLauncherOpen(false);
    setTickers(merged);
    void saveActiveTickersToLocalDb(merged);
    if (merged.length > 1) {
      setSoloTicker(null);
    }
    void loadPeers(merged);
  };

  const handleRemoveTicker = (tickerToRemove: string) => {
    const next = tickers.filter((t) => t !== tickerToRemove);
    setTickers(next);
    void saveActiveTickersToLocalDb(next);
    setHiddenTickers((prev) => {
      const copy = new Set(prev);
      copy.delete(tickerToRemove);
      return copy;
    });
    setSoloTicker((prev) => (prev === tickerToRemove || next.length <= 1 ? null : prev));

    if (next.length < 1) {
      abortControllerRef.current?.abort();
      activeRequestIdRef.current++;
      setPeers([]);
      peersRef.current = [];
      setFetchErrors([]);
      setFocalTicker(null);
      setActiveListId(null);
      setIsLauncherOpen(true);
      setValidationError(null);
      setIsLoadingPeers(false);
      setFetchProgress(IDLE_PROGRESS_STATE);
      return;
    }

    setValidationError(null);
    const remainingPeers = orderPeersByTickers(
      peersRef.current.filter((p) => next.includes(p.ticker)),
      next,
    );
    peersRef.current = remainingPeers;
    setPeers(remainingPeers);
    setFocalTicker((prev) =>
      prev && remainingPeers.some((p) => p.ticker === prev)
        ? prev
        : remainingPeers[0]?.ticker ?? next[0] ?? null,
    );
  };

  const handleClearAll = () => {
    abortControllerRef.current?.abort();
    activeRequestIdRef.current++;
    setTickers([]);
    void saveActiveTickersToLocalDb([]);
    setPeers([]);
    peersRef.current = [];
    setFetchErrors([]);
    setValidationError(null);
    setPeerImportNotice(null);
    setFocalTicker(null);
    setSoloTicker(null);
    setHiddenTickers(new Set());
    setActiveListId(null);
    setIsLauncherOpen(true);
    setIsLoadingPeers(false);
    setFetchProgress(IDLE_PROGRESS_STATE);
  };

  const handleOpenStudyList = (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => {
    const targetTickers = Array.from(new Set(params.tickers)).slice(0, 15);
    if (targetTickers.length === 0) return;

    setValidationError(null);
    setPeerImportNotice(null);
    setFetchErrors([]);
    setHiddenTickers(new Set());
    setSoloTicker(null);
    setActiveListId(params.listId ?? null);
    setTickers(targetTickers);
    setIsLauncherOpen(false);
    void saveActiveTickersToLocalDb(targetTickers);

    if (params.mode === 'cached-only') {
      abortControllerRef.current?.abort();
      activeRequestIdRef.current++;
      setIsLoadingPeers(false);
      setFetchProgress(IDLE_PROGRESS_STATE);

      const cachedPeers = orderPeersByTickers(
        targetTickers
          .map((t) => localCacheByTickerRef.current[t])
          .filter((p): p is CompanyPeerData => Boolean(p)),
        targetTickers,
      );
      peersRef.current = cachedPeers;
      setPeers(cachedPeers);
      setFocalTicker(cachedPeers[0]?.ticker ?? targetTickers[0] ?? null);
      return;
    }

    setFocalTicker(targetTickers[0] ?? null);
    void loadPeers(targetTickers);
  };

  const handleFetchMissingTickers = (missingTickers: string[]) => {
    if (missingTickers.length === 0) return;
    setValidationError(null);
    void loadPeers(tickers, { refresh: false, onlyTickers: missingTickers });
  };

  const upsertSavedPeerList = (list: SavedPeerList, noticeMessage?: string): SavedPeerList => {
    setSavedPeerLists((prev) => {
      const next = sortSavedPeerLists([...prev.filter((item) => item.id !== list.id), list]);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
        lastSavedAt: list.updatedAt,
      }));
      return next;
    });
    void savePeerListToLocalDb(list);
    if (noticeMessage) {
      setPeerImportNotice({ kind: 'success', message: noticeMessage });
    }
    return list;
  };

  const handleCreatePeerList = (input: {
    name: string;
    tickers: string[];
    sectorTag?: string;
    notes?: string;
    sourceIndustryPath?: string;
    sourceIndustryName?: string;
  }): SavedPeerList | null => {
    const cleanTickers = Array.from(new Set(input.tickers)).slice(0, 15);
    const cleanName = input.name.trim();
    if (!cleanName || cleanTickers.length === 0) return null;

    const now = new Date().toISOString();
    const newList: SavedPeerList = {
      id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      tickers: cleanTickers,
      ...(input.sectorTag?.trim() ? { sectorTag: input.sectorTag.trim() } : {}),
      ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      ...(input.sourceIndustryPath ? { sourceIndustryPath: input.sourceIndustryPath } : {}),
      ...(input.sourceIndustryName ? { sourceIndustryName: input.sourceIndustryName } : {}),
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };

    return upsertSavedPeerList(
      newList,
      `Saved peer list "${newList.name}" (${newList.tickers.length} ${
        newList.tickers.length === 1 ? 'stock' : 'stocks'
      }) locally in IndexedDB.`,
    );
  };

  const handleSaveFromMarketExplorer = (
    payload: SaveMarketPeerListPayload,
  ): SavedPeerList | null => {
    const saved = handleCreatePeerList({
      name: payload.name,
      tickers: payload.tickers,
      sectorTag: payload.sectorTag,
      notes: payload.notes,
      sourceIndustryPath: payload.sourceIndustryPath,
      sourceIndustryName: payload.sourceIndustryName,
    });
    if (!saved) return null;

    if (payload.openStudyAfterSave) {
      const cachedCount = saved.tickers.filter((t) =>
        Boolean(localCacheByTickerRef.current[t]),
      ).length;
      handleOpenStudyList({
        tickers: saved.tickers,
        listId: saved.id,
        mode: cachedCount === saved.tickers.length ? 'cached-only' : 'fetch-missing',
      });
    }
    return saved;
  };

  const handleSaveCurrentBasketAsList = (
    name: string,
    sectorTag?: string,
  ): SavedPeerList | null => {
    if (tickers.length === 0) return null;
    const saved = handleCreatePeerList({
      name,
      tickers,
      sectorTag,
    });
    if (saved) {
      setActiveListId(saved.id);
    }
    return saved;
  };

  const handleUpdatePeerList = (updated: SavedPeerList) => {
    upsertSavedPeerList(updated, `Updated peer list "${updated.name}".`);
  };

  const handleDeletePeerList = (id: string) => {
    const target = savedPeerLists.find((l) => l.id === id);
    setSavedPeerLists((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
      }));
      return next;
    });
    if (activeListId === id) {
      setActiveListId(null);
    }
    void deletePeerListFromLocalDb(id);
    if (target) {
      setPeerImportNotice({ kind: 'success', message: `Deleted saved list "${target.name}".` });
    }
  };

  const handleDuplicatePeerList = (id: string) => {
    const original = savedPeerLists.find((l) => l.id === id);
    if (!original) return;
    handleCreatePeerList({
      name: `${original.name} (Copy)`,
      tickers: original.tickers,
      sectorTag: original.sectorTag,
      notes: original.notes,
      sourceIndustryPath: original.sourceIndustryPath,
      sourceIndustryName: original.sourceIndustryName,
    });
  };

  const handleTogglePinPeerList = (id: string) => {
    const target = savedPeerLists.find((l) => l.id === id);
    if (!target) return;
    upsertSavedPeerList({
      ...target,
      pinned: !target.pinned,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRefreshLive = () => {
    if (tickers.length < 1) {
      setValidationError('Enter at least 1 company ticker to refresh live data.');
      return;
    }
    setValidationError(null);
    setIsLauncherOpen(false);
    void loadPeers(tickers, { refresh: true });
  };

  const handleRetryTicker = (ticker: string) => {
    setValidationError(null);
    void loadPeers(tickers, { refresh: true, onlyTickers: [ticker] });
  };

  const handleStopFetching = () => {
    abortControllerRef.current?.abort();
    activeRequestIdRef.current++;
    setIsLoadingPeers(false);
    setFetchProgress(IDLE_PROGRESS_STATE);
  };

  const handleOpenImportHtml = (targetTicker?: string) => {
    setHtmlImportModal({
      open: true,
      targetTicker: targetTicker ?? null,
    });
  };

  const handleOpenImportPriceCsv = (targetTicker?: string) => {
    setPriceCsvModal({
      open: true,
      targetTicker: targetTicker ?? focalTicker ?? peersRef.current[0]?.ticker ?? null,
    });
  };

  const handlePriceCsvImportSuccess = (result: ImportPriceCsvResponse) => {
    const nextPeers = peersRef.current.map((peer) => {
      if (peer.ticker !== result.ticker) return peer;
      return {
        ...peer,
        weeklyPrices: result.weeklyPrices,
        latestPrice: result.latestPrice ?? peer.latestPrice,
        priceHistoryStatus: 'live' as const,
        priceSource: 'csv' as const,
        sourceNote: `Weekly prices imported from CSV (${result.dateRangeLabel})`,
      };
    });
    peersRef.current = nextPeers;
    setPeers(nextPeers);
    setFocalTicker(result.ticker);
    const updatedPeer = nextPeers.find((p) => p.ticker === result.ticker);
    if (updatedPeer) {
      const nextCache = {
        ...localCacheByTickerRef.current,
        [updatedPeer.ticker]: updatedPeer,
      };
      localCacheByTickerRef.current = nextCache;
      setCachedPeersByTicker(nextCache);
      const cachedCount = Object.keys(nextCache).length;
      void savePeersToLocalDb([updatedPeer]).then((savedAt) => {
        setLocalCacheStatus((prev) => ({
          ...prev,
          cachedPeerCount: cachedCount,
          lastSavedAt: savedAt ?? new Date().toISOString(),
          source: 'indexeddb',
        }));
      });
    }
    setPeerImportNotice({
      kind: 'success',
      message: `Imported ${result.weeklyPrices.length} weekly price bars for ${result.ticker} from CSV (${result.dateRangeLabel}) and saved locally.`,
    });
  };

  const handleHtmlImportSuccess = (result: {
    peers: CompanyPeerData[];
    warnings: string[];
    errors: PeerFetchError[];
  }) => {
    const importedTickers = result.peers.map((p) => p.ticker);
    const mergedTickers = Array.from(new Set([...tickers, ...importedTickers])).slice(0, 15);
    const allowedSet = new Set(mergedTickers);

    const byTicker = new Map<string, CompanyPeerData>();
    for (const existing of peersRef.current) {
      if (allowedSet.has(existing.ticker)) {
        byTicker.set(existing.ticker, existing);
      }
    }
    for (const imported of result.peers) {
      if (allowedSet.has(imported.ticker)) {
        byTicker.set(imported.ticker, imported);
      }
    }

    const nextPeers = orderPeersByTickers(Array.from(byTicker.values()), mergedTickers);
    peersRef.current = nextPeers;
    setTickers(mergedTickers);
    setPeers(nextPeers);
    setIsLauncherOpen(false);
    setValidationError(null);

    if (result.peers.length > 0) {
      const cacheCopy = { ...localCacheByTickerRef.current };
      for (const p of result.peers) {
        cacheCopy[p.ticker] = p;
      }
      localCacheByTickerRef.current = cacheCopy;
      setCachedPeersByTicker(cacheCopy);
      const cachedCount = Object.keys(cacheCopy).length;
      void savePeersToLocalDb(result.peers).then((savedAt) => {
        setLocalCacheStatus((prev) => ({
          ...prev,
          cachedPeerCount: cachedCount,
          lastSavedAt: savedAt ?? new Date().toISOString(),
          source: 'indexeddb',
        }));
      });
    }
    void saveActiveTickersToLocalDb(mergedTickers);

    const importedSet = new Set(importedTickers);
    setFetchErrors((prev) => [
      ...prev.filter((err) => allowedSet.has(err.ticker) && !importedSet.has(err.ticker)),
      ...result.errors,
    ]);

    if (importedTickers[0] && allowedSet.has(importedTickers[0])) {
      setFocalTicker(importedTickers[0]);
      if (soloTicker !== null && nextPeers.length > 1) {
        setSoloTicker(importedTickers[0]);
      }
    }

    const screenerOnlyTickers = result.peers
      .filter((p) => p.priceHistoryStatus === 'unavailable')
      .map((p) => p.ticker);
    const withPricesTickers = result.peers
      .filter((p) => p.priceHistoryStatus !== 'unavailable')
      .map((p) => p.ticker);

    if (screenerOnlyTickers.length > 0 || result.warnings.length > 0) {
      const parts: string[] = [];
      if (withPricesTickers.length > 0) {
        parts.push(
          `Imported ${withPricesTickers.join(', ')} from saved Screener HTML with live weekly prices.`,
        );
      }
      if (screenerOnlyTickers.length > 0) {
        parts.push(
          `Imported ${screenerOnlyTickers.join(', ')} in Screener-only fundamentals mode (live weekly prices unavailable — use Price CSV to add prices).`,
        );
      }
      setPeerImportNotice({
        kind: 'warning',
        message: parts.join(' ') || result.warnings.join(' '),
      });
    } else {
      setPeerImportNotice({
        kind: 'success',
        message: `Imported ${importedTickers.join(', ')} from saved Screener.in HTML with live 5Y weekly prices.`,
      });
    }
  };

  const handleFocusPeer = (ticker: string) => {
    setFocalTicker(ticker);
    if (soloTicker !== null && peers.length > 1) {
      setSoloTicker(ticker);
    }
  };

  const handleSelectSolo = (ticker: string | null) => {
    if (!ticker || peers.length <= 1) {
      setSoloTicker(null);
      return;
    }
    setSoloTicker(ticker);
    setFocalTicker(ticker);
  };

  const handleToggleFairComparison = () => {
    setFairComparison((prev) => {
      const next = !prev;
      if (next) setMultiYAxis(false);
      return next;
    });
  };

  const handleToggleMultiYAxis = () => {
    setMultiYAxis((prev) => {
      const next = !prev;
      if (next) setFairComparison(false);
      return next;
    });
  };

  const handleTogglePeerVisibility = (ticker: string) => {
    if (soloTicker !== null) {
      // In Solo mode, clicking another peer switches Solo directly to that stock
      if (soloTicker !== ticker) {
        setSoloTicker(ticker);
        setFocalTicker(ticker);
      }
      return;
    }
    setHiddenTickers((prev) => {
      const copy = new Set(prev);
      if (copy.has(ticker)) {
        copy.delete(ticker);
      } else if (copy.size < peers.length - 1) {
        copy.add(ticker);
      }
      return copy;
    });
  };

  const handlePaneMetricChange = (paneId: string, metric: MetricKey) => {
    setHasCustomizedPanes(true);
    setPanes((prev) => prev.map((p) => (p.id === paneId ? { ...p, metric } : p)));
  };

  const handleAddPane = () => {
    setHasCustomizedPanes(true);
    setPanes((prev) => {
      const validKeys = new Set(availableMetrics.map((m) => m.key));
      const used = new Set(prev.map((p) => p.metric));
      const candidates = EXTRA_PANE_DEFAULTS.filter((m) => validKeys.size === 0 || validKeys.has(m));
      const pool = candidates.length > 0 ? candidates : availableMetrics.map((m) => m.key);
      const nextMetric =
        pool.find((m) => !used.has(m)) ??
        availableMetrics.find((m) => !used.has(m.key))?.key ??
        pool[prev.length % Math.max(1, pool.length)] ??
        'q_sales';
      return [...prev, { id: `pane-${Date.now()}-${prev.length}`, metric: nextMetric }];
    });
  };

  const handleRemovePane = (paneId: string) => {
    setHasCustomizedPanes(true);
    setPanes((prev) => (prev.length <= 2 ? prev : prev.filter((p) => p.id !== paneId)));
  };

  const handleMovePane = (paneId: string, direction: 'up' | 'down') => {
    setHasCustomizedPanes(true);
    setPanes((prev) => {
      const idx = prev.findIndex((p) => p.id === paneId);
      if (idx < 0) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleReorderPanes = (fromIdx: number, toIdx: number) => {
    setHasCustomizedPanes(true);
    setPanes((prev) => {
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleResetDefaultPanes = () => {
    setHasCustomizedPanes(false);
    setPanes(defaultPanesForBasket.map((p) => ({ ...p })));
  };

  const isDefaultPanes = useMemo(
    () =>
      panes.length === defaultPanesForBasket.length &&
      panes.every((p, idx) => p.metric === defaultPanesForBasket[idx]?.metric),
    [panes, defaultPanesForBasket],
  );

  const handleOpenExternalPrompt = useCallback(
    (ticker?: string, reason?: string, scope: 'single' | 'batch' = 'single') => {
      setExternalPromptModal({
        open: true,
        ticker: ticker ?? focalTicker ?? peers[0]?.ticker ?? null,
        scope,
        apiErrorReason: reason ?? null,
      });
    },
    [focalTicker, peers],
  );

  const handleFetchGuidance = useCallback(
    async (
      peer: CompanyPeerData,
      refresh = false,
      autoOpenOnError = true,
    ): Promise<{ ok: boolean; error?: string }> => {
      setGuidanceLoading((prev) => ({ ...prev, [peer.ticker]: true }));
      setGuidanceErrors((prev) => {
        const next = { ...prev };
        delete next[peer.ticker];
        return next;
      });

      const baseline = getLatestTtmBaseline(peer);
      const recentQuarters = extractRecentQuartersForApi(peer);
      const latestFyLabel = getLatestFyLabel(peer);

      try {
        const res = await fetch('/api/guidance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ticker: peer.ticker,
            companyName: peer.companyName,
            ttmSalesCr: baseline.sales,
            ttmOpmPct: baseline.opmPct,
            ttmNetProfitCr: baseline.netProfit,
            ttmEps: baseline.eps,
            latestPrice: peer.latestPrice,
            recentQuarters,
            latestFyLabel,
            refresh,
          }),
        });

        const data = (await res.json()) as ManagementGuidance & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Guidance extraction failed (HTTP ${res.status}).`);
        }

        const normalized = normalizeManagementGuidance(data);
        setGuidanceByTicker((prev) => ({
          ...prev,
          [peer.ticker]: mergeManagementGuidance(prev[peer.ticker], normalized),
        }));
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to extract management guidance right now.';
        setGuidanceErrors((prev) => ({ ...prev, [peer.ticker]: msg }));
        if (autoOpenOnError) {
          setExternalPromptModal({
            open: true,
            ticker: peer.ticker,
            scope: 'single',
            apiErrorReason: msg,
          });
        }
        return { ok: false, error: msg };
      } finally {
        setGuidanceLoading((prev) => ({ ...prev, [peer.ticker]: false }));
      }
    },
    [],
  );

  const handleExtractAllGuidance = async () => {
    let firstFailure: { ticker: string; error: string } | null = null;
    let failedCount = 0;

    // Run sequentially in small batches of 2 so search grounding remains responsive
    for (let i = 0; i < peers.length; i += 2) {
      const batch = peers.slice(i, i + 2);
      const results = await Promise.all(
        batch.map(async (p) => ({
          ticker: p.ticker,
          res: await handleFetchGuidance(p, false, false),
        })),
      );
      for (const item of results) {
        if (!item.res.ok) {
          failedCount++;
          if (!firstFailure) {
            firstFailure = {
              ticker: item.ticker,
              error: item.res.error || 'Live guidance API unavailable.',
            };
          }
        }
      }
    }

    if (firstFailure) {
      setExternalPromptModal({
        open: true,
        ticker: firstFailure.ticker,
        scope: failedCount > 1 && peers.length > 1 ? 'batch' : 'single',
        apiErrorReason: firstFailure.error,
      });
    }
  };

  const handleAddGuidanceEntry = (
    peer: CompanyPeerData,
    input: NewGuidanceEntryInput,
  ) => {
    const periodEndDate = resolveGuidancePeriodDate(input.periodLabel, input.frequency);
    const isHistorical = isHistoricalPeriodForPeer(
      peer,
      input.metric,
      periodEndDate,
      input.frequency,
    );
    const range = normalizeGuidanceRange(input.low, input.high, input.mid, input.rawPhrase);

    const initialSnapshot: GuidanceRevisionSnapshot = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      asOfQuarter: input.asOfQuarter,
      reportedDate: input.reportedDate,
      low: range.low,
      mid: range.mid,
      high: range.high,
      ...(range.rawPhrase ? { rawPhrase: range.rawPhrase } : {}),
      direction: 'initial',
      guidanceBasis: input.guidanceBasis,
      ...(input.derivationBasis ? { derivationBasis: input.derivationBasis } : {}),
      speaker: input.speaker,
      ...(input.speakerName ? { speakerName: input.speakerName } : {}),
      ...(input.speakerDesignation ? { speakerDesignation: input.speakerDesignation } : {}),
      sourceType: input.sourceType,
      sourceTitle: input.sourceTitle,
      ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
      quote: input.quote,
    };

    const newEntry: GuidancePeriodEntry = {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      metric: input.metric,
      frequency: input.frequency,
      periodLabel: input.periodLabel,
      periodEndDate,
      valueType: input.valueType,
      currentRange: range,
      isHistorical,
      guidanceBasis: input.guidanceBasis,
      ...(input.derivationBasis ? { derivationBasis: input.derivationBasis } : {}),
      derivedFromDriverIds: input.derivedFromDriverIds,
      revisions: [initialSnapshot],
    };

    setGuidanceByTicker((prev) => {
      const existing = prev[peer.ticker];
      const base: ManagementGuidance = existing
        ? {
            ...existing,
            entries: [...existing.entries, newEntry],
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          }
        : {
            ticker: peer.ticker,
            companyName: peer.companyName,
            horizonLabel: input.periodLabel,
            targets: {
              salesGrowthPct: null,
              opmPct: null,
              netProfitGrowthPct: null,
              epsTarget: null,
            },
            entries: [newEntry],
            drivers: [],
            statements: [],
            sources: [],
            sourceSummary: `${input.asOfQuarter} · ${input.sourceTitle}`,
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          };

      return {
        ...prev,
        [peer.ticker]: syncGuidanceSummaryFromEntries(base),
      };
    });
  };

  const handleAppendRevision = (
    ticker: string,
    entryId: string,
    snapshotInput: Omit<GuidanceRevisionSnapshot, 'id' | 'direction'>,
  ) => {
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const updatedEntries = existing.entries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const newSnap: GuidanceRevisionSnapshot = {
          ...snapshotInput,
          id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          direction: 'initial',
        };
        const ordered = recomputeRevisionDirections([...entry.revisions, newSnap]);
        const latest = ordered[ordered.length - 1];
        const nextBasis = latest.guidanceBasis ?? entry.guidanceBasis ?? 'direct';
        const nextDerivation = latest.derivationBasis || entry.derivationBasis;
        return {
          ...entry,
          guidanceBasis: nextBasis,
          ...(nextDerivation ? { derivationBasis: nextDerivation } : {}),
          currentRange: normalizeGuidanceRange(
            latest.low,
            latest.high,
            latest.mid,
            latest.rawPhrase ?? entry.currentRange.rawPhrase,
          ),
          revisions: ordered,
        };
      });

      return {
        ...prev,
        [ticker]: syncGuidanceSummaryFromEntries({
          ...existing,
          entries: updatedEntries,
          extractedAt: new Date().toISOString(),
          isUserCustomized: true,
        }),
      };
    });
  };

  const handleDeleteGuidanceEntry = (ticker: string, entryId: string) => {
    if (activeTrailSelection?.ticker === ticker && activeTrailSelection?.entryId === entryId) {
      setActiveTrailSelection(null);
    }
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const remaining = existing.entries.filter((e) => e.id !== entryId);
      const nextGuidance = syncGuidanceSummaryFromEntries({
        ...existing,
        entries: remaining,
        // Clear legacy summary targets if all structured entries were removed
        ...(remaining.length === 0
          ? {
              targets: {
                salesGrowthPct: null,
                opmPct: null,
                netProfitGrowthPct: null,
                epsTarget: null,
              },
            }
          : {}),
      });

      return { ...prev, [ticker]: nextGuidance };
    });
  };

  const handleAddGuidanceDriver = (
    peer: CompanyPeerData,
    input: NewGuidanceDriverInput,
  ) => {
    const newDriver: GuidanceDriverReference = {
      id: `drv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...input,
    };

    setGuidanceByTicker((prev) => {
      const existing = prev[peer.ticker];
      const base: ManagementGuidance = existing
        ? {
            ...existing,
            drivers: [...existing.drivers, newDriver],
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          }
        : {
            ticker: peer.ticker,
            companyName: peer.companyName,
            horizonLabel: 'FY27E',
            targets: {
              salesGrowthPct: null,
              opmPct: null,
              netProfitGrowthPct: null,
              epsTarget: null,
            },
            entries: [],
            drivers: [newDriver],
            statements: [],
            sources: [],
            sourceSummary: `${input.sourceTitle} (${input.sourceDate})`,
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          };

      return {
        ...prev,
        [peer.ticker]: syncGuidanceSummaryFromEntries(base),
      };
    });
  };

  const handleDeleteGuidanceDriver = (ticker: string, driverId: string) => {
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const nextDrivers = existing.drivers.filter((d) => d.id !== driverId);
      const nextEntries = existing.entries.map((entry) => ({
        ...entry,
        derivedFromDriverIds: entry.derivedFromDriverIds.filter((id) => id !== driverId),
      }));

      return {
        ...prev,
        [ticker]: syncGuidanceSummaryFromEntries({
          ...existing,
          drivers: nextDrivers,
          entries: nextEntries,
        }),
      };
    });
  };

  const handleSaveWorkspaceJson = () => {
    const mergedPeersByTicker: Record<string, CompanyPeerData> = {
      ...localCacheByTickerRef.current,
    };
    for (const peer of peersRef.current) {
      mergedPeersByTicker[peer.ticker] = peer;
    }

    const jsonText = createWorkspaceExportJson({
      activeTickers: tickers,
      peersByTicker: mergedPeersByTicker,
      guidanceByTicker,
      savedPeerLists,
    });
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `equitypeerpace-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    const peerCount = Object.keys(mergedPeersByTicker).length;
    setPeerImportNotice({
      kind: 'success',
      message: `Saved EquityPeerPace workspace JSON (${peerCount} ${
        peerCount === 1 ? 'stock' : 'stocks'
      }, ${savedPeerLists.length} peer ${
        savedPeerLists.length === 1 ? 'list' : 'lists'
      }, and guidance history) to your computer.`,
    });
  };

  const handleExportHtmlSnapshot = () => {
    const activePeers = peersRef.current;
    if (activePeers.length === 0) return;

    const exportedAt = new Date().toISOString();
    const html = generateReadOnlySnapshotHtml({
      peers: activePeers,
      panes,
      timeframe,
      fairComparison,
      multiYAxis,
      reportingLagDays,
      focalTicker,
      soloTicker: activeSoloTicker,
      hiddenTickers: Array.from(hiddenTickers),
      showGuidanceOverlay,
      guidanceByTicker,
      exportedAt,
    });

    const filename = getSnapshotExportFilename(
      activePeers.map((p) => p.ticker),
      exportedAt,
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setPeerImportNotice({
      kind: 'success',
      message: `Exported self-contained read-only HTML snapshot (${filename}) for ${activePeers.length} ${
        activePeers.length === 1 ? 'stock' : 'stocks'
      } and ${panes.length} interactive chart panes.`,
    });
  };

  const handleLoadWorkspaceJson = (rawJsonText: string) => {
    try {
      const parsed = parseWorkspaceImportJson(rawJsonText);
      setValidationError(null);

      let nextSavedListsCount = savedPeerLists.length;
      if (parsed.savedListCount > 0) {
        const mergedById = new Map<string, SavedPeerList>();
        for (const existing of savedPeerLists) {
          mergedById.set(existing.id, existing);
        }
        for (const importedList of parsed.savedPeerLists) {
          mergedById.set(importedList.id, importedList);
        }
        const mergedLists = sortSavedPeerLists(Array.from(mergedById.values()));
        nextSavedListsCount = mergedLists.length;
        setSavedPeerLists(mergedLists);
        void saveAllPeerListsToLocalDb(parsed.savedPeerLists);
      }

      // Merge imported stocks into local IndexedDB cache
      if (parsed.peerCount > 0) {
        const mergedCache: Record<string, CompanyPeerData> = {
          ...localCacheByTickerRef.current,
          ...parsed.peersByTicker,
        };
        localCacheByTickerRef.current = mergedCache;
        setCachedPeersByTicker(mergedCache);

        const nextTickers =
          parsed.activeTickers.length > 0 ? parsed.activeTickers : Object.keys(parsed.peersByTicker);
        const orderedPeers = orderPeersByTickers(Object.values(mergedCache), nextTickers);

        abortControllerRef.current?.abort();
        activeRequestIdRef.current++;
        setIsLoadingPeers(false);
        setFetchProgress(IDLE_PROGRESS_STATE);
        setFetchErrors([]);
        setHiddenTickers(new Set());
        setSoloTicker(null);
        setTickers(nextTickers);
        peersRef.current = orderedPeers;
        setPeers(orderedPeers);
        setFocalTicker(orderedPeers[0]?.ticker ?? nextTickers[0] ?? null);
        setIsLauncherOpen(false);

        const totalCached = Object.keys(mergedCache).length;
        void Promise.all([
          savePeersToLocalDb(Object.values(parsed.peersByTicker)),
          saveActiveTickersToLocalDb(nextTickers),
        ]).then(([savedAt]) => {
          setLocalCacheStatus({
            cachedPeerCount: totalCached,
            savedListCount: nextSavedListsCount,
            lastSavedAt: savedAt ?? new Date().toISOString(),
            source: 'imported',
          });
        });
      } else if (parsed.savedListCount > 0) {
        setLocalCacheStatus((prev) => ({
          ...prev,
          savedListCount: nextSavedListsCount,
          lastSavedAt: new Date().toISOString(),
          source: 'imported',
        }));
      }

      if (parsed.guidanceCount > 0) {
        setGuidanceByTicker((prev) => ({
          ...prev,
          ...parsed.guidanceByTicker,
        }));
      }

      const parts: string[] = [];
      if (parsed.peerCount > 0) {
        parts.push(`${parsed.peerCount} ${parsed.peerCount === 1 ? 'stock' : 'stocks'}`);
      }
      if (parsed.savedListCount > 0) {
        parts.push(
          `${parsed.savedListCount} saved peer ${parsed.savedListCount === 1 ? 'list' : 'lists'}`,
        );
      }
      if (parsed.guidanceCount > 0) {
        parts.push(
          `${parsed.guidanceCount} guidance ${parsed.guidanceCount === 1 ? 'record' : 'records'}`,
        );
      }

      setPeerImportNotice({
        kind: 'success',
        message: `Loaded EquityPeerPace workspace: ${parts.join(', ')} saved locally.`,
      });
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to load workspace JSON file.',
      );
    }
  };

  const handleExportGuidanceJson = () => {
    const jsonText = createGuidanceExportJson(guidanceByTicker);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `equitypeerpace-guidance-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const applyParsedGuidanceImport = (result: ParsedExternalGuidanceResult) => {
    setGuidanceByTicker((prev) => {
      const next = { ...prev };
      for (const [ticker, incoming] of Object.entries(result.guidanceByTicker)) {
        next[ticker] = mergeManagementGuidance(prev[ticker], incoming);
      }
      return next;
    });
    // Clear any stale API errors for tickers that were just imported
    setGuidanceErrors((prev) => {
      const next = { ...prev };
      for (const ticker of Object.keys(result.guidanceByTicker)) {
        delete next[ticker];
      }
      return next;
    });
    const tickersImported = Object.keys(result.guidanceByTicker);
    // Focus the first imported ticker if it belongs to the currently loaded peer basket
    const firstMatched = tickersImported.find((t) => peers.some((p) => p.ticker === t));
    if (firstMatched) {
      handleFocusPeer(firstMatched);
    }
  };

  const handleImportGuidanceJson = (rawJsonText: string): { importedCount: number } => {
    const result = parseExternalLlmGuidanceText(rawJsonText, {
      fallbackTicker: focalTicker ?? peers[0]?.ticker,
      peers,
    });
    applyParsedGuidanceImport(result);
    return { importedCount: result.importedCount };
  };

  const handleConfirmExternalLlmImport = (result: ParsedExternalGuidanceResult) => {
    applyParsedGuidanceImport(result);
    const tickerList = result.summaries.map((s) => s.ticker).join(', ');
    setExternalImportNotice({
      kind: 'success',
      message: `Imported guidance for ${result.importedCount} ${
        result.importedCount === 1 ? 'stock' : 'stocks'
      } (${tickerList}) into local storage and charts.`,
    });
  };

  const isExtractingAny = Object.values(guidanceLoading).some(Boolean);
  const activeSoloTicker =
    soloTicker && peers.length > 1 && peers.some((p) => p.ticker === soloTicker)
      ? soloTicker
      : null;
  const visiblePeerCount = activeSoloTicker
    ? 1
    : peers.filter((p) => !hiddenTickers.has(p.ticker)).length;
  const isSingleVisible = visiblePeerCount === 1;

  // Resolve active slide-over drawer context
  const drawerContext = useMemo(() => {
    if (!activeTrailSelection) return null;
    const peer = peers.find((p) => p.ticker === activeTrailSelection.ticker) ?? null;
    const guidance = guidanceByTicker[activeTrailSelection.ticker] ?? null;
    if (!peer || !guidance) return null;
    const entry = guidance.entries.find((e) => e.id === activeTrailSelection.entryId) ?? null;
    if (!entry) return null;

    const linkedDriverIdSet = new Set(entry.derivedFromDriverIds);
    const linkedDrivers = guidance.drivers.filter(
      (d) => linkedDriverIdSet.has(d.id) || d.targetMetrics.includes(entry.metric),
    );
    return { peer, guidance, entry, linkedDrivers };
  }, [activeTrailSelection, peers, guidanceByTicker]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col overflow-x-clip transition-colors">
      <TopBar
        onExtractAllGuidance={() => void handleExtractAllGuidance()}
        onOpenDocs={() => setIsDocsOpen(true)}
        isExtractingAny={isExtractingAny}
        peerCount={peers.length}
      />

      <PeerBasketBar
        tickers={tickers}
        peers={peers}
        cachedPeersByTicker={cachedPeersByTicker}
        savedPeerLists={savedPeerLists}
        activeListId={activeListId}
        isLauncherOpen={isLauncherOpen}
        fetchErrors={fetchErrors}
        validationError={validationError}
        importNotice={peerImportNotice}
        isLoading={isLoadingPeers}
        timeframe={timeframe}
        fairComparison={fairComparison}
        multiYAxis={multiYAxis}
        isSingleVisible={isSingleVisible}
        reportingLagEnabled={reportingLagEnabled}
        focalTicker={focalTicker}
        localCacheStatus={localCacheStatus}
        onAddTickers={handleAddTickers}
        onRemoveTicker={handleRemoveTicker}
        onClearAll={handleClearAll}
        onOpenStudyList={handleOpenStudyList}
        onToggleLauncher={() => setIsLauncherOpen((v) => !v)}
        onOpenScreenerMarket={(initialTickers) =>
          setMarketExplorerModal({ open: true, initialTickers })
        }
        onSaveCurrentBasketAsList={handleSaveCurrentBasketAsList}
        onFetchMissingTickers={handleFetchMissingTickers}
        onRefreshLive={handleRefreshLive}
        onOpenImportHtml={handleOpenImportHtml}
        onOpenImportPriceCsv={handleOpenImportPriceCsv}
        onRetryTicker={handleRetryTicker}
        onDismissImportNotice={() => setPeerImportNotice(null)}
        onTimeframeChange={setTimeframe}
        onToggleFairComparison={handleToggleFairComparison}
        onToggleMultiYAxis={handleToggleMultiYAxis}
        onToggleReportingLag={() => setReportingLagEnabled((v) => !v)}
        onFocalTickerChange={handleFocusPeer}
        onSaveWorkspaceJson={handleSaveWorkspaceJson}
        onLoadWorkspaceJson={handleLoadWorkspaceJson}
        onExportHtmlSnapshot={handleExportHtmlSnapshot}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        <FetchProgressBanner progress={fetchProgress} onStop={handleStopFetching} />

        {isLoadingPeers && peers.length === 0 ? (
          /* Clean Skeleton Loading State shown only while an explicitly triggered study fetch resolves its first stock */
          <div className="space-y-6" aria-busy="true" aria-label="Loading live peer financial data">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 space-y-3">
              <div className="h-5 w-64 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-[290px] w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse" />
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 space-y-3">
              <div className="h-5 w-52 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-[195px] w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse" />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="h-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 animate-pulse" />
              <div className="h-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 animate-pulse" />
            </div>
          </div>
        ) : isLauncherOpen || peers.length === 0 ? (
          <PeerStudyLauncher
            savedPeerLists={savedPeerLists}
            cachedPeersByTicker={cachedPeersByTicker}
            guidanceByTicker={guidanceByTicker}
            activeStudyPeerCount={peers.length}
            onReturnToActiveStudy={peers.length > 0 ? () => setIsLauncherOpen(false) : undefined}
            onOpenScreenerMarket={(initialTickers) =>
              setMarketExplorerModal({ open: true, initialTickers })
            }
            onOpenStudyList={handleOpenStudyList}
            onCreatePeerList={handleCreatePeerList}
            onUpdatePeerList={handleUpdatePeerList}
            onDeletePeerList={handleDeletePeerList}
            onDuplicatePeerList={handleDuplicatePeerList}
            onTogglePinPeerList={handleTogglePinPeerList}
            onLoadWorkspaceJson={handleLoadWorkspaceJson}
            onOpenImportHtml={() => handleOpenImportHtml()}
          />
        ) : (
          <>
            <MultiPaneCharts
              peers={peers}
              panes={panes}
              timeframe={timeframe}
              fairComparison={fairComparison}
              multiYAxis={multiYAxis}
              reportingLagDays={reportingLagDays}
              focalTicker={focalTicker}
              soloTicker={activeSoloTicker}
              hiddenTickers={hiddenTickers}
              guidanceByTicker={guidanceByTicker}
              showGuidanceOverlay={showGuidanceOverlay}
              onToggleGuidanceOverlay={() => setShowGuidanceOverlay((v) => !v)}
              onOpenGuidanceTrail={(ticker, entryId) =>
                setActiveTrailSelection({ ticker, entryId })
              }
              onTogglePeerVisibility={handleTogglePeerVisibility}
              onSelectSolo={handleSelectSolo}
              onPaneMetricChange={handlePaneMetricChange}
              onAddPane={handleAddPane}
              onRemovePane={handleRemovePane}
              onMovePane={handleMovePane}
              onReorderPanes={handleReorderPanes}
              isDefaultPanes={isDefaultPanes}
              onResetDefaultPanes={handleResetDefaultPanes}
            />

            <PeerComparisonMatrix
              peers={peers}
              credibilityByTicker={credibilityByTicker}
              focalTicker={focalTicker}
              onFocusPeer={handleFocusPeer}
            />

            <GuidanceSection
              peers={peers}
              guidanceByTicker={guidanceByTicker}
              credibilityByTicker={credibilityByTicker}
              guidanceLoading={guidanceLoading}
              guidanceErrors={guidanceErrors}
              focalTicker={focalTicker}
              onFocusPeer={handleFocusPeer}
              onFetchGuidance={(peer, refresh) => void handleFetchGuidance(peer, refresh)}
              onAddGuidanceEntry={handleAddGuidanceEntry}
              onDeleteGuidanceEntry={handleDeleteGuidanceEntry}
              onAddGuidanceDriver={handleAddGuidanceDriver}
              onDeleteGuidanceDriver={handleDeleteGuidanceDriver}
              onOpenGuidanceTrail={(ticker, entryId) =>
                setActiveTrailSelection({ ticker, entryId })
              }
              onExportGuidanceJson={handleExportGuidanceJson}
              onImportGuidanceJson={handleImportGuidanceJson}
              onOpenExternalPrompt={(ticker, reason) =>
                handleOpenExternalPrompt(ticker, reason, 'single')
              }
              externalNotice={externalImportNotice}
              onDismissExternalNotice={() => setExternalImportNotice(null)}
            />

            <ScreenerTables
              peers={peers}
              activeTicker={focalTicker}
              projectedColumnsByTicker={projectedColumnsByTicker}
              onSelectTicker={handleFocusPeer}
            />
          </>
        )}
      </main>

      {drawerContext && (
        <GuidanceTrailDrawer
          peer={drawerContext.peer}
          entry={drawerContext.entry}
          allEntries={drawerContext.guidance.entries}
          linkedDrivers={drawerContext.linkedDrivers}
          onClose={() => setActiveTrailSelection(null)}
          onAppendRevision={handleAppendRevision}
        />
      )}

      <ExternalLlmPromptModal
        isOpen={externalPromptModal.open}
        peers={peers}
        initialTicker={externalPromptModal.ticker}
        initialScope={externalPromptModal.scope}
        apiErrorReason={externalPromptModal.apiErrorReason}
        existingGuidanceByTicker={guidanceByTicker}
        onClose={() =>
          setExternalPromptModal((prev) => ({
            ...prev,
            open: false,
            apiErrorReason: null,
          }))
        }
        onConfirmImport={handleConfirmExternalLlmImport}
      />

      <ImportScreenerHtmlModal
        isOpen={htmlImportModal.open}
        targetTicker={htmlImportModal.targetTicker}
        maxAdditionalSlots={Math.max(0, 15 - tickers.length)}
        existingTickers={tickers}
        onClose={() => setHtmlImportModal({ open: false, targetTicker: null })}
        onImportSuccess={handleHtmlImportSuccess}
      />

      <ImportPriceCsvModal
        isOpen={priceCsvModal.open}
        peers={peers}
        targetTicker={priceCsvModal.targetTicker}
        onClose={() => setPriceCsvModal({ open: false, targetTicker: null })}
        onImportSuccess={handlePriceCsvImportSuccess}
      />

      <ScreenerMarketExplorerModal
        isOpen={marketExplorerModal.open}
        cachedPeersByTicker={cachedPeersByTicker}
        initialTickers={marketExplorerModal.initialTickers}
        onClose={() => setMarketExplorerModal({ open: false })}
        onSavePeerList={handleSaveFromMarketExplorer}
      />

      <DocumentationModal
        isOpen={isDocsOpen}
        onClose={() => setIsDocsOpen(false)}
      />

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-12 transition-colors">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            EquityPeerPace · Stocks &amp; guidance saved locally in browser IndexedDB (portable JSON
            backup supported)
          </span>
          <span>
            Data sources: Yahoo Finance (Moneycontrol / Groww backup) · Screener.in (1st-level
            financials)
          </span>
        </div>
      </footer>
    </div>
  );
}
