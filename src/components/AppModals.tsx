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
import { AppAdminAndFeedbackModals } from './AppAdminAndFeedbackModals.tsx';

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

      <AppAdminAndFeedbackModals
        peers={peers}
        tickers={tickers}
        focalTicker={focalTicker}
        cachedPeersByTicker={cachedPeersByTicker}
        adminToken={adminToken}
        adminStatus={adminStatus}
        setAdminStatus={setAdminStatus}
        setAdminTokenState={setAdminTokenState}
        adminModal={adminModal}
        setAdminModal={setAdminModal}
        refreshAdminStatusFromServer={refreshAdminStatusFromServer}
        localCacheByTickerRef={localCacheByTickerRef}
        peersRef={peersRef}
        setCachedPeersByTicker={setCachedPeersByTicker}
        setLocalCacheStatus={setLocalCacheStatus}
        setPeers={setPeers}
        onGoHome={onGoHome}
        feedbackModal={feedbackModal}
        setFeedbackModal={setFeedbackModal}
        onOpenStudyList={onOpenStudyList}
      />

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
