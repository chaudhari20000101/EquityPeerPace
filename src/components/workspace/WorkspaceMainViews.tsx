import { Suspense, lazy } from 'react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
  PeerFetchProgressState,
  PeerListVisibility,
  SavedPeerList,
} from '../../types/financial.ts';
import type { RecentStudyRecord } from '../../utils/recentStudies.ts';
import type { StockThesisNote, ThesisNotesMap } from '../../utils/researchThesis.ts';
import { FetchProgressBanner } from '../FetchProgressBanner.tsx';
import { StudyLoadingSkeleton } from './WorkspaceFooter.tsx';

const PeerStudyLauncher = lazy(() =>
  import('../PeerStudyLauncher.tsx').then((m) => ({
    default: m.PeerStudyLauncher,
  })),
);
const GlobalNotesHub = lazy(() =>
  import('../GlobalNotesHub.tsx').then((m) => ({
    default: m.GlobalNotesHub,
  })),
);
const GuidanceScreenerHub = lazy(() =>
  import('../GuidanceScreenerHub.tsx').then((m) => ({
    default: m.GuidanceScreenerHub,
  })),
);

interface WorkspaceOverlayViewsProps {
  authError: string | null;
  onClearAuthError: () => void;
  fetchProgress: PeerFetchProgressState;
  onStopFetching: () => void;
  isScreenerOpen: boolean;
  screenerMode: 'guidance' | 'fundamentals';
  onScreenerModeChange: (mode: 'guidance' | 'fundamentals') => void;
  isNotesHubOpen: boolean;
  isLauncherOpen: boolean;
  isLoadingPeers: boolean;
  peers: CompanyPeerData[];
  thesisNotes: ThesisNotesMap;
  notesSyncStatus: 'local' | 'syncing' | 'synced' | 'error';
  notesHubInitialTicker: string | null;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  effectivePeerLists: SavedPeerList[];
  publicPeerLists: SavedPeerList[];
  publicGalleryLoaded: boolean;
  isSignedIn: boolean;
  adminStatus: AdminAuthStatus;
  currentUserId: string | null;
  currentUserName: string | null;
  isSigningIn: boolean;
  localOnlyListCount: number;
  recentStudies: RecentStudyRecord[];
  onGoHome: () => void;
  onBackToStudy: () => void;
  onOpenTickerFromNotesHub: (ticker: string) => void;
  onOpenTickersInStudy: (tickers: string[]) => void;
  onOpenNotesHub: (initialTicker?: string | null) => void;
  onUpdateThesisNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearThesisNote: (ticker: string) => void;
  onCreatePeerList: (input: {
    name: string;
    tickers: string[];
    sectorTag?: string;
    notes?: string;
    visibility?: PeerListVisibility;
  }) => SavedPeerList | null;
  onUpdatePeerList: (list: SavedPeerList) => void;
  onDeletePeerList: (id: string) => void;
  onDuplicatePeerList: (id: string) => void;
  onTogglePinPeerList: (id: string) => void;
  onClonePublicPeerList: (list: SavedPeerList) => Promise<void>;
  onRemoveRecentStudy: (id: string) => void;
  onClearRecentStudies: () => void;
  onOpenScreenerMarket: (initialTickers?: string[]) => void;
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    label?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onFetchPeerList?: (params: {
    tickers: string[];
    listId?: string | null;
    listName?: string | null;
  }) => void;
  onRefetchPeerList?: (params: {
    tickers: string[];
    listId?: string | null;
    listName?: string | null;
  }) => void;
  onRequestStockFetch: (ticker?: string) => void;
  onSignInWithGoogle: () => void;
  onSyncLocalListsToCloud?: () => Promise<void>;
  onLoadWorkspaceJson: (raw: string) => void;
  onOpenImportHtml: () => void;
}

export function WorkspaceStatusBanners({
  authError,
  onClearAuthError,
  fetchProgress,
  onStopFetching,
}: Pick<WorkspaceOverlayViewsProps, 'authError' | 'onClearAuthError' | 'fetchProgress' | 'onStopFetching'>) {
  if (!authError && !fetchProgress) return null;
  return (
    <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 space-y-4">
      {authError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 rounded-md"
        >
          <span>{authError}</span>
          <button
            type="button"
            onClick={onClearAuthError}
            className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-0 text-xs font-semibold underline cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 rounded"
          >
            Dismiss
          </button>
        </div>
      )}
      <FetchProgressBanner progress={fetchProgress} onStop={onStopFetching} />
    </div>
  );
}

export function WorkspaceHubOrLauncherView(props: WorkspaceOverlayViewsProps) {
  if (props.isScreenerOpen) {
    return (
      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6">
        <Suspense
          fallback={
            <div
              role="status"
              aria-live="polite"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-16 text-center text-xs text-slate-500 dark:text-slate-400"
            >
              Loading Guidance Screener…
            </div>
          }
        >
          <GuidanceScreenerHub
            mode={props.screenerMode}
            onModeChange={props.onScreenerModeChange}
            notes={props.thesisNotes}
            cachedPeersByTicker={props.cachedPeersByTicker}
            guidanceByTicker={props.guidanceByTicker}
            activePeerCount={props.peers.length}
            onBackHome={props.onGoHome}
            onBackToStudy={props.onBackToStudy}
            onOpenTickerInStudy={props.onOpenTickerFromNotesHub}
            onOpenTickersInStudy={props.onOpenTickersInStudy}
            onSavePeerList={(payload) =>
              props.onCreatePeerList({
                name: payload.name,
                tickers: payload.tickers,
                sectorTag: payload.sectorTag,
                visibility: props.adminStatus.authenticated ? 'public' : 'private',
              })
            }
            onAddTickerToNotes={(ticker) => props.onOpenNotesHub(ticker)}
          />
        </Suspense>
      </div>
    );
  }

  if (props.isNotesHubOpen) {
    return (
      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6">
        <Suspense
          fallback={
            <div
              role="status"
              aria-live="polite"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-16 text-center text-xs text-slate-500 dark:text-slate-400"
            >
              Loading Notes &amp; Buy-Zone Hub…
            </div>
          }
        >
          <GlobalNotesHub
            notes={props.thesisNotes}
            cachedPeersByTicker={props.cachedPeersByTicker}
            guidanceByTicker={props.guidanceByTicker}
            credibilityByTicker={props.credibilityByTicker}
            syncStatus={props.notesSyncStatus}
            onUpdateNote={props.onUpdateThesisNote}
            onClearNote={props.onClearThesisNote}
            onOpenTickerInStudy={props.onOpenTickerFromNotesHub}
            onOpenTickersInStudy={props.onOpenTickersInStudy}
            onBackHome={props.onGoHome}
            activePeerCount={props.peers.length}
            initialSelectedTicker={props.notesHubInitialTicker}
            onBackToStudy={props.onBackToStudy}
          />
        </Suspense>
      </div>
    );
  }

  if (!props.isLauncherOpen && props.isLoadingPeers && props.peers.length === 0) {
    return <StudyLoadingSkeleton />;
  }

  return (
    <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6">
      <Suspense
        fallback={
          <div
            role="status"
            aria-live="polite"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-16 text-center text-xs text-slate-500 dark:text-slate-400"
          >
            Loading Peer Study Launcher…
          </div>
        }
      >
        <PeerStudyLauncher
          savedPeerLists={props.effectivePeerLists}
          publicPeerLists={props.publicPeerLists}
          publicGalleryLoaded={props.publicGalleryLoaded}
          isSignedIn={props.isSignedIn}
          isAdminAuthenticated={props.adminStatus.authenticated}
          currentUserId={props.currentUserId}
          currentUserName={props.currentUserName}
          isSigningIn={props.isSigningIn}
          localOnlyListCount={props.localOnlyListCount}
          cachedPeersByTicker={props.cachedPeersByTicker}
          guidanceByTicker={props.guidanceByTicker}
          activeStudyPeerCount={props.peers.length}
          fetchProgress={props.fetchProgress}
          recentStudies={props.recentStudies}
          onRemoveRecentStudy={props.onRemoveRecentStudy}
          onClearRecentStudies={props.onClearRecentStudies}
          onReturnToActiveStudy={props.peers.length > 0 ? props.onBackToStudy : undefined}
          onOpenScreenerMarket={props.onOpenScreenerMarket}
          onOpenStudyList={props.onOpenStudyList}
          onFetchPeerList={props.onFetchPeerList}
          onRefetchPeerList={props.onRefetchPeerList}
          onStopFetching={props.onStopFetching}
          onRequestStockFetch={props.onRequestStockFetch}
          onCreatePeerList={props.onCreatePeerList}
          onUpdatePeerList={props.onUpdatePeerList}
          onDeletePeerList={props.onDeletePeerList}
          onDuplicatePeerList={props.onDuplicatePeerList}
          onTogglePinPeerList={props.onTogglePinPeerList}
          onClonePublicPeerList={props.onClonePublicPeerList}
          onSignInWithGoogle={props.onSignInWithGoogle}
          onSyncLocalListsToCloud={props.onSyncLocalListsToCloud}
          onLoadWorkspaceJson={props.onLoadWorkspaceJson}
          onOpenImportHtml={props.onOpenImportHtml}
        />
      </Suspense>
    </div>
  );
}
