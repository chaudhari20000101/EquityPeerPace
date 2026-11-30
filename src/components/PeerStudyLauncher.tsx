import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  CloudUpload,
  Compass,
  Copy,
  Database,
  DownloadCloud,
  EyeOff,
  FolderOpen,
  Globe,
  Loader2,
  LogIn,
  MessageSquarePlus,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  ManagementGuidance,
  PeerListVisibility,
  SavedPeerList,
} from '../types/financial.ts';
import { PEER_PRESETS } from './PeerBasketBar.tsx';
import { formatCurrencyInr } from '../utils/formatters.ts';
import { formatFetchDateShort, formatLocalSaveTimestamp } from '../utils/localWorkspaceDb.ts';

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
  onReturnToActiveStudy?: () => void;
  onOpenScreenerMarket: (initialTickers?: string[]) => void;
  onRequestStockFetch?: (ticker?: string) => void;
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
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

function parseTickersField(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((t) => t.trim().toUpperCase().replace(/\.(NS|BO)$/i, ''))
        .filter((t) => /^[A-Z0-9&._-]{1,20}$/.test(t)),
    ),
  );
}

function getLatestQuarterLabel(peer: CompanyPeerData): string {
  const cols = peer.screener.quarters.columns;
  return cols.length > 0 ? cols[cols.length - 1] : '—';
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
  onReturnToActiveStudy,
  onOpenScreenerMarket,
  onRequestStockFetch,
  onOpenStudyList,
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
  const [gallerySearch, setGallerySearch] = useState('');
  const [myVisibilityFilter, setMyVisibilityFilter] = useState<'all' | 'public' | 'private'>('all');
  const [cloningListId, setCloningListId] = useState<string | null>(null);
  const [syncingLocalLists, setSyncingLocalLists] = useState<boolean>(false);

  const [editorMode, setEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingList, setEditingList] = useState<SavedPeerList | null>(null);
  const [formName, setFormName] = useState('');
  const [formSector, setFormSector] = useState('');
  const [formTickers, setFormTickers] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formVisibility, setFormVisibility] = useState<PeerListVisibility>('public');
  const [formError, setFormError] = useState<string | null>(null);

  const [cachedSearch, setCachedSearch] = useState('');
  const [selectedCachedTickers, setSelectedCachedTickers] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const filteredMyLists = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return savedPeerLists.filter((list) => {
      const vis = list.visibility === 'private' ? 'private' : 'public';
      if (myVisibilityFilter !== 'all' && vis !== myVisibilityFilter) return false;
      if (!q) return true;
      return (
        list.name.toLowerCase().includes(q) ||
        (list.sectorTag ?? '').toLowerCase().includes(q) ||
        (list.notes ?? '').toLowerCase().includes(q) ||
        list.tickers.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [savedPeerLists, gallerySearch, myVisibilityFilter]);

  const filteredPublicLists = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    if (!q) return publicPeerLists;
    return publicPeerLists.filter(
      (list) =>
        list.name.toLowerCase().includes(q) ||
        (list.sectorTag ?? '').toLowerCase().includes(q) ||
        (list.ownerName ?? '').toLowerCase().includes(q) ||
        (list.notes ?? '').toLowerCase().includes(q) ||
        list.tickers.some((t) => t.toLowerCase().includes(q)),
    );
  }, [publicPeerLists, gallerySearch]);

  const cachedPeersList = useMemo(() => {
    const all = Object.values(cachedPeersByTicker).sort((a, b) =>
      (b.fetchedAt || '').localeCompare(a.fetchedAt || ''),
    );
    const q = cachedSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (p) => p.ticker.toLowerCase().includes(q) || p.companyName.toLowerCase().includes(q),
    );
  }, [cachedPeersByTicker, cachedSearch]);

  const totalCachedCount = Object.keys(cachedPeersByTicker).length;

  const openCreateForm = (
    prefillTickers?: string[],
    prefillName?: string,
    prefillSector?: string,
  ) => {
    setEditorMode('create');
    setEditingList(null);
    setFormName(prefillName || '');
    setFormSector(prefillSector || '');
    setFormTickers(prefillTickers ? prefillTickers.join(', ') : '');
    setFormNotes('');
    setFormVisibility('public');
    setFormError(null);
  };

  const openEditForm = (list: SavedPeerList) => {
    setEditorMode('edit');
    setEditingList(list);
    setFormName(list.name);
    setFormSector(list.sectorTag || '');
    setFormTickers(list.tickers.join(', '));
    setFormNotes(list.notes || '');
    setFormVisibility(list.visibility === 'private' ? 'private' : 'public');
    setFormError(null);
  };

  const closeForm = () => {
    setEditorMode('closed');
    setEditingList(null);
    setFormError(null);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = formName.trim();
    if (!trimmedName) {
      setFormError('Enter a name for this peer list.');
      return;
    }
    const parsedTickers = parseTickersField(formTickers);
    if (parsedTickers.length === 0) {
      setFormError('Enter 1 to 15 valid NSE/BSE ticker symbols separated by commas or spaces.');
      return;
    }
    if (parsedTickers.length > 15) {
      setFormError(`Peer lists support up to 15 stocks (entered ${parsedTickers.length}).`);
      return;
    }

    if (editorMode === 'edit' && editingList) {
      onUpdatePeerList({
        ...editingList,
        name: trimmedName,
        tickers: parsedTickers,
        sectorTag: formSector.trim() || undefined,
        notes: formNotes.trim() || undefined,
        visibility: formVisibility,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onCreatePeerList({
        name: trimmedName,
        tickers: parsedTickers,
        sectorTag: formSector.trim() || undefined,
        notes: formNotes.trim() || undefined,
        visibility: formVisibility,
      });
      setActiveGalleryTab('my');
    }
    closeForm();
  };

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

  const toggleCachedTicker = (ticker: string) => {
    setSelectedCachedTickers((prev) => {
      if (prev.includes(ticker)) return prev.filter((t) => t !== ticker);
      if (prev.length >= 15) return prev;
      return [...prev, ticker];
    });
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
      {/* Header + Primary Action Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            {activeStudyPeerCount > 0 && onReturnToActiveStudy && (
              <button
                type="button"
                onClick={onReturnToActiveStudy}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline mb-1 cursor-pointer"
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
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Explore Screener Market</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateForm()}
              data-testid="launcher-new-list-btn"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Custom List</span>
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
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
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import HTML</span>
            </button>
          </div>
        </div>

        {/* Inline Create / Edit Saved Peer List Form */}
        {editorMode !== 'closed' && (
          <form
            onSubmit={handleFormSubmit}
            data-testid="peer-list-editor-form"
            className="mt-4 p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-md space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {editorMode === 'edit'
                  ? `Edit Peer List — ${editingList?.name}`
                  : 'Create Custom Peer List'}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
                aria-label="Close list editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  List Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  maxLength={80}
                  placeholder="e.g. Value Retail Core"
                  data-testid="list-editor-name"
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Sector / Industry Tag
                </label>
                <input
                  type="text"
                  value={formSector}
                  onChange={(e) => setFormSector(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. Diversified Retail"
                  data-testid="list-editor-sector"
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Tickers (1–15, comma or space separated) *
                </label>
                <input
                  type="text"
                  value={formTickers}
                  onChange={(e) => setFormTickers(e.target.value)}
                  placeholder="TRENT, V2RETAIL, VMART, STYLEBAAZA"
                  data-testid="list-editor-tickers"
                  className="w-full h-9 px-3 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2 space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Research Notes (optional)
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  maxLength={400}
                  placeholder="Key thesis, store expansion watch, or margin comparison notes"
                  data-testid="list-editor-notes"
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Gallery Visibility
                </label>
                <div className="grid grid-cols-2 gap-1.5 h-9">
                  <button
                    type="button"
                    onClick={() => setFormVisibility('public')}
                    data-testid="list-editor-vis-public"
                    className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-md border cursor-pointer transition-colors ${
                      formVisibility === 'public'
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 dark:border-blue-500 text-blue-800 dark:text-blue-200'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Public</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormVisibility('private')}
                    data-testid="list-editor-vis-private"
                    className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-md border cursor-pointer transition-colors ${
                      formVisibility === 'private'
                        ? 'bg-slate-200 dark:bg-slate-800 border-slate-700 dark:border-slate-400 text-slate-900 dark:text-slate-100'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Private</span>
                  </button>
                </div>
              </div>
            </div>

            {formError && (
              <p className="text-xs text-red-700 dark:text-red-300 font-medium">{formError}</p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closeForm}
                className="h-8 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="list-editor-save-btn"
                className="h-8 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer"
              >
                {editorMode === 'edit' ? 'Update Peer List' : 'Save Peer List'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Section 1: Multi-User Peer Lists & Public Community Gallery */}
      <section className="space-y-3" aria-labelledby="saved-lists-heading">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div
              role="tablist"
              aria-label="Peer list galleries"
              className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeGalleryTab === 'my'}
                onClick={() => setActiveGalleryTab('my')}
                data-testid="tab-my-peer-lists"
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  activeGalleryTab === 'my'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {isSignedIn ? (
                  <Cloud className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                ) : (
                  <Database className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                )}
                <span>My Peer Lists</span>
                <span className="font-mono text-[11px] opacity-75">({savedPeerLists.length})</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeGalleryTab === 'public'}
                onClick={() => setActiveGalleryTab('public')}
                data-testid="tab-public-gallery"
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  activeGalleryTab === 'public'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>Public Community Gallery</span>
                <span className="font-mono text-[11px] opacity-75">({publicPeerLists.length})</span>
              </button>
            </div>

            {activeGalleryTab === 'my' && savedPeerLists.length > 0 && (
              <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden bg-white dark:bg-slate-900 text-[11px] font-medium">
                {(['all', 'public', 'private'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setMyVisibilityFilter(mode)}
                    className={`px-2.5 h-8 capitalize cursor-pointer transition-colors ${
                      myVisibilityFilter === mode
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative w-full md:w-64">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={gallerySearch}
              onChange={(e) => setGallerySearch(e.target.value)}
              data-testid="gallery-search-input"
              placeholder={
                activeGalleryTab === 'my'
                  ? 'Filter your peer lists or tickers…'
                  : 'Search public lists, authors, tickers…'
              }
              className="w-full h-9 pl-8 pr-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Account Sync Callout Bar */}
        {activeGalleryTab === 'my' && !isSignedIn && (
          <div
            data-testid="guest-sync-banner"
            className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/70 rounded-md px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
          >
            <div className="text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Guest Mode:
              </span>{' '}
              Browse all already-fetched stocks, charts, peer matrices, and guidance reports right
              away. Sign in with Google to request new stock fetches, message Admin, or sync
              personal peer lists.
            </div>
            <button
              type="button"
              onClick={onSignInWithGoogle}
              disabled={isSigningIn}
              data-testid="launcher-google-signin-btn"
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isSigningIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Sign in with Google</span>
            </button>
          </div>
        )}

        {activeGalleryTab === 'my' && isSignedIn && localOnlyListCount > 0 && onSyncLocalListsToCloud && (
          <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/70 rounded-md px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="text-emerald-900 dark:text-emerald-200">
              Signed in as <span className="font-semibold">{currentUserName || 'Google user'}</span>.{' '}
              Found <span className="font-mono font-semibold">{localOnlyListCount}</span> local peer{' '}
              {localOnlyListCount === 1 ? 'list' : 'lists'} from before sign-in.
            </div>
            <button
              type="button"
              onClick={() => void handleSyncLocalListsClick()}
              disabled={syncingLocalLists}
              data-testid="sync-local-lists-cloud-btn"
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md shrink-0 cursor-pointer disabled:opacity-60"
            >
              {syncingLocalLists ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Sync {localOnlyListCount} to Cloud</span>
            </button>
          </div>
        )}

        {/* TAB 1: MY PEER LISTS */}
        {activeGalleryTab === 'my' ? (
          filteredMyLists.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p
                  id="saved-lists-heading"
                  className="text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  {savedPeerLists.length === 0
                    ? 'No custom peer lists saved yet'
                    : 'No peer lists match your current filter'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {savedPeerLists.length === 0
                    ? 'Browse ~188 Screener.in industries, create a manual list, clone from the Public Gallery, or save a starter template below.'
                    : 'Clear your search or visibility filter to see all saved lists.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenScreenerMarket()}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Browse Screener Market</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateForm()}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Manually</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
              data-testid="saved-peer-lists-grid"
            >
              {filteredMyLists.map((list) => {
                const cachedCount = list.tickers.filter((t) => Boolean(cachedPeersByTicker[t])).length;
                const missingCount = list.tickers.length - cachedCount;
                const isDeleting = confirmDeleteId === list.id;

                return (
                  <article
                    key={list.id}
                    data-testid={`saved-list-card-${list.id}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {list.name}
                            </h3>
                            {list.pinned && (
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                                Pinned
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onUpdatePeerList({
                                  ...list,
                                  visibility: list.visibility === 'private' ? 'public' : 'private',
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              data-testid={`toggle-visibility-${list.id}`}
                              title={
                                list.visibility === 'private'
                                  ? 'Private list — click to make Public in the Community Gallery'
                                  : 'Public list (default) — click to make Private'
                              }
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                                list.visibility === 'private'
                                  ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                  : 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300'
                              }`}
                            >
                              {list.visibility === 'private' ? (
                                <>
                                  <EyeOff className="w-2.5 h-2.5" aria-hidden="true" />
                                  <span>Private</span>
                                </>
                              ) : (
                                <>
                                  <Globe className="w-2.5 h-2.5" aria-hidden="true" />
                                  <span>Public</span>
                                </>
                              )}
                            </button>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                            {list.sectorTag && <span>{list.sectorTag}</span>}
                            {list.sectorTag && <span>·</span>}
                            <span className="font-mono tabular-nums">
                              {list.tickers.length} {list.tickers.length === 1 ? 'stock' : 'stocks'}
                            </span>
                            {(list.cloneCount ?? 0) > 0 && (
                              <>
                                <span>·</span>
                                <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                                  {list.cloneCount} {list.cloneCount === 1 ? 'clone' : 'clones'}
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span>Updated {formatLocalSaveTimestamp(list.updatedAt)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onTogglePinPeerList(list.id)}
                            title={list.pinned ? 'Unpin list' : 'Pin list to top'}
                            className="p-1 text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer"
                          >
                            {list.pinned ? (
                              <PinOff className="w-3.5 h-3.5" />
                            ) : (
                              <Pin className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(list)}
                            title="Edit list"
                            className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicatePeerList(list.id)}
                            title="Duplicate list"
                            className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(isDeleting ? null : list.id)}
                            title="Delete list"
                            className="p-1 text-slate-400 hover:text-red-700 dark:hover:text-red-400 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isDeleting && (
                        <div className="p-2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded flex items-center justify-between gap-2 text-xs">
                          <span className="text-red-800 dark:text-red-200 font-medium">
                            Delete this saved list?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePeerList(list.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-0.5 text-[11px] font-semibold bg-red-700 text-white rounded cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}

                      {list.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {list.notes}
                        </p>
                      )}

                      {/* Per-Ticker Cache Status Grid */}
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {list.tickers.map((ticker) => {
                          const cached = cachedPeersByTicker[ticker];
                          return (
                            <span
                              key={ticker}
                              title={
                                cached
                                  ? `${cached.companyName} · Last fetched ${formatFetchDateShort(cached.fetchedAt)}`
                                  : `${ticker} · Not fetched yet`
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono rounded border ${
                                cached
                                  ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
                                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <span className="font-semibold">{ticker}</span>
                              <span className="text-[10px] font-sans opacity-80">
                                {cached ? formatFetchDateShort(cached.fetchedAt) : 'New'}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Card Footer: Cache Summary + Explicit Load Actions */}
                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          {missingCount === 0 ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span className="font-mono tabular-nums">
                            {cachedCount}/{list.tickers.length} cached
                            {missingCount > 0 ? ` · ${missingCount} to fetch` : ' · Ready instant'}
                          </span>
                        </span>
                        {list.source === 'firestore' && (
                          <span className="text-[10px] text-blue-700 dark:text-blue-400 font-medium">
                            Cloud synced
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {missingCount === 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStudyList({
                                tickers: list.tickers,
                                listId: list.id,
                                mode: 'cached-only',
                              })
                            }
                            data-testid={`open-saved-list-instant-${list.id}`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md transition-colors cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Open Study (Instant)</span>
                          </button>
                        ) : cachedCount > 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenStudyList({
                                  tickers: list.tickers,
                                  listId: list.id,
                                  mode: 'cached-only',
                                })
                              }
                              data-testid={`open-saved-list-cached-${list.id}`}
                              className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Play className="w-3 h-3" aria-hidden="true" />
                              <span>Open Cached ({cachedCount})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenStudyList({
                                  tickers: list.tickers,
                                  listId: list.id,
                                  mode: 'fetch-missing',
                                })
                              }
                              data-testid={`open-saved-list-fetch-${list.id}`}
                              className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Fetch {missingCount} &amp; Study</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStudyList({
                                tickers: list.tickers,
                                listId: list.id,
                                mode: 'fetch-missing',
                              })
                            }
                            data-testid={`open-saved-list-fetch-${list.id}`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
                          >
                            <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Fetch &amp; Study ({list.tickers.length})</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : /* TAB 2: PUBLIC COMMUNITY GALLERY */ !publicGalleryLoaded ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-6 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-blue-700 dark:text-blue-400" />
            <span>Loading Public Community Gallery from Firestore…</span>
          </div>
        ) : filteredPublicLists.length === 0 ? (
          <div
            data-testid="public-gallery-empty"
            className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-md p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {publicPeerLists.length === 0
                  ? 'No public community peer lists published yet'
                  : 'No public lists match your search'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {publicPeerLists.length === 0
                  ? 'Sign in with Google and save any peer list as Public (default) to share it with the community.'
                  : 'Try searching by a different sector, author name, or stock ticker.'}
              </p>
            </div>
            {!isSignedIn && publicPeerLists.length === 0 && (
              <button
                type="button"
                onClick={onSignInWithGoogle}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in to Publish</span>
              </button>
            )}
          </div>
        ) : (
          <div
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
            data-testid="public-gallery-grid"
          >
            {filteredPublicLists.map((list) => {
              const cachedCount = list.tickers.filter((t) => Boolean(cachedPeersByTicker[t])).length;
              const missingCount = list.tickers.length - cachedCount;
              const isOwnList = Boolean(currentUserId && list.ownerId === currentUserId);
              const isCloning = cloningListId === list.id;

              return (
                <article
                  key={list.id}
                  data-testid={`public-list-card-${list.id}`}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {list.name}
                          </h3>
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
                            <Globe className="w-2.5 h-2.5" aria-hidden="true" />
                            <span>Public</span>
                          </span>
                          {isOwnList && (
                            <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-400">
                              Yours
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span>by {list.ownerName || 'Community Member'}</span>
                          {list.sectorTag && (
                            <>
                              <span>·</span>
                              <span>{list.sectorTag}</span>
                            </>
                          )}
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {list.tickers.length} {list.tickers.length === 1 ? 'stock' : 'stocks'}
                          </span>
                          {(list.cloneCount ?? 0) > 0 && (
                            <>
                              <span>·</span>
                              <span className="font-mono tabular-nums">
                                {list.cloneCount} {list.cloneCount === 1 ? 'clone' : 'clones'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {list.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {list.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {list.tickers.map((ticker) => {
                        const cached = cachedPeersByTicker[ticker];
                        return (
                          <span
                            key={ticker}
                            title={
                              cached
                                ? `${cached.companyName} · Shared cache ${formatFetchDateShort(cached.fetchedAt)}`
                                : `${ticker} · Not yet in shared cache`
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono rounded border ${
                              cached
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
                                : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="font-semibold">{ticker}</span>
                            <span className="text-[10px] font-sans opacity-80">
                              {cached ? formatFetchDateShort(cached.fetchedAt) : 'New'}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        {missingCount === 0 ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span className="font-mono tabular-nums">
                          {cachedCount}/{list.tickers.length} cached
                          {missingCount > 0 ? ` · ${missingCount} uncached` : ' · Ready instant'}
                        </span>
                      </span>
                      <span>{formatLocalSaveTimestamp(list.updatedAt)}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenStudyList({
                            tickers: list.tickers,
                            listId: list.id,
                            mode:
                              missingCount === 0
                                ? 'cached-only'
                                : cachedCount > 0
                                  ? 'cached-only'
                                  : 'fetch-missing',
                          })
                        }
                        data-testid={`open-public-list-${list.id}`}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-semibold text-white rounded-md transition-colors cursor-pointer ${
                          missingCount === 0
                            ? 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                            : 'bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {missingCount === 0
                            ? 'Open Instant'
                            : cachedCount > 0
                              ? `Open Cached (${cachedCount})`
                              : 'Open Study'}
                        </span>
                      </button>

                      {!isOwnList && (
                        <button
                          type="button"
                          onClick={() => void handleCloneClick(list)}
                          disabled={isCloning}
                          data-testid={`clone-public-list-${list.id}`}
                          title={
                            isSignedIn
                              ? 'Clone this peer list into your My Peer Lists'
                              : 'Sign in with Google to clone this peer list into My Peer Lists'
                          }
                          className="inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          {isCloning ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{isCloning ? 'Cloning…' : 'Clone'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Shared Cached Stock Library (Only when stocks exist in DB/IndexedDB) */}
      {totalCachedCount > 0 && (
        <section
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
          aria-labelledby="cached-library-heading"
          data-testid="cached-stock-library"
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <div>
                <h2
                  id="cached-library-heading"
                  className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  Shared Cached Stocks ({totalCachedCount})
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Already stored in the shared database. Select any combination to open instantly
                  with zero upstream fetches.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={cachedSearch}
                  onChange={(e) => setCachedSearch(e.target.value)}
                  placeholder="Filter cached stocks..."
                  className="h-8 w-44 pl-8 pr-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              {selectedCachedTickers.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenStudyList({
                        tickers: selectedCachedTickers,
                        listId: null,
                        mode: 'cached-only',
                      })
                    }
                    data-testid="open-selected-cached-btn"
                    className="inline-flex items-center gap-1 h-8 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Open Instant ({selectedCachedTickers.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openCreateForm(
                        selectedCachedTickers,
                        `Cached Study (${selectedCachedTickers.length})`,
                      )
                    }
                    className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Save as List</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="w-9 px-3 py-2 text-center font-semibold">Pick</th>
                  <th className="px-3 py-2 text-left font-semibold">Stock</th>
                  <th className="px-3 py-2 text-right font-semibold">CMP</th>
                  <th className="px-3 py-2 text-right font-semibold">MCap (Cr)</th>
                  <th className="px-3 py-2 text-right font-semibold">Latest Quarter</th>
                  <th className="px-3 py-2 text-right font-semibold">Guidance</th>
                  <th className="px-3 py-2 text-right font-semibold">Last Fetched</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cachedPeersList.map((peer) => {
                  const isPicked = selectedCachedTickers.includes(peer.ticker);
                  const guidanceCount = guidanceByTicker[peer.ticker]?.entries?.length ?? 0;
                  return (
                    <tr
                      key={peer.ticker}
                      onClick={() => toggleCachedTicker(peer.ticker)}
                      className={`cursor-pointer transition-colors ${
                        isPicked
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border ${
                            isPicked
                              ? 'bg-emerald-700 border-emerald-700 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                          }`}
                        >
                          {isPicked && <Check className="w-3 h-3" />}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {peer.ticker}
                        </span>
                        <span className="ml-2 text-slate-500 dark:text-slate-400">
                          {peer.companyName}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {peer.latestPrice != null ? formatCurrencyInr(peer.latestPrice, 0) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {peer.screener.topRatios.marketCapCr != null
                          ? peer.screener.topRatios.marketCapCr.toLocaleString('en-IN', {
                              maximumFractionDigits: 0,
                            })
                          : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-400">
                        {getLatestQuarterLabel(peer)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {guidanceCount > 0 ? `${guidanceCount} entries` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatFetchDateShort(peer.fetchedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 3: Optional Starter Templates (Never Auto-Fetched) */}
      <section className="space-y-3" aria-labelledby="starter-templates-heading">
        <div>
          <h2
            id="starter-templates-heading"
            className="font-display text-sm font-bold text-slate-800 dark:text-slate-200"
          >
            Starter Sector Templates
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Optional curated peer groups — never fetched until you click Load or Save to your
            lists.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PEER_PRESETS.map((preset) => {
            const cachedCount = preset.tickers.filter((t) => Boolean(cachedPeersByTicker[t])).length;
            const missingCount = preset.tickers.length - cachedCount;
            const alreadySaved = savedPeerLists.some(
              (l) => l.name.toLowerCase() === preset.label.toLowerCase(),
            );

            return (
              <div
                key={preset.id}
                data-testid={`starter-template-${preset.id}`}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {preset.label}
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {cachedCount}/{preset.tickers.length} cached
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    {preset.tickers.join(' · ')}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {missingCount === 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenStudyList({
                          tickers: preset.tickers,
                          listId: null,
                          mode: 'cached-only',
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      <span>Open Instant</span>
                    </button>
                  ) : isAdminAuthenticated ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenStudyList({
                          tickers: preset.tickers,
                          listId: null,
                          mode: 'fetch-missing',
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-white rounded cursor-pointer"
                    >
                      <DownloadCloud className="w-3 h-3" />
                      <span>Fetch &amp; Study</span>
                    </button>
                  ) : cachedCount > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenStudyList({
                            tickers: preset.tickers,
                            listId: null,
                            mode: 'cached-only',
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Open Cached ({cachedCount})</span>
                      </button>
                      {onRequestStockFetch && (
                        <button
                          type="button"
                          onClick={() => {
                            const firstMissing = preset.tickers.find((t) => !cachedPeersByTicker[t]);
                            onRequestStockFetch(firstMissing);
                          }}
                          title="Sign in to request Admin fetch for missing stocks in this template"
                          className="inline-flex items-center justify-center gap-1 h-7 px-2 text-[11px] font-medium text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-950 rounded cursor-pointer"
                        >
                          <MessageSquarePlus className="w-3 h-3" />
                          <span>Request</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (onRequestStockFetch) {
                          onRequestStockFetch(preset.tickers[0]);
                        } else {
                          onOpenStudyList({
                            tickers: preset.tickers,
                            listId: null,
                            mode: 'fetch-missing',
                          });
                        }
                      }}
                      title="Request Admin to fetch these stocks (sign-in required)"
                      className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3 h-3" />
                      <span>Request Fetch</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={alreadySaved}
                    onClick={() =>
                      onCreatePeerList({
                        name: preset.label,
                        tickers: preset.tickers,
                        sectorTag: preset.label,
                        visibility: 'public',
                      })
                    }
                    title={
                      alreadySaved
                        ? 'Already in your Saved Peer Lists'
                        : 'Save to your Peer Lists without fetching'
                    }
                    className="h-7 px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded cursor-pointer disabled:cursor-not-allowed"
                  >
                    {alreadySaved ? 'Saved' : 'Save List'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
