import {
  useCallback,
  useEffect,
  useMemo,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type {
  ChartPaneConfig,
  CompanyPeerData,
  CustomFormulaMetric,
  GuidanceCredibilitySummary,
  ManagementGuidance,
  ProjectedPeriodColumn,
  SavedPeerList,
} from '../types/financial.ts';
import {
  computeGuidanceCredibility,
  computeProjectedColumnsFromGuidance,
} from '../utils/guidance.ts';
import {
  isAdminManagedPeerList,
  mergeEffectivePeerLists,
} from '../utils/peerListPermissions.ts';
import {
  buildDefaultChartPanes,
  getAvailableMetricOptions,
  reconcileChartPanesForAvailable,
} from '../utils/valuation.ts';

interface UseAppWorkspaceDerivedParams {
  userId: string | null;
  myPeerLists: SavedPeerList[];
  savedPeerLists: SavedPeerList[];
  peers: CompanyPeerData[];
  customMetrics: CustomFormulaMetric[];
  defaultPanes: ChartPaneConfig[];
  hasCustomizedPanes: boolean;
  setPanes: Dispatch<SetStateAction<ChartPaneConfig[]>>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  activeTrailSelection: { ticker: string; entryId: string } | null;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  abortControllerRef: MutableRefObject<AbortController | null>;
}

export function useAppWorkspaceDerived({
  userId,
  myPeerLists,
  savedPeerLists,
  peers,
  customMetrics,
  defaultPanes,
  hasCustomizedPanes,
  setPanes,
  guidanceByTicker,
  activeTrailSelection,
  peersRef,
  abortControllerRef,
}: UseAppWorkspaceDerivedParams) {
  const effectivePeerLists = useMemo(
    () =>
      mergeEffectivePeerLists({
        isSignedIn: Boolean(userId),
        cloudPeerLists: myPeerLists,
        workspacePeerLists: savedPeerLists,
      }),
    [userId, myPeerLists, savedPeerLists],
  );

  const localOnlyLists = useMemo(() => {
    if (!userId) return [];
    const cloudIds = new Set(myPeerLists.map((l) => l.id));
    const cloudNames = new Set(myPeerLists.map((l) => l.name.toLowerCase()));
    return savedPeerLists.filter(
      (l) =>
        !isAdminManagedPeerList(l) &&
        !cloudIds.has(l.id) &&
        !cloudNames.has(l.name.toLowerCase()),
    );
  }, [userId, myPeerLists, savedPeerLists]);

  useEffect(() => {
    peersRef.current = peers;
  }, [peers, peersRef]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [abortControllerRef]);

  const persistGuidanceToServer = useCallback((ticker: string, guidance: ManagementGuidance) => {
    void fetch(`/api/stocks/${encodeURIComponent(ticker)}/guidance/manual`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guidance }),
    }).catch(() => {
      // Keep optimistic UI + local mirror intact if offline
    });
  }, []);

  const availableMetrics = useMemo(
    () => getAvailableMetricOptions(peers, customMetrics),
    [peers, customMetrics],
  );

  const defaultPanesForBasket = useMemo(
    () => buildDefaultChartPanes(peers.length > 0 ? availableMetrics : undefined),
    [peers.length, availableMetrics],
  );

  useEffect(() => {
    if (peers.length === 0) {
      if (!hasCustomizedPanes) {
        setPanes((prev) => {
          const same =
            prev.length === defaultPanes.length &&
            prev.every((p, idx) => p.metric === defaultPanes[idx]?.metric);
          return same ? prev : defaultPanes;
        });
      }
      return;
    }
    if (availableMetrics.length === 0) return;
    setPanes((prev) => {
      const target = hasCustomizedPanes
        ? reconcileChartPanesForAvailable(prev, availableMetrics)
        : defaultPanesForBasket;
      const same =
        prev.length === target.length &&
        prev.every((p, idx) => p.metric === target[idx]?.metric);
      return same ? prev : target;
    });
  }, [peers.length, availableMetrics, hasCustomizedPanes, defaultPanesForBasket, defaultPanes, setPanes]);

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

  return {
    effectivePeerLists,
    localOnlyLists,
    persistGuidanceToServer,
    availableMetrics,
    defaultPanesForBasket,
    credibilityByTicker,
    projectedColumnsByTicker,
    drawerContext,
  };
}
