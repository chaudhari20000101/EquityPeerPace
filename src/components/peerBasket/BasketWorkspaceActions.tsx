import { type ChangeEvent, type FormEvent, type RefObject } from 'react';
import { Database, Download, EyeOff, FolderOpen, Globe, Share2 } from 'lucide-react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerListVisibility,
  SavedPeerList,
} from '../../types/financial.ts';
import { formatLocalSaveTimestamp } from '../../utils/localWorkspaceDb.ts';

interface BasketWorkspaceActionsProps {
  peers: CompanyPeerData[];
  savedPeerLists: SavedPeerList[];
  adminStatus: AdminAuthStatus;
  unsyncedLocalCount: number;
  localCacheStatus: LocalCacheStatusSummary;
  workspaceFileInputRef: RefObject<HTMLInputElement | null>;
  onSyncLocalToDb: () => void;
  onSaveWorkspaceJson: () => void;
  onLoadWorkspaceJson: (rawJsonText: string) => void;
  onExportHtmlSnapshot: () => void;
}

export function BasketWorkspaceActions({
  peers,
  savedPeerLists,
  adminStatus,
  unsyncedLocalCount,
  localCacheStatus,
  workspaceFileInputRef,
  onSyncLocalToDb,
  onSaveWorkspaceJson,
  onLoadWorkspaceJson,
  onExportHtmlSnapshot,
}: BasketWorkspaceActionsProps) {
  const handleWorkspaceFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      onLoadWorkspaceJson(text);
      if (workspaceFileInputRef.current) {
        workspaceFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
      <span
        className="inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap"
        data-testid="local-cache-status"
      >
        <Database
          className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0"
          aria-hidden="true"
        />
        <span>
          {adminStatus.driver === 'turso' ? 'Turso DB' : 'SQLite DB'}:{' '}
          {localCacheStatus.cachedPeerCount}{' '}
          {localCacheStatus.cachedPeerCount === 1 ? 'stock' : 'stocks'} ·{' '}
          {localCacheStatus.savedListCount ?? savedPeerLists.length}{' '}
          {(localCacheStatus.savedListCount ?? savedPeerLists.length) === 1
            ? 'list'
            : 'lists'}
          {localCacheStatus.lastSavedAt
            ? ` · ${formatLocalSaveTimestamp(localCacheStatus.lastSavedAt)}`
            : ''}
        </span>
      </span>
      {unsyncedLocalCount > 0 && (
        <button
          type="button"
          onClick={onSyncLocalToDb}
          data-testid="sync-local-to-db-btn"
          title="Copy existing browser-cached stocks & peer lists into the shared Turso/SQLite database without re-fetching from Screener"
          className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-950 rounded-md whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
        >
          <Database className="w-3 h-3" aria-hidden="true" />
          <span>Sync Local ({unsyncedLocalCount}) → DB</span>
        </button>
      )}
      <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700 shrink-0">
        <button
          type="button"
          onClick={onSaveWorkspaceJson}
          disabled={
            peers.length === 0 &&
            localCacheStatus.cachedPeerCount === 0 &&
            savedPeerLists.length === 0
          }
          data-testid="save-workspace-json-btn"
          title="Save all locally cached stocks, saved peer lists, active basket, and guidance to a portable .json workspace file"
          className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Save JSON</span>
        </button>
        <button
          type="button"
          onClick={() => workspaceFileInputRef.current?.click()}
          data-testid="load-workspace-json-btn"
          title="Load a saved EquityPeerPace .json workspace file into local browser storage"
          className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
        >
          <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load JSON</span>
        </button>
        <input
          ref={workspaceFileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleWorkspaceFileChange}
          data-testid="load-workspace-json-input"
          aria-label="Load EquityPeerPace workspace JSON file"
          className="hidden"
        />
      </div>
      {peers.length > 0 && (
        <button
          type="button"
          onClick={onExportHtmlSnapshot}
          data-testid="share-html-snapshot-btn"
          title="Download a self-contained read-only interactive HTML report of the current basket, charts, guidance, and financials"
          className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-xs font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Share HTML</span>
        </button>
      )}
    </div>
  );
}

interface SaveBasketListFormProps {
  tickerCount: number;
  name: string;
  sector: string;
  visibility: PeerListVisibility;
  onNameChange: (val: string) => void;
  onSectorChange: (val: string) => void;
  onVisibilityChange: (val: PeerListVisibility) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}

export function SaveBasketListForm({
  tickerCount,
  name,
  sector,
  visibility,
  onNameChange,
  onSectorChange,
  onVisibilityChange,
  onSubmit,
  onCancel,
}: SaveBasketListFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-wrap items-center gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md text-xs"
    >
      <span className="font-semibold text-slate-700 dark:text-slate-200">
        Save {tickerCount} tickers as Peer List:
      </span>
      <input
        type="text"
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder="List name (e.g. Value Retail Core)"
        required
        className="h-9 sm:h-8 w-full sm:w-56 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
      />
      <input
        type="text"
        value={sector}
        onChange={(e) => onSectorChange(e.target.value)}
        placeholder="Optional sector tag"
        className="h-9 sm:h-8 w-full sm:w-44 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
      />
      <div
        className="inline-flex items-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden"
        role="group"
        aria-label="Peer list visibility"
      >
        <button
          type="button"
          aria-pressed={visibility === 'public'}
          onClick={() => onVisibilityChange('public')}
          className={`inline-flex items-center gap-1 h-9 sm:h-8 px-2.5 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
            visibility === 'public'
              ? 'bg-blue-700 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Globe className="w-3 h-3" aria-hidden="true" />
          <span>Public</span>
        </button>
        <button
          type="button"
          aria-pressed={visibility === 'private'}
          onClick={() => onVisibilityChange('private')}
          className={`inline-flex items-center gap-1 h-9 sm:h-8 px-2.5 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
            visibility === 'private'
              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <EyeOff className="w-3 h-3" aria-hidden="true" />
          <span>Private</span>
        </button>
      </div>
      <button
        type="submit"
        disabled={!name.trim()}
        className="h-9 sm:h-8 px-3 font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
      >
        Save to DB
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="h-9 sm:h-8 px-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        Cancel
      </button>
    </form>
  );
}
