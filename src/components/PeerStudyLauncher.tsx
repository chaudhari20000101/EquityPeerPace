import { useRef, useState, type ChangeEvent } from 'react';
import { ArrowLeft, Compass, FolderOpen, Plus, Upload } from 'lucide-react';
import type {
  CompanyPeerData,
  ManagementGuidance,
  PeerFetchProgressState,
  PeerListVisibility,
  SavedPeerList,
} from '../types/financial.ts';
import type { RecentStudyRecord } from '../utils/recentStudies.ts';
import { PeerGroupDirectory } from './PeerGroupDirectory.tsx';
import { SharedCachedStocksTable } from './SharedCachedStocksTable.tsx';
import { PeerListEditorForm } from './launcher/PeerListEditorForm.tsx';
import { RecentStudiesStrip } from './launcher/RecentStudiesStrip.tsx';
import { StarterTemplatesSection } from './launcher/StarterTemplatesSection.tsx';
import { LauncherGalleryBanners } from './launcher/LauncherGalleryBanners.tsx';
import { usePeerListEditor } from '../hooks/usePeerListEditor.ts';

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
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const editor = usePeerListEditor({
    isAdminAuthenticated,
    currentUserId,
    onCreatePeerList,
    onUpdatePeerList,
    onAfterCreate: () => setActiveGalleryTab('my'),
  });

  const handleWorkspaceFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      onLoadWorkspaceJson(text);
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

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
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            {activeStudyPeerCount > 0 && onReturnToActiveStudy && (
              <button
                type="button"
                onClick={onReturnToActiveStudy}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline mb-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Return to Active Study ({activeStudyPeerCount} stocks loaded)</span>
              </button>
            )}
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Choose a Peer Group to Study
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Nothing is fetched automatically on load. Pick one of your saved peer lists, explore
              the Public Community Gallery, build a custom list from Screener.in industries, or open
              cached stocks instantly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenScreenerMarket()}
              data-testid="launcher-explore-market-btn"
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Explore Screener Market</span>
            </button>
            <button
              type="button"
              onClick={() => editor.openCreateForm()}
              data-testid="launcher-new-list-btn"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Custom List</span>
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Load JSON</span>
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleWorkspaceFileChange}
              className="hidden"
              aria-label="Load workspace JSON backup"
            />
            <button
              type="button"
              onClick={onOpenImportHtml}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import HTML</span>
            </button>
          </div>
        </div>

        {editor.editorMode !== 'closed' && (
          <PeerListEditorForm
            editorFormRef={editor.editorFormRef}
            editorMode={editor.editorMode}
            editingList={editor.editingList}
            copySourceName={editor.copySourceName}
            isSignedIn={isSignedIn}
            formName={editor.formName}
            formSector={editor.formSector}
            formTickers={editor.formTickers}
            formNotes={editor.formNotes}
            formVisibility={editor.formVisibility}
            formError={editor.formError}
            onNameChange={editor.setFormName}
            onSectorChange={editor.setFormSector}
            onTickersChange={editor.setFormTickers}
            onNotesChange={editor.setFormNotes}
            onVisibilityChange={editor.setFormVisibility}
            onSubmit={editor.handleFormSubmit}
            onClose={editor.closeForm}
          />
        )}
      </section>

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

      <SharedCachedStocksTable
        cachedPeersByTicker={cachedPeersByTicker}
        guidanceByTicker={guidanceByTicker}
        savedPeerLists={savedPeerLists}
        publicPeerLists={publicPeerLists}
        onOpenStudyList={onOpenStudyList}
        onSaveAsList={(tickers, suggestedName) => editor.openCreateForm(tickers, suggestedName)}
      />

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
