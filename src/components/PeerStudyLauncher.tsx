import { lazy, Suspense, useState } from 'react';
import type {
  CompanyPeerData,
  ManagementGuidance,
  PeerFetchProgressState,
  PeerListVisibility,
  SavedPeerList,
} from '../types/financial.ts';
import type { RecentStudyRecord } from '../utils/recentStudies.ts';
import { PeerGroupDirectory } from './PeerGroupDirectory.tsx';
import { RecentStudiesStrip } from './launcher/RecentStudiesStrip.tsx';
import { StarterTemplatesSection } from './launcher/StarterTemplatesSection.tsx';
import { LauncherGalleryBanners } from './launcher/LauncherGalleryBanners.tsx';
import { LauncherHeroCard } from './launcher/LauncherHeroCard.tsx';
import { usePeerListEditor } from '../hooks/usePeerListEditor.ts';

const SharedCachedStocksTable = lazy(() =>
  import('./SharedCachedStocksTable.tsx').then((m) => ({
    default: m.SharedCachedStocksTable,
  })),
);

interface PeerStudyLauncherProps {
  savedPeerLists: SavedPeerList[];
  publicPeerLists: SavedPeerList[];
  publicGalleryLoaded: boolean;
  isSignedIn: boolean;
  isAdminAuthenticated?: boolean;
  currentUserId: string | null;
  currentUserName: string | null;
  isSigningIn: boolean;
  localOnlyListCount: number;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  activeStudyPeerCount: number;
  fetchProgress?: PeerFetchProgressState;
  recentStudies: RecentStudyRecord[];
  onRemoveRecentStudy: (id: string) => void;
  onClearRecentStudies: () => void;
  onReturnToActiveStudy?: () => void;
  onOpenScreenerMarket: (initialTickers?: string[]) => void;
  onRequestStockFetch?: (ticker?: string) => void;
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
  onStopFetching?: () => void;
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
  onSignInWithGoogle: () => void;
  onSyncLocalListsToCloud?: () => Promise<void>;
  onLoadWorkspaceJson: (rawJsonText: string) => void;
  onOpenImportHtml: () => void;
}

export function PeerStudyLauncher({
  savedPeerLists,
  publicPeerLists,
  publicGalleryLoaded,
  isSignedIn,
  isAdminAuthenticated = false,
  currentUserId,
  currentUserName,
  isSigningIn,
  localOnlyListCount,
  cachedPeersByTicker,
  guidanceByTicker,
  activeStudyPeerCount,
  fetchProgress,
  recentStudies,
  onRemoveRecentStudy,
  onClearRecentStudies,
  onReturnToActiveStudy,
  onOpenScreenerMarket,
  onRequestStockFetch,
  onOpenStudyList,
  onFetchPeerList,
  onRefetchPeerList,
  onStopFetching,
  onCreatePeerList,
  onUpdatePeerList,
  onDeletePeerList,
  onDuplicatePeerList,
  onTogglePinPeerList,
  onClonePublicPeerList,
  onSignInWithGoogle,
  onSyncLocalListsToCloud,
  onLoadWorkspaceJson,
  onOpenImportHtml,
}: PeerStudyLauncherProps) {
  const [activeGalleryTab, setActiveGalleryTab] = useState<'my' | 'public'>('my');
  const [cloningListId, setCloningListId] = useState<string | null>(null);
  const [syncingLocalLists, setSyncingLocalLists] = useState<boolean>(false);

  const editor = usePeerListEditor({
    isAdminAuthenticated,
    currentUserId,
    onCreatePeerList,
    onUpdatePeerList,
    onAfterCreate: () => setActiveGalleryTab('my'),
  });

  const handleCloneClick = async (list: SavedPeerList) => {
    setCloningListId(list.id);
    try {
      await onClonePublicPeerList(list);
      if (isSignedIn) {
        setActiveGalleryTab('my');
      }
    } finally {
      setCloningListId(null);
    }
  };

  const handleSyncLocalListsClick = async () => {
    if (!onSyncLocalListsToCloud) return;
    setSyncingLocalLists(true);
    try {
      await onSyncLocalListsToCloud();
    } finally {
      setSyncingLocalLists(false);
    }
  };

  return (
    <div className="space-y-8" data-testid="peer-study-launcher">
      <LauncherHeroCard
        activeStudyPeerCount={activeStudyPeerCount}
        isSignedIn={isSignedIn}
        editor={editor}
        onReturnToActiveStudy={onReturnToActiveStudy}
        onOpenScreenerMarket={onOpenScreenerMarket}
        onLoadWorkspaceJson={onLoadWorkspaceJson}
        onOpenImportHtml={onOpenImportHtml}
      />

      <RecentStudiesStrip
        studies={recentStudies}
        cachedPeersByTicker={cachedPeersByTicker}
        onOpenStudy={(study) =>
          onOpenStudyList({
            tickers: study.tickers,
            listId: study.listId ?? null,
            label: study.label ?? null,
            mode: 'cached-only',
          })
        }
        onRemoveStudy={onRemoveRecentStudy}
        onClearAll={onClearRecentStudies}
      />

      <section className="space-y-3" aria-labelledby="saved-lists-heading">
        <LauncherGalleryBanners
          activeGalleryTab={activeGalleryTab}
          savedCount={savedPeerLists.length}
          publicCount={publicPeerLists.length}
          isSignedIn={isSignedIn}
          isSigningIn={isSigningIn}
          currentUserName={currentUserName}
          localOnlyListCount={localOnlyListCount}
          syncingLocalLists={syncingLocalLists}
          onTabChange={setActiveGalleryTab}
          onSignInWithGoogle={onSignInWithGoogle}
          onSyncLocalListsClick={
            onSyncLocalListsToCloud ? () => void handleSyncLocalListsClick() : undefined
          }
        />

        <PeerGroupDirectory
          mode={activeGalleryTab}
          lists={activeGalleryTab === 'my' ? savedPeerLists : publicPeerLists}
          isLoaded={activeGalleryTab === 'my' ? true : publicGalleryLoaded}
          isSignedIn={isSignedIn}
          isAdminAuthenticated={isAdminAuthenticated}
          currentUserId={currentUserId}
          cachedPeersByTicker={cachedPeersByTicker}
          cloningListId={cloningListId}
          fetchProgress={fetchProgress}
          onOpenStudyList={onOpenStudyList}
          onFetchPeerList={onFetchPeerList}
          onRefetchPeerList={onRefetchPeerList}
          onStopFetching={onStopFetching}
          onUpdatePeerList={onUpdatePeerList}
          onEditPeerList={editor.openEditForm}
          onCopyAndCustomizeList={editor.openCopyForm}
          onDeletePeerList={onDeletePeerList}
          onDuplicatePeerList={onDuplicatePeerList}
          onTogglePinPeerList={onTogglePinPeerList}
          onClonePublicPeerList={handleCloneClick}
          onOpenScreenerMarket={() => onOpenScreenerMarket()}
          onCreatePeerListClick={() => editor.openCreateForm()}
          onSignInWithGoogle={onSignInWithGoogle}
        />
      </section>

      <Suspense
        fallback={
          <div className="h-44 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
        }
      >
        <SharedCachedStocksTable
          cachedPeersByTicker={cachedPeersByTicker}
          guidanceByTicker={guidanceByTicker}
          savedPeerLists={savedPeerLists}
          publicPeerLists={publicPeerLists}
          onOpenStudyList={onOpenStudyList}
          onSaveAsList={(tickers, suggestedName) => editor.openCreateForm(tickers, suggestedName)}
        />
      </Suspense>

      <StarterTemplatesSection
        savedPeerLists={savedPeerLists}
        cachedPeersByTicker={cachedPeersByTicker}
        isAdminAuthenticated={isAdminAuthenticated}
        fetchProgress={fetchProgress}
        onOpenStudyList={onOpenStudyList}
        onFetchPeerList={onFetchPeerList}
        onRequestStockFetch={onRequestStockFetch}
        onCreatePeerList={onCreatePeerList}
      />
    </div>
  );
}
