import { Suspense, lazy, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  FeedbackCategory,
  GuidanceDriverReference,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
  ImportPriceCsvResponse,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerFetchError,
  SavedPeerList,
} from '../types/financial.ts';
import type { FeedbackModalTab } from './CommunityFeedbackModal.tsx';
import type { SaveMarketPeerListPayload } from './ScreenerMarketExplorerModal.tsx';
import type { ParsedExternalGuidanceResult } from '../utils/guidancePrompt.ts';
import { orderPeersByTickers } from '../utils/appWorkspaceHelpers.ts';
import { savePeersToLocalDb } from '../utils/localWorkspaceDb.ts';

const ScreenerMarketExplorerModal = lazy(() =>
  import('./ScreenerMarketExplorerModal.tsx').then((m) => ({
    default: m.ScreenerMarketExplorerModal,
  })),
);
const ImportScreenerHtmlModal = lazy(() =>
  import('./ImportScreenerHtmlModal.tsx').then((m) => ({
    default: m.ImportScreenerHtmlModal,
  })),
);
const ImportPriceCsvModal = lazy(() =>
  import('./ImportPriceCsvModal.tsx').then((m) => ({
    default: m.ImportPriceCsvModal,
  })),
);
const GuidanceTrailDrawer = lazy(() =>
  import('./GuidanceTrailDrawer.tsx').then((m) => ({
    default: m.GuidanceTrailDrawer,
  })),
);
const ExternalLlmPromptModal = lazy(() =>
  import('./ExternalLlmPromptModal.tsx').then((m) => ({
    default: m.ExternalLlmPromptModal,
  })),
);
const DocumentationModal = lazy(() =>
  import('./DocumentationModal.tsx').then((m) => ({
    default: m.DocumentationModal,
  })),
);
const AdminAccessModal = lazy(() =>
  import('./AdminAccessModal.tsx').then((m) => ({
    default: m.AdminAccessModal,
  })),
);
const CommunityFeedbackModal = lazy(() =>
  import('./CommunityFeedbackModal.tsx').then((m) => ({
    default: m.CommunityFeedbackModal,
  })),
);
const KeyboardShortcutsModal = lazy(() =>
  import('./KeyboardShortcutsModal.tsx').then((m) => ({
    default: m.KeyboardShortcutsModal,
  })),
);

export interface AppModalsProps {
  drawerContext: {
    peer: CompanyPeerData;
    guidance: ManagementGuidance;
    entry: GuidancePeriodEntry;
    linkedDrivers: GuidanceDriverReference[];
  } | null;
  onCloseTrailDrawer: () => void;
  onAppendRevision: (
    ticker: string,
    entryId: string,
    snapshotInput: Omit<GuidanceRevisionSnapshot, 'id' | 'direction'>,
  ) => void;
  externalPromptModal: {
    open: boolean;
    ticker: string | null;
    scope: 'single' | 'batch';
    apiErrorReason: string | null;
  };
  setExternalPromptModal: Dispatch<
    SetStateAction<{
      open: boolean;
      ticker: string | null;
      scope: 'single' | 'batch';
      apiErrorReason: string | null;
    }>
  >;
  peers: CompanyPeerData[];
  tickers: string[];
  focalTicker: string | null;
  guidanceByTicker: Record<string, ManagementGuidance>;
  onConfirmExternalLlmImport: (result: ParsedExternalGuidanceResult) => void;
  htmlImportModal: { open: boolean; targetTicker: string | null };
  setHtmlImportModal: Dispatch<SetStateAction<{ open: boolean; targetTicker: string | null }>>;
  onHtmlImportSuccess: (result: {
    peers: CompanyPeerData[];
    warnings: string[];
    errors: PeerFetchError[];
  }) => void;
  priceCsvModal: { open: boolean; targetTicker: string | null };
  setPriceCsvModal: Dispatch<SetStateAction<{ open: boolean; targetTicker: string | null }>>;
  onPriceCsvImportSuccess: (response: ImportPriceCsvResponse) => void;
  marketExplorerModal: { open: boolean; initialTickers?: string[] };
  setMarketExplorerModal: Dispatch<
    SetStateAction<{ open: boolean; initialTickers?: string[] }>
  >;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  adminToken: string | null;
  adminStatus: AdminAuthStatus;
  setAdminStatus: Dispatch<SetStateAction<AdminAuthStatus>>;
  setAdminTokenState: (token: string | null) => void;
  adminModal: {
    open: boolean;
    reason: string | null;
    pendingAction: ((token: string) => void) | null;
  };
  setAdminModal: Dispatch<
    SetStateAction<{
      open: boolean;
      reason: string | null;
      pendingAction: ((token: string) => void) | null;
    }>
  >;
  refreshAdminStatusFromServer: (overrideToken?: string | null) => Promise<void>;
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  peersRef: MutableRefObject<CompanyPeerData[]>;
  setCachedPeersByTicker: Dispatch<SetStateAction<Record<string, CompanyPeerData>>>;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setPeers: Dispatch<SetStateAction<CompanyPeerData[]>>;
  onGoHome: () => void;
  onSaveFromMarketExplorer: (payload: SaveMarketPeerListPayload) => SavedPeerList | null;
  feedbackModal: {
    open: boolean;
    tab: FeedbackModalTab;
    category: FeedbackCategory;
    ticker: string | null;
  };
  setFeedbackModal: Dispatch<
    SetStateAction<{
      open: boolean;
      tab: FeedbackModalTab;
      category: FeedbackCategory;
      ticker: string | null;
    }>
  >;
  onOpenStudyList: (options: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  isDocsOpen: boolean;
  setIsDocsOpen: Dispatch<SetStateAction<boolean>>;
  isShortcutsOpen: boolean;
  onCloseShortcuts: () => void;
}

export function AppModals({
  drawerContext,
  onCloseTrailDrawer,
  onAppendRevision,
  externalPromptModal,
  setExternalPromptModal,
  peers,
  tickers,
  focalTicker,
  guidanceByTicker,
  onConfirmExternalLlmImport,
  htmlImportModal,
  setHtmlImportModal,
  onHtmlImportSuccess,
  priceCsvModal,
  setPriceCsvModal,
  onPriceCsvImportSuccess,
  marketExplorerModal,
  setMarketExplorerModal,
  cachedPeersByTicker,
  adminToken,
  adminStatus,
  setAdminStatus,
  setAdminTokenState,
  adminModal,
  setAdminModal,
  refreshAdminStatusFromServer,
  localCacheByTickerRef,
  peersRef,
  setCachedPeersByTicker,
  setLocalCacheStatus,
  setPeers,
  onGoHome,
  onSaveFromMarketExplorer,
  feedbackModal,
  setFeedbackModal,
  onOpenStudyList,
  isDocsOpen,
  setIsDocsOpen,
  isShortcutsOpen,
  onCloseShortcuts,
}: AppModalsProps) {
  return (
    <Suspense fallback={null}>
      {drawerContext && (
        <GuidanceTrailDrawer
          peer={drawerContext.peer}
          entry={drawerContext.entry}
          allEntries={drawerContext.guidance.entries}
          linkedDrivers={drawerContext.linkedDrivers}
          onClose={onCloseTrailDrawer}
          onAppendRevision={onAppendRevision}
        />
      )}

      {externalPromptModal.open && (
        <ExternalLlmPromptModal
          isOpen={externalPromptModal.open}
          peers={peers}
          initialTicker={externalPromptModal.ticker}
          initialScope={externalPromptModal.scope}
          apiErrorReason={externalPromptModal.apiErrorReason}
          existingGuidanceByTicker={guidanceByTicker}
          onClose={() =>
            setExternalPromptModal((prev) => ({
              ...prev,
              open: false,
              apiErrorReason: null,
            }))
          }
          onConfirmImport={onConfirmExternalLlmImport}
        />
      )}

      {htmlImportModal.open && (
        <ImportScreenerHtmlModal
          isOpen={htmlImportModal.open}
          targetTicker={htmlImportModal.targetTicker}
          onClose={() => setHtmlImportModal({ open: false, targetTicker: null })}
          onImportSuccess={onHtmlImportSuccess}
        />
      )}

      {priceCsvModal.open && (
        <ImportPriceCsvModal
          isOpen={priceCsvModal.open}
          peers={peers}
          targetTicker={priceCsvModal.targetTicker}
          onClose={() => setPriceCsvModal({ open: false, targetTicker: null })}
          onImportSuccess={onPriceCsvImportSuccess}
        />
      )}

      {marketExplorerModal.open && (
        <ScreenerMarketExplorerModal
          isOpen={marketExplorerModal.open}
          cachedPeersByTicker={cachedPeersByTicker}
          initialTickers={marketExplorerModal.initialTickers}
          adminToken={adminToken}
          onRequireAdmin={(reason) =>
            setAdminModal({ open: true, reason, pendingAction: null })
          }
          onGoHome={onGoHome}
          onClose={() => setMarketExplorerModal({ open: false })}
          onSavePeerList={onSaveFromMarketExplorer}
        />
      )}

      {adminModal.open && (
        <AdminAccessModal
          open={adminModal.open}
          adminStatus={adminStatus}
          adminToken={adminToken}
          reason={adminModal.reason}
          onClose={() => setAdminModal({ open: false, reason: null, pendingAction: null })}
          onAuthenticated={(token, nextStatus) => {
            setAdminTokenState(token);
            setAdminStatus(nextStatus);
            const pending = adminModal.pendingAction;
            setAdminModal({ open: false, reason: null, pendingAction: null });
            if (pending) {
              pending(token);
            }
          }}
          onLogout={() => {
            setAdminTokenState(null);
            setAdminStatus((prev) => ({
              ...prev,
              authenticated: false,
              unreadInboxCount: undefined,
              pendingStockRequestCount: undefined,
            }));
            void refreshAdminStatusFromServer(null);
            onGoHome();
          }}
          onInboxCountsChange={(counts) => {
            setAdminStatus((prev) => ({
              ...prev,
              unreadInboxCount: counts.unreadInboxCount,
              pendingStockRequestCount: counts.pendingStockRequestCount,
            }));
          }}
          onStockFetchedFromInbox={(fetchedPeer) => {
            const nextCache = {
              ...localCacheByTickerRef.current,
              [fetchedPeer.ticker]: fetchedPeer,
            };
            localCacheByTickerRef.current = nextCache;
            setCachedPeersByTicker(nextCache);
            void savePeersToLocalDb([fetchedPeer]);
            setLocalCacheStatus((prev) => ({
              ...prev,
              cachedPeerCount: Object.keys(nextCache).length,
              lastSavedAt: fetchedPeer.fetchedAt,
            }));
            if (tickers.includes(fetchedPeer.ticker)) {
              const nextList = orderPeersByTickers(
                [...peersRef.current.filter((p) => p.ticker !== fetchedPeer.ticker), fetchedPeer],
                tickers,
              );
              peersRef.current = nextList;
              setPeers(nextList);
            }
          }}
        />
      )}

      {feedbackModal.open && (
        <CommunityFeedbackModal
          isOpen={feedbackModal.open}
          initialTab={feedbackModal.tab}
          initialCategory={feedbackModal.category}
          initialTicker={feedbackModal.ticker}
          activeTickers={tickers}
          focalTicker={focalTicker}
          peerCount={peers.length}
          cachedPeersByTicker={cachedPeersByTicker}
          isAdminAuthenticated={adminStatus.authenticated}
          adminToken={adminToken}
          onOpenAdminLogin={() => {
            setFeedbackModal((prev) => ({ ...prev, open: false }));
            setAdminModal({
              open: true,
              reason: 'Sign in with Google or unlock Admin to submit requests or fetch missing stocks.',
              pendingAction: null,
            });
          }}
          onGoHome={onGoHome}
          onClose={() => setFeedbackModal((prev) => ({ ...prev, open: false }))}
          onOpenTickerInStudy={(selectedTicker) => {
            const nextTickers = [
              selectedTicker,
              ...tickers.filter((t) => t !== selectedTicker),
            ];
            onOpenStudyList({
              tickers: nextTickers,
              listId: null,
              mode: 'cached-only',
            });
          }}
          onFeedbackSubmitted={() => {
            if (adminStatus.authenticated) {
              void refreshAdminStatusFromServer();
            }
          }}
        />
      )}

      {isDocsOpen && (
        <DocumentationModal
          isOpen={isDocsOpen}
          onGoHome={onGoHome}
          onClose={() => setIsDocsOpen(false)}
        />
      )}

      {isShortcutsOpen && (
        <KeyboardShortcutsModal
          isOpen={isShortcutsOpen}
          onClose={onCloseShortcuts}
        />
      )}
    </Suspense>
  );
}
