import { Suspense, lazy } from 'react';
import { WorkspaceBottomChrome } from './components/workspace/WorkspaceBottomChrome.tsx';
import { WorkspaceTopChrome } from './components/workspace/WorkspaceTopChrome.tsx';
import {
  WorkspaceHubOrLauncherView,
  WorkspaceStatusBanners,
} from './components/workspace/WorkspaceMainViews.tsx';
import { AppModals } from './components/AppModals.tsx';
import { useAppController } from './hooks/useAppController.ts';

const ActiveStudyWorkspace = lazy(() =>
  import('./components/workspace/ActiveStudyWorkspace.tsx').then((m) => ({
    default: m.ActiveStudyWorkspace,
  })),
);

export default function App() {
  const {
    auth,
    ws,
    ui,
    recent,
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
    reportingLagDays,
    isExtractingAny,
    activeSoloTicker,
    isSingleVisible,
    activeGuidanceTicker,
    showHubOrLauncher,
    handleOpenFeedback,
    handleRequestStockFetch,
    handleOpenScreenerMarket,
    handleBackToStudy,
    handleOpenTickersInStudy,
    handleMobileOpenNotes,
  } = useAppController();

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

      <main className="flex-1 w-full py-6 space-y-8">
        <WorkspaceStatusBanners
          authError={auth.authError}
          onClearAuthError={auth.clearAuthError}
          fetchProgress={ws.fetchProgress}
          onStopFetching={peerLoader.handleStopFetching}
        />

        {showHubOrLauncher ? (
          <WorkspaceHubOrLauncherView
            authError={auth.authError}
            onClearAuthError={auth.clearAuthError}
            fetchProgress={ws.fetchProgress}
            onStopFetching={peerLoader.handleStopFetching}
            isScreenerOpen={ui.isScreenerOpen}
            isNotesHubOpen={ui.isNotesHubOpen}
            isLauncherOpen={ui.isLauncherOpen}
            isLoadingPeers={ws.isLoadingPeers}
            peers={ws.peers}
            thesisNotes={notes.thesisNotes}
            notesSyncStatus={notes.notesSyncStatus}
            notesHubInitialTicker={ui.notesHubInitialTicker}
            cachedPeersByTicker={ws.cachedPeersByTicker}
            guidanceByTicker={ws.guidanceByTicker}
            credibilityByTicker={derived.credibilityByTicker}
            effectivePeerLists={derived.effectivePeerLists}
            publicPeerLists={auth.publicPeerLists}
            publicGalleryLoaded={auth.publicGalleryLoaded}
            isSignedIn={Boolean(auth.user)}
            adminStatus={admin.adminStatus}
            currentUserId={auth.user?.uid ?? null}
            currentUserName={auth.user?.displayName || auth.user?.email?.split('@')[0] || null}
            isSigningIn={auth.isSigningIn}
            localOnlyListCount={derived.localOnlyLists.length}
            recentStudies={recent.recentStudies}
            onGoHome={nav.handleGoHome}
            onBackToStudy={handleBackToStudy}
            onOpenTickerFromNotesHub={basket.handleOpenTickerFromNotesHub}
            onOpenTickersInStudy={handleOpenTickersInStudy}
            onOpenNotesHub={nav.handleOpenNotesHub}
            onUpdateThesisNote={notes.handleUpdateThesisNote}
            onClearThesisNote={notes.handleClearThesisNote}
            onCreatePeerList={peerLists.handleCreatePeerList}
            onUpdatePeerList={peerLists.handleUpdatePeerList}
            onDeletePeerList={peerLists.handleDeletePeerList}
            onDuplicatePeerList={peerLists.handleDuplicatePeerList}
            onTogglePinPeerList={peerLists.handleTogglePinPeerList}
            onClonePublicPeerList={peerLists.handleClonePublicPeerList}
            onRemoveRecentStudy={recent.handleRemoveRecentStudy}
            onClearRecentStudies={recent.handleClearRecentStudies}
            onOpenScreenerMarket={handleOpenScreenerMarket}
            onOpenStudyList={basket.handleOpenStudyList}
            onFetchPeerList={peerLoader.handleFetchPeerList}
            onRefetchPeerList={peerLoader.handleRefetchPeerList}
            onRequestStockFetch={handleRequestStockFetch}
            onSignInWithGoogle={() => void auth.signInWithGoogle()}
            onSyncLocalListsToCloud={peerLists.handleSyncLocalListsToCloud}
            onLoadWorkspaceJson={persistence.handleLoadWorkspaceJson}
            onOpenImportHtml={() => nav.handleOpenImportHtml()}
          />
        ) : (
          <Suspense
            fallback={
              <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6">
                <div
                  role="status"
                  aria-live="polite"
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-16 text-center text-xs text-slate-500 dark:text-slate-400"
                >
                  Loading study workspace…
                </div>
              </div>
            }
          >
            <ActiveStudyWorkspace
              peers={ws.peers}
              panes={ws.panes}
              timeframe={ws.timeframe}
              fairComparison={ws.fairComparison}
              multiYAxis={ws.multiYAxis}
              reportingLagDays={reportingLagDays}
              focalTicker={ws.focalTicker}
              activeSoloTicker={activeSoloTicker}
              hiddenTickers={ws.hiddenTickers}
              guidanceByTicker={ws.guidanceByTicker}
              credibilityByTicker={derived.credibilityByTicker}
              guidanceLoading={ws.guidanceLoading}
              guidanceErrors={ws.guidanceErrors}
              showGuidanceOverlay={ws.showGuidanceOverlay}
              onToggleGuidanceOverlay={() => ws.setShowGuidanceOverlay((v) => !v)}
              onOpenGuidanceTrail={(ticker, entryId) =>
                ui.setActiveTrailSelection({ ticker, entryId })
              }
              onTogglePeerVisibility={chartActions.handleTogglePeerVisibility}
              onSelectSolo={chartActions.handleSelectSolo}
              onPaneMetricChange={chartActions.handlePaneMetricChange}
              onAddPane={chartActions.handleAddPane}
              onRemovePane={chartActions.handleRemovePane}
              onMovePane={chartActions.handleMovePane}
              onReorderPanes={chartActions.handleReorderPanes}
              isDefaultPanes={chartActions.isDefaultPanes}
              onResetDefaultPanes={chartActions.handleResetDefaultPanes}
              customMetrics={ws.customMetrics}
              onSaveCustomMetric={chartActions.handleSaveCustomMetric}
              onDeleteCustomMetric={chartActions.handleDeleteCustomMetric}
              onAddPaneWithMetric={chartActions.handleAddPaneWithMetric}
              savedLayouts={ws.savedLayouts}
              onApplyLayout={chartActions.handleApplyLayout}
              onSaveLayout={chartActions.handleSaveLayout}
              onDeleteLayout={chartActions.handleDeleteLayout}
              onFocusPeer={chartActions.handleFocusPeer}
              thesisNotes={notes.thesisNotes}
              notesSyncStatus={auth.user ? auth.researchSyncStatus : 'local'}
              onUpdateThesisNote={notes.handleUpdateThesisNote}
              onClearThesisNote={notes.handleClearThesisNote}
              requestedPeerMatrixTab={ui.requestedPeerMatrixTab}
              onFetchGuidance={(peer, refresh) => void guidanceFetch.handleFetchGuidance(peer, refresh)}
              onAddGuidanceEntry={guidanceCrud.handleAddGuidanceEntry}
              onDeleteGuidanceEntry={guidanceCrud.handleDeleteGuidanceEntry}
              onAddGuidanceDriver={guidanceCrud.handleAddGuidanceDriver}
              onDeleteGuidanceDriver={guidanceCrud.handleDeleteGuidanceDriver}
              onExportGuidanceJson={guidanceCrud.handleExportGuidanceJson}
              onExportGuidancePdf={guidanceFetch.handleExportGuidancePdf}
              onImportGuidanceJson={guidanceCrud.handleImportGuidanceJson}
              onOpenExternalPrompt={(ticker, reason) =>
                guidanceFetch.handleOpenExternalPrompt(ticker, reason, 'single')
              }
              externalImportNotice={ws.externalImportNotice}
              onDismissExternalNotice={() => ws.setExternalImportNotice(null)}
              archivedSnapshots={ws.snapshotsByTicker[activeGuidanceTicker] ?? []}
              onLoadSnapshots={(ticker) => void guidanceFetch.handleLoadGuidanceSnapshots(ticker)}
              onRestoreSnapshot={guidanceFetch.handleRestoreGuidanceSnapshot}
              isAdmin={admin.adminStatus.authenticated}
              projectedColumnsByTicker={derived.projectedColumnsByTicker}
              collapsedSections={ws.collapsedSections}
              onToggleSectionCollapse={chartActions.handleToggleSectionCollapse}
            />
          </Suspense>
        )}
      </main>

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
