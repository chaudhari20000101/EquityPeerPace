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
import type { RadarMatrixPillarWeights } from '../../utils/peerRadarMatrix.ts';
import type { ThesisNotesMap } from '../../utils/researchThesis.ts';
import {
  saveActiveTickersToLocalDb,
  savePeersToLocalDb,
} from '../../utils/localWorkspaceDb.ts';
import {
  applyPriceCsvToPeers,
  mergeHtmlImportPeers,
} from './importExportHelpers.ts';
import { createWorkspaceSnapshotHandlers } from './workspaceSnapshotActions.ts';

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
  radarWeights?: RadarMatrixPillarWeights;
  thesisNotes?: ThesisNotesMap;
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
    tickers, soloTicker, peersRef, localCacheByTickerRef, localOnlyDataRef,
    setTickers, setPeers, setCachedPeersByTicker, setSoloTicker, setFocalTicker,
    setIsLauncherOpen, setFetchErrors, setValidationError, setPeerImportNotice,
    setLocalCacheStatus, setAdminStatus, setUnsyncedLocalCount, requireAdminThen,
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

  const snapshotHandlers = createWorkspaceSnapshotHandlers(params);

  return {
    handleSyncLocalToDb,
    handlePriceCsvImportSuccess,
    handleHtmlImportSuccess,
    ...snapshotHandlers,
  };
}
