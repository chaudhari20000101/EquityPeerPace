import type { CompanyPeerData, SavedPeerList } from '../../types/financial.ts';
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
import { formatWorkspaceLoadSummary } from './importExportHelpers.ts';
import type { UseWorkspaceImportExportParams } from './useWorkspaceImportExport.ts';

export function createWorkspaceSnapshotHandlers(params: UseWorkspaceImportExportParams) {
  const {
    tickers, panes, timeframe, fairComparison, multiYAxis, reportingLagDays,
    showGuidanceOverlay, focalTicker, soloTicker, hiddenTickers, customMetrics, radarWeights,
    thesisNotes, savedPeerLists, guidanceByTicker, activeRequestIdRef, abortControllerRef,
    peersRef, localCacheByTickerRef, setTickers, setPeers,
    setCachedPeersByTicker, setSavedPeerLists, setGuidanceByTicker,
    setHiddenTickers, setSoloTicker, setFocalTicker, setIsLauncherOpen,
    setIsLoadingPeers, setFetchProgress, setFetchErrors, setValidationError,
    setPeerImportNotice, setLocalCacheStatus,
  } = params;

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
          radarWeights,
          thesisNotes,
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
    handleSaveWorkspaceJson,
    handleExportHtmlSnapshot,
    handleLoadWorkspaceJson,
  };
}
