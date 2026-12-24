import { lazy, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  FeedbackCategory,
  LocalCacheStatusSummary,
} from '../types/financial.ts';
import type { FeedbackModalTab } from './CommunityFeedbackModal.tsx';
import { orderPeersByTickers } from '../utils/appWorkspaceHelpers.ts';
import { savePeersToLocalDb } from '../utils/localWorkspaceDb.ts';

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

interface AppAdminAndFeedbackModalsProps {
  peers: CompanyPeerData[];
  tickers: string[];
  focalTicker: string | null;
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
}

export function AppAdminAndFeedbackModals({
  peers,
  tickers,
  focalTicker,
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
  feedbackModal,
  setFeedbackModal,
  onOpenStudyList,
}: AppAdminAndFeedbackModalsProps) {
  return (
    <>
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
    </>
  );
}
