import { MobileBottomBar } from '../MobileBottomBar.tsx';
import { WorkspaceFooter } from './WorkspaceFooter.tsx';

interface WorkspaceBottomChromeProps {
  driver: 'local_sqlite' | 'turso';
  isScreenerOpen: boolean;
  isNotesHubOpen: boolean;
  isLauncherOpen: boolean;
  peerCount: number;
  noteCount: number;
  inBuyZoneCount: number;
  onOpenRoadmap: () => void;
  onOpenShortcuts: () => void;
  onGoHome: () => void;
  onJumpCharts: () => void;
  onJumpMatrix: () => void;
  onOpenScreener: () => void;
  onOpenNotes: () => void;
}

export function WorkspaceBottomChrome({
  driver,
  isScreenerOpen,
  isNotesHubOpen,
  isLauncherOpen,
  peerCount,
  noteCount,
  inBuyZoneCount,
  onOpenRoadmap,
  onOpenShortcuts,
  onGoHome,
  onJumpCharts,
  onJumpMatrix,
  onOpenScreener,
  onOpenNotes,
}: WorkspaceBottomChromeProps) {
  const mode = isScreenerOpen
    ? 'screener'
    : isNotesHubOpen
      ? 'notes'
      : isLauncherOpen || peerCount === 0
        ? 'home'
        : 'study';

  return (
    <>
      <WorkspaceFooter
        driver={driver}
        onOpenRoadmap={onOpenRoadmap}
        onOpenShortcuts={onOpenShortcuts}
      />
      <MobileBottomBar
        mode={mode}
        hasActiveStudy={peerCount > 0}
        noteCount={noteCount}
        inBuyZoneCount={inBuyZoneCount}
        onGoHome={onGoHome}
        onJumpCharts={onJumpCharts}
        onJumpMatrix={onJumpMatrix}
        onOpenScreener={onOpenScreener}
        onOpenNotes={onOpenNotes}
      />
    </>
  );
}
