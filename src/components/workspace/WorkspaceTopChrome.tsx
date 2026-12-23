import type {
  AdminAuthStatus,
  ChartPaneConfig,
  CompanyPeerData,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerFetchError,
  RefetchScope,
  SavedPeerList,
  StudySectionId,
  TimeframeRange,
} from '../../types/financial.ts';
import { TopBar } from '../TopBar.tsx';
import { PeerBasketBar } from '../PeerBasketBar.tsx';
import { SectionJumpBar } from '../SectionJumpBar.tsx';

export interface WorkspaceTopChromeProps {
  tickers: string[];
  peers: CompanyPeerData[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists: SavedPeerList[];
  activeListId: string | null;
  isLauncherOpen: boolean;
  isNotesHubOpen: boolean;
  isScreenerOpen: boolean;
  noteCount: number;
  inBuyZoneCount: number;
  adminStatus: AdminAuthStatus;
  isExtractingAny: boolean;
  fetchErrors: PeerFetchError[];
  validationError: string | null;
  peerImportNotice: { kind: 'success' | 'warning'; message: string } | null;
  isLoadingPeers: boolean;
  refetchingScope: RefetchScope | null;
  unsyncedLocalCount: number;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  isSingleVisible: boolean;
  reportingLagEnabled: boolean;
  focalTicker: string | null;
  localCacheStatus: LocalCacheStatusSummary;
  panes: ChartPaneConfig[];
  collapsedSections: Partial<Record<StudySectionId, boolean>>;
  onExtractAllGuidance: () => void;
  onOpenDocs: () => void;
  onOpenShortcuts: () => void;
  onOpenFeedback: () => void;
  onOpenAdminModal: () => void;
  onGoHome: () => void;
  onOpenNotesHub: () => void;
  onOpenScreener: () => void;
  onNavigateSection: (section: StudySectionId) => void;
  onSignOut: () => void;
  onAddTickers: (raw: string) => void;
  onRemoveTicker: (ticker: string) => void;
  onClearAll: () => void;
  onOpenStudyList: Parameters<typeof PeerBasketBar>[0]['onOpenStudyList'];
  onToggleLauncher: () => void;
  onOpenScreenerMarket: (initialTickers?: string[]) => void;
  onSaveCurrentBasketAsList: Parameters<typeof PeerBasketBar>[0]['onSaveCurrentBasketAsList'];
  onFetchMissingTickers: Parameters<typeof PeerBasketBar>[0]['onFetchMissingTickers'];
  onGranularRefetch: Parameters<typeof PeerBasketBar>[0]['onGranularRefetch'];
  onSyncLocalToDb: Parameters<typeof PeerBasketBar>[0]['onSyncLocalToDb'];
  onOpenImportHtml: Parameters<typeof PeerBasketBar>[0]['onOpenImportHtml'];
  onOpenImportPriceCsv: Parameters<typeof PeerBasketBar>[0]['onOpenImportPriceCsv'];
  onRetryTicker: Parameters<typeof PeerBasketBar>[0]['onRetryTicker'];
  onDismissImportNotice: () => void;
  onTimeframeChange: (tf: TimeframeRange) => void;
  onToggleFairComparison: () => void;
  onToggleMultiYAxis: () => void;
  onToggleReportingLag: () => void;
  onFocalTickerChange: (ticker: string) => void;
  onSaveWorkspaceJson: Parameters<typeof PeerBasketBar>[0]['onSaveWorkspaceJson'];
  onLoadWorkspaceJson: Parameters<typeof PeerBasketBar>[0]['onLoadWorkspaceJson'];
  onExportHtmlSnapshot: Parameters<typeof PeerBasketBar>[0]['onExportHtmlSnapshot'];
  onRequestStockFetch: (ticker?: string) => void;
  onExpandAllSections: () => void;
  onCollapseAllSections: () => void;
}

export function WorkspaceTopChrome(props: WorkspaceTopChromeProps) {
  const showJumpBar =
    !props.isNotesHubOpen &&
    !props.isScreenerOpen &&
    !props.isLauncherOpen &&
    props.peers.length > 0;

  return (
    <>
      <TopBar
        onExtractAllGuidance={props.onExtractAllGuidance}
        onOpenDocs={props.onOpenDocs}
        onOpenShortcuts={props.onOpenShortcuts}
        onOpenFeedback={props.onOpenFeedback}
        onOpenAdminModal={props.onOpenAdminModal}
        onGoHome={props.onGoHome}
        onOpenNotesHub={props.onOpenNotesHub}
        onOpenScreener={props.onOpenScreener}
        onNavigateSection={props.onNavigateSection}
        onSignOut={props.onSignOut}
        isLauncherOpen={
          !props.isNotesHubOpen &&
          !props.isScreenerOpen &&
          (props.isLauncherOpen || props.peers.length === 0)
        }
        isNotesHubOpen={props.isNotesHubOpen}
        isScreenerOpen={props.isScreenerOpen}
        noteCount={props.noteCount}
        inBuyZoneCount={props.inBuyZoneCount}
        adminStatus={props.adminStatus}
        isExtractingAny={props.isExtractingAny}
        peerCount={props.peers.length}
      />

      <PeerBasketBar
        tickers={props.tickers}
        peers={props.peers}
        cachedPeersByTicker={props.cachedPeersByTicker}
        guidanceByTicker={props.guidanceByTicker}
        savedPeerLists={props.savedPeerLists}
        activeListId={props.activeListId}
        isLauncherOpen={props.isLauncherOpen || props.isNotesHubOpen || props.isScreenerOpen}
        fetchErrors={props.fetchErrors}
        validationError={props.validationError}
        importNotice={props.peerImportNotice}
        isLoading={props.isLoadingPeers}
        refetchingScope={props.refetchingScope}
        adminStatus={props.adminStatus}
        unsyncedLocalCount={props.unsyncedLocalCount}
        timeframe={props.timeframe}
        fairComparison={props.fairComparison}
        multiYAxis={props.multiYAxis}
        isSingleVisible={props.isSingleVisible}
        reportingLagEnabled={props.reportingLagEnabled}
        focalTicker={props.focalTicker}
        localCacheStatus={props.localCacheStatus}
        onAddTickers={props.onAddTickers}
        onRemoveTicker={props.onRemoveTicker}
        onClearAll={props.onClearAll}
        onOpenStudyList={props.onOpenStudyList}
        onToggleLauncher={props.onToggleLauncher}
        onOpenScreenerMarket={props.onOpenScreenerMarket}
        onSaveCurrentBasketAsList={props.onSaveCurrentBasketAsList}
        onFetchMissingTickers={props.onFetchMissingTickers}
        onGranularRefetch={props.onGranularRefetch}
        onSyncLocalToDb={props.onSyncLocalToDb}
        onOpenImportHtml={props.onOpenImportHtml}
        onOpenImportPriceCsv={props.onOpenImportPriceCsv}
        onRetryTicker={props.onRetryTicker}
        onDismissImportNotice={props.onDismissImportNotice}
        onTimeframeChange={props.onTimeframeChange}
        onToggleFairComparison={props.onToggleFairComparison}
        onToggleMultiYAxis={props.onToggleMultiYAxis}
        onToggleReportingLag={props.onToggleReportingLag}
        onFocalTickerChange={props.onFocalTickerChange}
        onSaveWorkspaceJson={props.onSaveWorkspaceJson}
        onLoadWorkspaceJson={props.onLoadWorkspaceJson}
        onExportHtmlSnapshot={props.onExportHtmlSnapshot}
        onRequestStockFetch={props.onRequestStockFetch}
      />

      {showJumpBar && (
        <SectionJumpBar
          paneCount={props.panes.length}
          peerCount={props.peers.length}
          guidedPeerCount={
            props.peers.filter((p) => (props.guidanceByTicker[p.ticker]?.entries?.length ?? 0) > 0)
              .length
          }
          focalTicker={props.focalTicker}
          collapsedSections={props.collapsedSections}
          onJumpToSection={props.onNavigateSection}
          onExpandAll={props.onExpandAllSections}
          onCollapseAll={props.onCollapseAllSections}
        />
      )}
    </>
  );
}
