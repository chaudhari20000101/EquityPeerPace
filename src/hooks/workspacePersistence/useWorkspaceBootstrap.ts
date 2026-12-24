import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  ChartPaneConfig,
  CompanyPeerData,
  LocalCacheStatusSummary,
  ManagementGuidance,
  SavedPeerList,
  TimeframeRange,
  WorkspaceBootstrapResponse,
} from '../../types/financial.ts';
import { shouldAdoptSavedChartPanes } from '../../utils/valuation.ts';
import { loadStoredGuidanceMap } from '../../utils/guidance.ts';
import {
  loadLocalWorkspaceFromDb,
  sortSavedPeerLists,
} from '../../utils/localWorkspaceDb.ts';
import { isAdminManagedPeerList } from '../../utils/peerListPermissions.ts';
import {
  isFullCachedPeer,
  mergeBootstrapPeersWithLocalCache,
} from '../../utils/stockSummaryHydration.ts';
import { getInitialStudyUrlParams } from '../../utils/studyUrlParams.ts';
import { mergeLocalAndAdminPeerLists } from './persistenceHelpers.ts';

interface UseWorkspaceBootstrapParams {
  adminStatus: AdminAuthStatus;
  defaultPanes: ChartPaneConfig[];
  hasHydratedSettingsRef: MutableRefObject<boolean>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  serverGuidanceTickersRef: MutableRefObject<Set<string>>;
  hydratedGuidanceTickersRef: MutableRefObject<Set<string>>;
  localOnlyDataRef: MutableRefObject<{
    peers: Record<string, CompanyPeerData>;
    guidance: Record<string, ManagementGuidance>;
    lists: SavedPeerList[];
  }>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setSavedPeerLists: Dispatch<SetStateAction<SavedPeerList[]>>;
  setGuidanceByTicker: Dispatch<SetStateAction<Record<string, ManagementGuidance>>>;
  setPanes: Dispatch<SetStateAction<ChartPaneConfig[]>>;
  setHasCustomizedPanes: Dispatch<SetStateAction<boolean>>;
  setTimeframe: Dispatch<SetStateAction<TimeframeRange>>;
  setFairComparison: Dispatch<SetStateAction<boolean>>;
  setMultiYAxis: Dispatch<SetStateAction<boolean>>;
  setReportingLagEnabled: Dispatch<SetStateAction<boolean>>;
  setShowGuidanceOverlay: Dispatch<SetStateAction<boolean>>;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setAdminStatus: Dispatch<SetStateAction<AdminAuthStatus>>;
  setUnsyncedLocalCount: Dispatch<SetStateAction<number>>;
  resolveActiveAdminToken: () => Promise<string | null>;
}

export function useWorkspaceBootstrap({
  adminStatus,
  defaultPanes,
  hasHydratedSettingsRef,
  localCacheByTickerRef,
  serverGuidanceTickersRef,
  hydratedGuidanceTickersRef,
  localOnlyDataRef,
  setCachedPeersByTicker,
  setSavedPeerLists,
  setGuidanceByTicker,
  setPanes,
  setHasCustomizedPanes,
  setTimeframe,
  setFairComparison,
  setMultiYAxis,
  setReportingLagEnabled,
  setShowGuidanceOverlay,
  setLocalCacheStatus,
  setAdminStatus,
  setUnsyncedLocalCount,
  resolveActiveAdminToken,
}: UseWorkspaceBootstrapParams) {
  const prevAdminAuthRef = useRef<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function hydrateWorkspace() {
      const [localStored, serverBoot] = await Promise.all([
        loadLocalWorkspaceFromDb(),
        fetch('/api/workspace/bootstrap')
          .then((res) => (res.ok ? (res.json() as Promise<WorkspaceBootstrapResponse>) : null))
          .catch(() => null),
      ]);
      if (cancelled) return;

      if (serverBoot) {
        setAdminStatus(serverBoot.adminStatus);

        const knownGuidanceTickers =
          serverBoot.guidanceTickers ?? Object.keys(serverBoot.guidanceByTicker);
        serverGuidanceTickersRef.current = new Set(knownGuidanceTickers);
        for (const t of Object.keys(serverBoot.guidanceByTicker)) {
          hydratedGuidanceTickersRef.current.add(t);
        }

        const unsyncedPeers: Record<string, CompanyPeerData> = {};
        for (const [ticker, peer] of Object.entries(localStored.peersByTicker)) {
          if (!serverBoot.peersByTicker[ticker] && isFullCachedPeer(peer)) {
            unsyncedPeers[ticker] = peer;
          }
        }
        const localGuidance = loadStoredGuidanceMap();
        const unsyncedGuidance: Record<string, ManagementGuidance> = {};
        for (const [ticker, g] of Object.entries(localGuidance)) {
          if (!serverGuidanceTickersRef.current.has(ticker)) {
            unsyncedGuidance[ticker] = g;
          }
        }
        const serverListIds = new Set(serverBoot.savedPeerLists.map((l) => l.id));
        const unsyncedLists = localStored.savedPeerLists.filter((l) => !serverListIds.has(l.id));

        localOnlyDataRef.current = {
          peers: unsyncedPeers,
          guidance: unsyncedGuidance,
          lists: unsyncedLists,
        };
        setUnsyncedLocalCount(
          Object.keys(unsyncedPeers).length +
            Object.keys(unsyncedGuidance).length +
            unsyncedLists.length,
        );

        const mergedPeers = mergeBootstrapPeersWithLocalCache(
          { ...localStored.peersByTicker, ...localCacheByTickerRef.current },
          serverBoot.peersByTicker,
        );
        localCacheByTickerRef.current = mergedPeers;
        setCachedPeersByTicker(mergedPeers);

        if (Object.keys(serverBoot.guidanceByTicker).length > 0) {
          setGuidanceByTicker((prev) => ({
            ...prev,
            ...serverBoot.guidanceByTicker,
          }));
        }

        const mergedLists = mergeLocalAndAdminPeerLists(
          localStored.savedPeerLists,
          serverBoot.savedPeerLists,
        );
        setSavedPeerLists(mergedLists);

        if (serverBoot.chartSettings) {
          const cs = serverBoot.chartSettings;
          if (shouldAdoptSavedChartPanes(cs)) {
            setPanes(cs.panes);
            setHasCustomizedPanes(true);
          } else {
            setPanes(defaultPanes);
            setHasCustomizedPanes(false);
            if (cs.hasCustomizedPanes !== false) {
              void fetch('/api/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  chartSettings: {
                    ...cs,
                    panes: defaultPanes,
                    hasCustomizedPanes: false,
                  },
                }),
              }).catch(() => {
                // Non-fatal background upgrade
              });
            }
          }
          const urlOverrides = getInitialStudyUrlParams();
          if (urlOverrides.timeframe === null) setTimeframe(cs.timeframe);
          if (urlOverrides.fairComparison === null) setFairComparison(cs.fairComparison);
          if (urlOverrides.multiYAxis === null) setMultiYAxis(cs.multiYAxis);
          if (urlOverrides.reportingLagEnabled === null) {
            setReportingLagEnabled(cs.reportingLagEnabled);
          }
          setShowGuidanceOverlay(cs.showGuidanceOverlay);
        }

        setLocalCacheStatus({
          cachedPeerCount: Object.keys(mergedPeers).length,
          savedListCount: mergedLists.length,
          lastSavedAt: serverBoot.lastUpdatedAt ?? localStored.lastSavedAt,
          source: serverBoot.driver === 'turso' ? 'turso' : 'sqlite',
        });
      } else {
        localCacheByTickerRef.current = localStored.peersByTicker;
        setCachedPeersByTicker(localStored.peersByTicker);
        setSavedPeerLists(localStored.savedPeerLists);

        setLocalCacheStatus({
          cachedPeerCount: Object.keys(localStored.peersByTicker).length,
          savedListCount: localStored.savedPeerLists.length,
          lastSavedAt: localStored.lastSavedAt,
          source: localStored.supported ? 'indexeddb' : 'memory',
        });
      }

      hasHydratedSettingsRef.current = true;
    }

    void hydrateWorkspace();
    return () => {
      cancelled = true;
    };
  }, [
    defaultPanes,
    hasHydratedSettingsRef,
    serverGuidanceTickersRef,
    hydratedGuidanceTickersRef,
    localOnlyDataRef,
    localCacheByTickerRef,
    setAdminStatus,
    setUnsyncedLocalCount,
    setCachedPeersByTicker,
    setGuidanceByTicker,
    setSavedPeerLists,
    setPanes,
    setHasCustomizedPanes,
    setTimeframe,
    setFairComparison,
    setMultiYAxis,
    setReportingLagEnabled,
    setShowGuidanceOverlay,
    setLocalCacheStatus,
  ]);

  useEffect(() => {
    if (prevAdminAuthRef.current === null) {
      prevAdminAuthRef.current = adminStatus.authenticated;
      if (!adminStatus.authenticated) return;
    } else if (prevAdminAuthRef.current === adminStatus.authenticated) {
      return;
    } else {
      prevAdminAuthRef.current = adminStatus.authenticated;
    }

    let cancelled = false;
    async function syncAdminPeerLists() {
      try {
        const headers: HeadersInit = {};
        if (adminStatus.authenticated) {
          const token = await resolveActiveAdminToken();
          if (token) headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch('/api/peer-lists', { headers });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { savedPeerLists?: SavedPeerList[] };
        if (!Array.isArray(data.savedPeerLists) || cancelled) return;

        setSavedPeerLists((prev) => {
          const localOnly = prev.filter((l) => !isAdminManagedPeerList(l));
          const mergedById = new Map<string, SavedPeerList>();
          for (const l of localOnly) {
            mergedById.set(l.id, l);
          }
          for (const l of data.savedPeerLists ?? []) {
            mergedById.set(l.id, {
              ...l,
              source: 'admin',
              ownerLabel: l.ownerLabel || 'Admin',
              visibility: l.visibility ?? 'public',
            });
          }
          return sortSavedPeerLists(Array.from(mergedById.values()));
        });
      } catch {
        // Non-fatal background refresh
      }
    }

    void syncAdminPeerLists();
    return () => {
      cancelled = true;
    };
  }, [adminStatus.authenticated, resolveActiveAdminToken, setSavedPeerLists]);
}
