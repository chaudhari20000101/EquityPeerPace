import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import { Check, Database, Download, FolderOpen, Link2, Share2 } from 'lucide-react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  LocalCacheStatusSummary,
  SavedPeerList,
} from '../../types/financial.ts';
import { formatLocalSaveTimestamp } from '../../utils/localWorkspaceDb.ts';

export { SaveBasketListForm } from './SaveBasketListForm.tsx';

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
  const [copiedLink, setCopiedLink] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyStudyLink = async () => {
    const shareUrl = window.location.href;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    setCopiedLink(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedLink(false);
      copyTimerRef.current = null;
    }, 2200);
  };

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
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-950 rounded-md whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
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
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Save JSON</span>
        </button>
        <button
          type="button"
          onClick={() => workspaceFileInputRef.current?.click()}
          data-testid="load-workspace-json-btn"
          title="Load a saved EquityPeerPace .json workspace file into local browser storage"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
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
        <>
          <button
            type="button"
            onClick={() => void handleCopyStudyLink()}
            data-testid="copy-study-link-btn"
            aria-label={copiedLink ? 'Study link copied to clipboard' : 'Copy shareable study link'}
            title="Copy deep link to this peer basket, focused stock, and active Peer Matrix tab"
            className={`inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-xs font-semibold border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
              copiedLink
                ? 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700'
                : 'text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy Link</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onExportHtmlSnapshot}
            data-testid="share-html-snapshot-btn"
            title="Download a self-contained read-only interactive HTML report of the current basket, charts, guidance, and financials"
            className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-xs font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Share HTML</span>
          </button>
        </>
      )}
    </div>
  );
}
