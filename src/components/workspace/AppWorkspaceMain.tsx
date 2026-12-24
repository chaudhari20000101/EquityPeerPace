import { Suspense, lazy } from 'react';
import { WorkspaceHubOrLauncherView, WorkspaceStatusBanners } from './WorkspaceMainViews.tsx';
import type { useAppController } from '../../hooks/useAppController.ts';

const ActiveStudyWorkspace = lazy(() =>
  import('./ActiveStudyWorkspace.tsx').then((m) => ({
    default: m.ActiveStudyWorkspace,
  })),
);

type AppControllerReturn = ReturnType<typeof useAppController>;

interface AppWorkspaceMainProps {
  ctrl: AppControllerReturn;
}

export function AppWorkspaceMain({ ctrl }: AppWorkspaceMainProps) {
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
    activeSoloTicker,
    activeGuidanceTicker,
    showHubOrLauncher,
    handleRequestStockFetch,
    handleOpenScreenerMarket,
    handleBackToStudy,
    handleOpenTickersInStudy,
  } = ctrl;

  return (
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
          screenerMode={ui.screenerMode}
          onScreenerModeChange={ui.setScreenerMode}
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
            radarWeights={ws.radarWeights}
            onChangeRadarWeights={ws.setRadarWeights}
            requestedPeerMatrixTab={ui.requestedPeerMatrixTab}
            onActivePeerMatrixTabChange={ui.setActivePeerMatrixTab}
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
  );
}
