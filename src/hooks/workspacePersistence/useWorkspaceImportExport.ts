import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  ImportPriceCsvResponse,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerFetchError,
  PeerFetchProgressState,
  SavedPeerList,
  TimeframeRange,
} from '../../types/financial.ts';
import {
  createWorkspaceExportJson,
  parseWorkspaceImportJson,
  saveActiveTickersToLocalDb,
  saveAllPeerListsToLocalDb,
  savePeersToLocalDb,
  sortSavedPeerLists,
} from '../../utils/localWorkspaceDb.ts';
import { isFullCachedPeer } from '../../utils/stockSummaryHydration.ts';
import { IDLE_PROGRESS_STATE, orderPeersByTickers } from '../../utils/appWorkspaceHelpers.ts';
import { triggerBlobDownload } from './persistenceHelpers.ts';
import {
  applyPriceCsvToPeers,
  formatWorkspaceLoadSummary,
  mergeHtmlImportPeers,
} from './importExportHelpers.ts';

export interface UseWorkspaceImportExportParams {
  tickers: string[];
  panes: ChartPaneConfig[];
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagDays: number;
  showGuidanceOverlay: boolean;
  focalTicker: string | null;
  soloTicker: string | null;
  hiddenTickers: Set<string>;
  customMetrics: CustomFormulaMetric[];
  savedPeerLists: SavedPeerList[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  activeRequestIdRef: MutableRefObject<number>;
  abortControllerRef: MutableRefObject<AbortController | null>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  localOnlyDataRef: MutableRefObject<{
    peers: Record<string, CompanyPeerData>;
    guidance: Record<string, ManagementGuidance>;
    lists: SavedPeerList[];
  }>;
  setTickers: Dispatch<SetStateAction<string[]>>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setSavedPeerLists: Dispatch<SetStateAction<SavedPeerList[]>>;
  setGuidanceByTicker: Dispatch<SetStateAction<Record<string, ManagementGuidance>>>;
  setHiddenTickers: Dispatch<SetStateAction<Set<string>>>;
  setSoloTicker: Dispatch<SetStateAction<string | null>>;
  setFocalTicker: Dispatch<SetStateAction<string | null>>;
  setIsLauncherOpen: Dispatch<SetStateAction<boolean>>;
  setIsLoadingPeers: Dispatch<SetStateAction<boolean>>;
  setFetchProgress: Dispatch<SetStateAction<PeerFetchProgressState>>;
  setFetchErrors: Dispatch<SetStateAction<PeerFetchError[]>>;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setAdminStatus: Dispatch<SetStateAction<AdminAuthStatus>>;
  setUnsyncedLocalCount: Dispatch<SetStateAction<number>>;
  requireAdminThen: (reason: string, action: (token: string) => void) => void;
}

export function createWorkspaceImportExportHandlers(params: UseWorkspaceImportExportParams) {
  const {
    tickers, panes, timeframe, fairComparison, multiYAxis, reportingLagDays,
    showGuidanceOverlay, focalTicker, soloTicker, hiddenTickers, customMetrics,
    savedPeerLists, guidanceByTicker, activeRequestIdRef, abortControllerRef,
    peersRef, localCacheByTickerRef, localOnlyDataRef, setTickers, setPeers,
    setCachedPeersByTicker, setSavedPeerLists, setGuidanceByTicker,
    setHiddenTickers, setSoloTicker, setFocalTicker, setIsLauncherOpen,
    setIsLoadingPeers, setFetchProgress, setFetchErrors, setValidationError,
    setPeerImportNotice, setLocalCacheStatus, setAdminStatus,
    setUnsyncedLocalCount, requireAdminThen,
  } = params;
  const handleSyncLocalToDb = () => {
    requireAdminThen(
      'Admin access is required to copy browser-cached stocks, guidance, and peer lists into the shared database.',
      (token) => {
        void (async () => {
          try {
            const payload = localOnlyDataRef.current;
            const res = await fetch('/api/db/import-local', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                peers: payload.peers,
                guidanceByTicker: payload.guidance,
                savedPeerLists: payload.lists,
              }),
            });
            const data = (await res.json()) as {
              importedStocks?: number;
              importedGuidance?: number;
              importedLists?: number;
              adminStatus?: AdminAuthStatus;
              error?: string;
            };
            if (!res.ok) {
              throw new Error(data.error || 'Failed to sync local data into database.');
            }
            if (data.adminStatus) {
              setAdminStatus(data.adminStatus);
            }
            localOnlyDataRef.current = { peers: {}, guidance: {}, lists: [] };
            setUnsyncedLocalCount(0);
            setPeerImportNotice({
              kind: 'success',
              message: `Synced ${data.importedStocks ?? 0} stocks, ${data.importedGuidance ?? 0} guidance records, and ${data.importedLists ?? 0} peer lists from browser IndexedDB into shared DB.`,
            });
          } catch (err) {
            setValidationError(
              err instanceof Error ? err.message : 'Unable to sync local data to database.',
            );
          }
        })();
      },
    );
  };

  const handlePriceCsvImportSuccess = (result: ImportPriceCsvResponse) => {
    const { nextPeers, updatedPeer, message } = applyPriceCsvToPeers(peersRef.current, result);
    peersRef.current = nextPeers;
    setPeers(nextPeers);
    setFocalTicker(result.ticker);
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
    setPeerImportNotice({ kind: 'success', message });
  };

  const handleHtmlImportSuccess = (result: {
    peers: CompanyPeerData[];
    warnings: string[];
    errors: PeerFetchError[];
  }) => {
    const { importedTickers, mergedTickers, allowedSet, nextPeers, notice } =
      mergeHtmlImportPeers(tickers, peersRef.current, result);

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

    setPeerImportNotice(notice);
  };

  const handleSaveWorkspaceJson = () => {
    const mergedPeersByTicker: Record<string, CompanyPeerData> = {};
    for (const [ticker, peer] of Object.entries(localCacheByTickerRef.current)) {
      if (isFullCachedPeer(peer)) {
        mergedPeersByTicker[ticker] = peer;
      }
    }
    for (const peer of peersRef.current) {
      mergedPeersByTicker[peer.ticker] = peer;
    }

    const jsonText = createWorkspaceExportJson({
      activeTickers: tickers,
      peersByTicker: mergedPeersByTicker,
      guidanceByTicker,
      savedPeerLists,
    });
    triggerBlobDownload(
      new Blob([jsonText], { type: 'application/json' }),
      `equitypeerpace-workspace-${new Date().toISOString().slice(0, 10)}.json`,
    );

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

    const activeSoloTicker =
      soloTicker && activePeers.length > 1 && activePeers.some((p) => p.ticker === soloTicker)
        ? soloTicker
        : null;

    const exportedAt = new Date().toISOString();
    void import('../../utils/htmlSnapshotExport.ts')
      .then(({ generateReadOnlySnapshotHtml, getSnapshotExportFilename }) => {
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
          customMetrics,
          exportedAt,
        });

        const filename = getSnapshotExportFilename(
          activePeers.map((p) => p.ticker),
          exportedAt,
        );
        triggerBlobDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), filename);

        setPeerImportNotice({
          kind: 'success',
          message: `Exported self-contained read-only HTML snapshot (${filename}) for ${activePeers.length} ${
            activePeers.length === 1 ? 'stock' : 'stocks'
          } and ${panes.length} interactive chart panes.`,
        });
      })
      .catch((err) => {
        setValidationError(
          err instanceof Error ? err.message : 'Unable to export HTML snapshot.',
        );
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

      if (parsed.peerCount > 0) {
        const mergedCache: Record<string, CompanyPeerData> = {
          ...localCacheByTickerRef.current,
          ...parsed.peersByTicker,
        };
        localCacheByTickerRef.current = mergedCache;
        setCachedPeersByTicker(mergedCache);

        const nextTickers =
          parsed.activeTickers.length > 0
            ? parsed.activeTickers
            : Object.keys(parsed.peersByTicker);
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

      setPeerImportNotice({
        kind: 'success',
        message: formatWorkspaceLoadSummary(parsed),
      });
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to load workspace JSON file.',
      );
    }
  };

  return {
    handleSyncLocalToDb,
    handlePriceCsvImportSuccess,
    handleHtmlImportSuccess,
    handleSaveWorkspaceJson,
    handleExportHtmlSnapshot,
    handleLoadWorkspaceJson,
  };
}
