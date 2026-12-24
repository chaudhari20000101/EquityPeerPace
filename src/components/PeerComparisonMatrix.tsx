import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { computePeerForwardValuation } from '../utils/guidance.ts';
import {
  generatePeerMatrixCsv,
  getPeerMatrixCsvFilename,
  triggerCsvDownload,
} from '../utils/peerMatrixCsvExport.ts';
import { computePeerMatrixHeatmap } from '../utils/peerMatrixHeatmap.ts';
import {
  hasThesisContent,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../utils/researchThesis.ts';
import type { RadarMatrixPillarWeights } from '../utils/peerRadarMatrix.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { PeerMatrixHeader } from './peerMatrix/PeerMatrixHeader.tsx';
import { PeerMatrixTabs } from './peerMatrix/PeerMatrixTabs.tsx';
import { ValuationPercentileStrip } from './peerMatrix/ValuationPercentileStrip.tsx';
import { PeerMatrixTabPanels } from './peerMatrix/PeerMatrixTabPanels.tsx';

export type PeerMatrixTab =
  | 'metrics'
  | 'radar_matrix'
  | 'scatter'
  | 'scenarios'
  | 'relative'
  | 'cash_wc'
  | 'thesis'
  | 'correlation';

interface PeerComparisonMatrixProps {
  peers: CompanyPeerData[];
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  guidanceByTicker?: Record<string, ManagementGuidance>;
  focalTicker: string | null;
  reportingLagDays?: number;
  onFocusPeer: (ticker: string) => void;
  thesisNotes: ThesisNotesMap;
  notesSyncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onUpdateThesisNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearThesisNote: (ticker: string) => void;
  radarWeights?: RadarMatrixPillarWeights;
  onChangeRadarWeights?: (next: RadarMatrixPillarWeights) => void;
  requestedTab?: { tab: PeerMatrixTab; nonce: number } | null;
  onActiveTabChange?: (tab: PeerMatrixTab) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function PeerComparisonMatrix({
  peers,
  credibilityByTicker,
  guidanceByTicker = {},
  focalTicker,
  reportingLagDays = 45,
  onFocusPeer,
  thesisNotes,
  notesSyncStatus,
  onUpdateThesisNote,
  onClearThesisNote,
  radarWeights,
  onChangeRadarWeights,
  requestedTab = null,
  onActiveTabChange,
  isCollapsed = false,
  onToggleCollapse,
}: PeerComparisonMatrixProps) {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<PeerMatrixTab>(() => requestedTab?.tab ?? 'metrics');
  const [recentlyExported, setRecentlyExported] = useState(false);
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!requestedTab) return;
    setActiveTab(requestedTab.tab);
  }, [requestedTab]);

  useEffect(() => {
    onActiveTabChange?.(activeTab);
  }, [activeTab, onActiveTabChange]);

  const canShowHeatmap = peers.length >= 2;
  const isHeatmapActive = heatmapEnabled && canShowHeatmap;

  const forwardValuationByTicker = useMemo(() => {
    const map: Record<string, ReturnType<typeof computePeerForwardValuation>> = {};
    for (const peer of peers) {
      map[peer.ticker] = computePeerForwardValuation(
        peer,
        guidanceByTicker[peer.ticker] ?? null,
      );
    }
    return map;
  }, [peers, guidanceByTicker]);

  const basketScoresByTicker = useMemo(
    () =>
      canShowHeatmap
        ? computePeerMatrixHeatmap(peers, credibilityByTicker, guidanceByTicker)
        : null,
    [canShowHeatmap, peers, credibilityByTicker, guidanceByTicker],
  );
  const heatmapByTicker = isHeatmapActive ? basketScoresByTicker : null;

  const activeNoteCount = useMemo(
    () =>
      peers.reduce((count, peer) => {
        const note = thesisNotes[peer.ticker];
        return note && hasThesisContent(note) ? count + 1 : count;
      }, 0),
    [peers, thesisNotes],
  );

  const handleOpenNotesForTicker = useCallback(
    (ticker: string) => {
      onFocusPeer(ticker);
      setActiveTab('thesis');
    },
    [onFocusPeer],
  );

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleExportCsv = () => {
    if (peers.length === 0) return;
    const csvText = generatePeerMatrixCsv(peers, credibilityByTicker, { guidanceByTicker });
    const filename = getPeerMatrixCsvFilename(peers.map((p) => p.ticker));
    triggerCsvDownload(csvText, filename);

    setRecentlyExported(true);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setRecentlyExported(false);
      resetTimerRef.current = null;
    }, 2200);
  };

  return (
    <section
      id="comparison"
      aria-label="Side-by-side peer comparison matrix"
      className="space-y-3 scroll-mt-28"
    >
      <PeerMatrixHeader
        peerCount={peers.length}
        activeTab={activeTab}
        activeNoteCount={activeNoteCount}
        canShowHeatmap={canShowHeatmap}
        isHeatmapActive={isHeatmapActive}
        recentlyExported={recentlyExported}
        isCollapsed={isCollapsed}
        onToggleCollapse={onToggleCollapse}
        onOpenThesisTab={() => setActiveTab('thesis')}
        onToggleHeatmap={() => setHeatmapEnabled((prev) => !prev)}
        onExportCsv={handleExportCsv}
      />

      {!isCollapsed && (
        <>
          <ValuationPercentileStrip
            peers={peers}
            focalTicker={focalTicker}
            allScoresByTicker={basketScoresByTicker}
            forwardValuationByTicker={forwardValuationByTicker}
            onSelectTab={setActiveTab}
          />

          <PeerMatrixTabs
            activeTab={activeTab}
            activeNoteCount={activeNoteCount}
            onSelectTab={setActiveTab}
          />

          <PeerMatrixTabPanels
            activeTab={activeTab}
            peers={peers}
            credibilityByTicker={credibilityByTicker}
            guidanceByTicker={guidanceByTicker}
            forwardValuationByTicker={forwardValuationByTicker}
            heatmapByTicker={heatmapByTicker}
            isHeatmapActive={isHeatmapActive}
            focalTicker={focalTicker}
            reportingLagDays={reportingLagDays}
            isDark={isDark}
            thesisNotes={thesisNotes}
            notesSyncStatus={notesSyncStatus}
            onFocusPeer={onFocusPeer}
            onOpenNotesForTicker={handleOpenNotesForTicker}
            onUpdateThesisNote={onUpdateThesisNote}
            onClearThesisNote={onClearThesisNote}
            radarWeights={radarWeights}
            onChangeRadarWeights={onChangeRadarWeights}
          />
        </>
      )}
    </section>
  );
}
