import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { PeerMatrixTab } from '../components/PeerComparisonMatrix.tsx';
import type { TimeframeRange } from '../types/financial.ts';
import {
  buildStudyUrlSearch,
  getInitialStudyUrlParams,
  type ParsedStudyUrlParams,
  type ScreenerUrlMode,
} from '../utils/studyUrlParams.ts';

interface UseStudyUrlSyncParams {
  tickers: string[];
  focalTicker: string | null;
  isLauncherOpen: boolean;
  isNotesHubOpen: boolean;
  isScreenerOpen: boolean;
  activePeerMatrixTab: PeerMatrixTab;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagEnabled: boolean;
  screenerMode: ScreenerUrlMode;
  setTimeframe: Dispatch<SetStateAction<TimeframeRange>>;
  setFairComparison: Dispatch<SetStateAction<boolean>>;
  setMultiYAxis: Dispatch<SetStateAction<boolean>>;
  setReportingLagEnabled: Dispatch<SetStateAction<boolean>>;
  setScreenerMode: Dispatch<SetStateAction<ScreenerUrlMode>>;
  setActivePeerMatrixTab: Dispatch<SetStateAction<PeerMatrixTab>>;
  setRequestedPeerMatrixTab: Dispatch<
    SetStateAction<{ tab: PeerMatrixTab; nonce: number } | null>
  >;
  handleOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    label?: string | null;
    preferredFocalTicker?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  handleOpenNotesHub: (initialTicker?: string | null) => void;
  handleOpenScreener: () => void;
}

export function useStudyUrlSync({
  tickers,
  focalTicker,
  isLauncherOpen,
  isNotesHubOpen,
  isScreenerOpen,
  activePeerMatrixTab,
  timeframe,
  fairComparison,
  multiYAxis,
  reportingLagEnabled,
  screenerMode,
  setTimeframe,
  setFairComparison,
  setMultiYAxis,
  setReportingLagEnabled,
  setScreenerMode,
  setActivePeerMatrixTab,
  setRequestedPeerMatrixTab,
  handleOpenStudyList,
  handleOpenNotesHub,
  handleOpenScreener,
}: UseStudyUrlSyncParams) {
  const initialDeepLinkRef = useRef<ParsedStudyUrlParams | null>(null);
  const hasAppliedInitialRef = useRef(false);
  const pendingDeepLinkCommitRef = useRef(false);
  const actionsRef = useRef({
    handleOpenStudyList,
    handleOpenNotesHub,
    handleOpenScreener,
  });
  actionsRef.current = {
    handleOpenStudyList,
    handleOpenNotesHub,
    handleOpenScreener,
  };

  if (initialDeepLinkRef.current === null && typeof window !== 'undefined') {
    initialDeepLinkRef.current = getInitialStudyUrlParams();
  }

  useEffect(() => {
    if (hasAppliedInitialRef.current) return;
    hasAppliedInitialRef.current = true;
    const initial = initialDeepLinkRef.current;

    if (initial) {
      if (initial.timeframe) setTimeframe(initial.timeframe);
      if (initial.fairComparison !== null) {
        setFairComparison(initial.fairComparison);
        if (initial.fairComparison) setMultiYAxis(false);
      }
      if (initial.multiYAxis !== null && initial.fairComparison !== true) {
        setMultiYAxis(initial.multiYAxis);
        if (initial.multiYAxis) setFairComparison(false);
      }
      if (initial.reportingLagEnabled !== null) {
        setReportingLagEnabled(initial.reportingLagEnabled);
      }
      if (initial.screenerMode) {
        setScreenerMode(initial.screenerMode);
      }

      if (initial.tickers.length > 0) {
        pendingDeepLinkCommitRef.current = true;
        if (initial.tab) {
          setActivePeerMatrixTab(initial.tab);
          setRequestedPeerMatrixTab({ tab: initial.tab, nonce: Date.now() });
        }
        actionsRef.current.handleOpenStudyList({
          tickers: initial.tickers,
          listId: null,
          preferredFocalTicker: initial.focal,
          mode: 'cached-only',
        });
      } else if (initial.view === 'notes') {
        pendingDeepLinkCommitRef.current = true;
        actionsRef.current.handleOpenNotesHub(null);
      } else if (initial.view === 'screener') {
        pendingDeepLinkCommitRef.current = true;
        actionsRef.current.handleOpenScreener();
      }
    }

    return () => {
      hasAppliedInitialRef.current = false;
    };
  }, [
    setActivePeerMatrixTab,
    setFairComparison,
    setMultiYAxis,
    setReportingLagEnabled,
    setRequestedPeerMatrixTab,
    setScreenerMode,
    setTimeframe,
  ]);

  useEffect(() => {
    if (!hasAppliedInitialRef.current || typeof window === 'undefined') return;
    if (pendingDeepLinkCommitRef.current) {
      const stillInInitialMountState =
        isLauncherOpen && !isNotesHubOpen && !isScreenerOpen && tickers.length === 0;
      if (stillInInitialMountState) return;
      pendingDeepLinkCommitRef.current = false;
    }

    const nextSearch = buildStudyUrlSearch({
      isLauncherOpen,
      isNotesHubOpen,
      isScreenerOpen,
      tickers,
      focalTicker,
      activePeerMatrixTab,
      timeframe,
      fairComparison,
      multiYAxis,
      reportingLagEnabled,
      screenerMode,
    });

    if (window.location.search !== nextSearch) {
      const nextUrl = `${window.location.pathname}${nextSearch}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, [
    isLauncherOpen,
    isNotesHubOpen,
    isScreenerOpen,
    tickers,
    focalTicker,
    activePeerMatrixTab,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagEnabled,
    screenerMode,
  ]);
}
