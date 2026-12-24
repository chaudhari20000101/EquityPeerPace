import { WorkspaceBottomChrome } from './components/workspace/WorkspaceBottomChrome.tsx';
import { WorkspaceTopChrome } from './components/workspace/WorkspaceTopChrome.tsx';
import { AppWorkspaceMain } from './components/workspace/AppWorkspaceMain.tsx';
import { AppModals } from './components/AppModals.tsx';
import { useAppController } from './hooks/useAppController.ts';

export default function App() {
  const ctrl = useAppController();
  const {
    ws,
    ui,
    notes,
    admin,
    derived,
    guidanceFetch,
    peerLoader,
    persistence,
    nav,
    basket,
    peerLists,
    chartActions,
    guidanceCrud,
    isExtractingAny,
    isSingleVisible,
    handleOpenFeedback,
    handleRequestStockFetch,
    handleOpenScreenerMarket,
    handleMobileOpenNotes,
  } = ctrl;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col overflow-x-clip transition-colors pb-16 md:pb-0">
      <WorkspaceTopChrome
        tickers={ws.tickers}
        peers={ws.peers}
        cachedPeersByTicker={ws.cachedPeersByTicker}
        guidanceByTicker={ws.guidanceByTicker}
        savedPeerLists={derived.effectivePeerLists}
        activeListId={ws.activeListId}
        isLauncherOpen={ui.isLauncherOpen}
        isNotesHubOpen={ui.isNotesHubOpen}
        isScreenerOpen={ui.isScreenerOpen}
        noteCount={notes.notesSummary.totalNoted}
        inBuyZoneCount={notes.notesSummary.inBuyZoneCount}
        adminStatus={admin.adminStatus}
        isExtractingAny={isExtractingAny}
        fetchErrors={ws.fetchErrors}
        validationError={ws.validationError}
        peerImportNotice={ws.peerImportNotice}
        isLoadingPeers={ws.isLoadingPeers}
        refetchingScope={ws.refetchingScope}
        unsyncedLocalCount={ws.unsyncedLocalCount}
        timeframe={ws.timeframe}
        fairComparison={ws.fairComparison}
        multiYAxis={ws.multiYAxis}
        isSingleVisible={isSingleVisible}
        reportingLagEnabled={ws.reportingLagEnabled}
        focalTicker={ws.focalTicker}
        localCacheStatus={ws.localCacheStatus}
        panes={ws.panes}
        collapsedSections={ws.collapsedSections}
        onExtractAllGuidance={() => void guidanceFetch.handleExtractAllGuidance()}
        onOpenDocs={() => ui.setIsDocsOpen(true)}
        onOpenShortcuts={() => ui.setIsShortcutsOpen(true)}
        onOpenFeedback={() => handleOpenFeedback('submit')}
        onOpenAdminModal={() =>
          ui.setAdminModal({ open: true, reason: null, pendingAction: null })
        }
        onGoHome={nav.handleGoHome}
        onOpenNotesHub={() => nav.handleOpenNotesHub(null)}
        onOpenScreener={nav.handleOpenScreener}
        onNavigateSection={nav.handleNavigateToSection}
        onSignOut={() => void nav.handleSignOutAndGoHome()}
        onAddTickers={basket.handleAddTickers}
        onRemoveTicker={basket.handleRemoveTicker}
        onClearAll={basket.handleClearAll}
        onOpenStudyList={basket.handleOpenStudyList}
        onToggleLauncher={() => ui.setIsLauncherOpen((v) => !v)}
        onOpenScreenerMarket={handleOpenScreenerMarket}
        onSaveCurrentBasketAsList={peerLists.handleSaveCurrentBasketAsList}
        onFetchMissingTickers={basket.handleFetchMissingTickers}
        onGranularRefetch={peerLoader.handleGranularRefetch}
        onSyncLocalToDb={persistence.handleSyncLocalToDb}
        onOpenImportHtml={nav.handleOpenImportHtml}
        onOpenImportPriceCsv={nav.handleOpenImportPriceCsv}
        onRetryTicker={peerLoader.handleRetryTicker}
        onDismissImportNotice={() => ws.setPeerImportNotice(null)}
        onTimeframeChange={ws.setTimeframe}
        onToggleFairComparison={chartActions.handleToggleFairComparison}
        onToggleMultiYAxis={chartActions.handleToggleMultiYAxis}
        onToggleReportingLag={() => ws.setReportingLagEnabled((v) => !v)}
        onFocalTickerChange={chartActions.handleFocusPeer}
        onSaveWorkspaceJson={persistence.handleSaveWorkspaceJson}
        onLoadWorkspaceJson={persistence.handleLoadWorkspaceJson}
        onExportHtmlSnapshot={persistence.handleExportHtmlSnapshot}
        onRequestStockFetch={handleRequestStockFetch}
        onExpandAllSections={chartActions.handleExpandAllSections}
        onCollapseAllSections={chartActions.handleCollapseAllSections}
      />

      <AppWorkspaceMain ctrl={ctrl} />

      <AppModals
        drawerContext={derived.drawerContext}
        onCloseTrailDrawer={() => ui.setActiveTrailSelection(null)}
        onAppendRevision={guidanceCrud.handleAppendRevision}
        externalPromptModal={ui.externalPromptModal}
        setExternalPromptModal={ui.setExternalPromptModal}
        peers={ws.peers}
        tickers={ws.tickers}
        focalTicker={ws.focalTicker}
        guidanceByTicker={ws.guidanceByTicker}
        onConfirmExternalLlmImport={guidanceCrud.handleConfirmExternalLlmImport}
        htmlImportModal={ui.htmlImportModal}
        setHtmlImportModal={ui.setHtmlImportModal}
        onHtmlImportSuccess={persistence.handleHtmlImportSuccess}
        priceCsvModal={ui.priceCsvModal}
        setPriceCsvModal={ui.setPriceCsvModal}
        onPriceCsvImportSuccess={persistence.handlePriceCsvImportSuccess}
        marketExplorerModal={ui.marketExplorerModal}
        setMarketExplorerModal={ui.setMarketExplorerModal}
        cachedPeersByTicker={ws.cachedPeersByTicker}
        adminToken={admin.adminToken}
        adminStatus={admin.adminStatus}
        setAdminStatus={admin.setAdminStatus}
        setAdminTokenState={admin.setAdminTokenState}
        adminModal={ui.adminModal}
        setAdminModal={ui.setAdminModal}
        refreshAdminStatusFromServer={admin.refreshAdminStatusFromServer}
        localCacheByTickerRef={ws.localCacheByTickerRef}
        peersRef={ws.peersRef}
        setCachedPeersByTicker={ws.setCachedPeersByTicker}
        setLocalCacheStatus={ws.setLocalCacheStatus}
        setPeers={ws.setPeers}
        onGoHome={nav.handleGoHome}
        onSaveFromMarketExplorer={peerLists.handleSaveFromMarketExplorer}
        feedbackModal={ui.feedbackModal}
        setFeedbackModal={ui.setFeedbackModal}
        onOpenStudyList={basket.handleOpenStudyList}
        isDocsOpen={ui.isDocsOpen}
        setIsDocsOpen={ui.setIsDocsOpen}
        isShortcutsOpen={ui.isShortcutsOpen}
        onCloseShortcuts={() => ui.setIsShortcutsOpen(false)}
      />

      <WorkspaceBottomChrome
        driver={admin.adminStatus.driver}
        isScreenerOpen={ui.isScreenerOpen}
        isNotesHubOpen={ui.isNotesHubOpen}
        isLauncherOpen={ui.isLauncherOpen}
        peerCount={ws.peers.length}
        noteCount={notes.notesSummary.totalNoted}
        inBuyZoneCount={notes.notesSummary.inBuyZoneCount}
        onOpenRoadmap={() => handleOpenFeedback('roadmap')}
        onOpenShortcuts={() => ui.setIsShortcutsOpen(true)}
        onGoHome={nav.handleGoHome}
        onJumpCharts={() => nav.handleNavigateToSection('charts')}
        onJumpMatrix={() => nav.handleNavigateToSection('comparison')}
        onOpenScreener={nav.handleOpenScreener}
        onOpenNotes={handleMobileOpenNotes}
      />
    </div>
  );
}
