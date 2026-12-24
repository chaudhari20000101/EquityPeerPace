import { useRef, useState, type FormEvent } from 'react';
import { BookmarkPlus, X } from 'lucide-react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerListVisibility,
  PriceDataSource,
  SavedPeerList,
} from '../../types/financial.ts';
import { formatCurrencyInr, getPeerColor } from '../../utils/formatters.ts';
import { formatFetchDateShort } from '../../utils/localWorkspaceDb.ts';
import {
  BasketWorkspaceActions,
  SaveBasketListForm,
} from './BasketWorkspaceActions.tsx';

function getBackupPriceSourceLabel(source?: PriceDataSource): string | null {
  switch (source) {
    case 'moneycontrol':
      return 'Moneycontrol';
    case 'groww':
      return 'Groww';
    case 'csv':
      return 'CSV';
    default:
      return null;
  }
}

interface ActiveBasketChipsProps {
  tickers: string[];
  peers: CompanyPeerData[];
  peerMap: Map<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists: SavedPeerList[];
  activeSavedList: SavedPeerList | null;
  adminStatus: AdminAuthStatus;
  unsyncedLocalCount: number;
  focalTicker: string | null;
  isDark: boolean;
  localCacheStatus: LocalCacheStatusSummary;
  onFocalTickerChange: (ticker: string) => void;
  onRemoveTicker: (ticker: string) => void;
  onClearAll: () => void;
  onSaveCurrentBasketAsList: (
    name: string,
    sectorTag?: string,
    visibility?: PeerListVisibility,
  ) => SavedPeerList | null;
  onSyncLocalToDb: () => void;
  onSaveWorkspaceJson: () => void;
  onLoadWorkspaceJson: (rawJsonText: string) => void;
  onExportHtmlSnapshot: () => void;
}

export function ActiveBasketChips({
  tickers,
  peers,
  peerMap,
  guidanceByTicker,
  savedPeerLists,
  activeSavedList,
  adminStatus,
  unsyncedLocalCount,
  focalTicker,
  isDark,
  localCacheStatus,
  onFocalTickerChange,
  onRemoveTicker,
  onClearAll,
  onSaveCurrentBasketAsList,
  onSyncLocalToDb,
  onSaveWorkspaceJson,
  onLoadWorkspaceJson,
  onExportHtmlSnapshot,
}: ActiveBasketChipsProps) {
  const [isSaveListOpen, setIsSaveListOpen] = useState(false);
  const [saveListName, setSaveListName] = useState('');
  const [saveListSector, setSaveListSector] = useState('');
  const [saveListVisibility, setSaveListVisibility] = useState<PeerListVisibility>('public');
  const workspaceFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveListSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = saveListName.trim();
    if (!trimmed) return;
    const saved = onSaveCurrentBasketAsList(
      trimmed,
      saveListSector.trim() || undefined,
      saveListVisibility,
    );
    if (saved) {
      setIsSaveListOpen(false);
      setSaveListName('');
      setSaveListSector('');
      setSaveListVisibility('public');
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div
          className={`flex flex-wrap items-center gap-2 ${
            tickers.length > 12 ? 'max-h-32 overflow-y-auto pr-1' : ''
          }`}
          data-testid="active-peer-list"
        >
          {tickers.length > 0 ? (
            <>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Active Basket ({tickers.length}):
              </span>
              {tickers.map((ticker, idx) => {
                const peer = peerMap.get(ticker);
                const color = getPeerColor(idx, isDark);
                const isFocal = focalTicker === ticker;
                const isHtmlSource = peer?.dataSource === 'screener_html';
                const isScreenerOnly = peer?.priceHistoryStatus === 'unavailable';
                const backupPriceLabel = getBackupPriceSourceLabel(peer?.priceSource);
                return (
                  <div
                    key={ticker}
                    data-testid={`peer-chip-${ticker}`}
                    className={`inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-md border text-xs transition-colors ${
                      !peer
                        ? 'bg-slate-100/70 dark:bg-slate-800/40 border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        : isFocal
                          ? 'bg-blue-50/70 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-slate-900 dark:text-slate-100'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onFocalTickerChange(ticker)}
                      className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 font-medium cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      title={
                        peer
                          ? `${peer.companyName} · Fundamentals: ${formatFetchDateShort(
                              peer.fundamentalsFetchedAt ?? peer.fetchedAt,
                            )} · Prices: ${
                              peer.pricesFetchedAt
                                ? formatFetchDateShort(peer.pricesFetchedAt)
                                : 'None'
                            }${
                              guidanceByTicker[ticker]?.aiFetchedAt
                                ? ` · Guidance: ${formatFetchDateShort(
                                    guidanceByTicker[ticker].aiFetchedAt,
                                  )}`
                                : ''
                            }`
                          : `${ticker} · Not fetched yet`
                      }
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <span className="font-mono font-semibold">{ticker}</span>
                      {peer?.latestPrice != null && (
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatCurrencyInr(peer.latestPrice, 0)}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">
                        {peer ? `· ${formatFetchDateShort(peer.fetchedAt)}` : '· Not fetched'}
                      </span>
                      {isHtmlSource && (
                        <span className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
                          · HTML
                          {isScreenerOnly
                            ? ' · No Prices'
                            : backupPriceLabel
                              ? ` · ${backupPriceLabel}`
                              : ''}
                        </span>
                      )}
                      {!isHtmlSource && isScreenerOnly && (
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          · No Prices
                        </span>
                      )}
                      {!isHtmlSource && !isScreenerOnly && backupPriceLabel && (
                        <span
                          className={`text-[11px] font-medium ${
                            peer?.priceSource === 'csv'
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          · {backupPriceLabel}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveTicker(ticker)}
                      aria-label={`Remove ${ticker}`}
                      className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 sm:p-0.5 text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  const baseName = activeSavedList?.name || '';
                  const isReadOnlyAdminList =
                    activeSavedList?.source === 'admin' && !adminStatus.authenticated;
                  setSaveListName(
                    isReadOnlyAdminList && baseName
                      ? `${baseName.replace(/\s*\((?:Custom|Copy)\)\s*$/i, '').trim()} (Custom)`
                      : baseName,
                  );
                  setSaveListSector(activeSavedList?.sectorTag || '');
                  setIsSaveListOpen((v) => !v);
                }}
                data-testid="save-basket-as-list-btn"
                className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline px-2 sm:px-1.5 py-1 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save List</span>
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center min-h-[36px] sm:min-h-0 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 px-2 sm:px-1.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                Clear All
              </button>
            </>
          ) : (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              No active study loaded — select a saved peer list below or explore Screener.in
              industries.
            </span>
          )}
        </div>

        <BasketWorkspaceActions
          peers={peers}
          savedPeerLists={savedPeerLists}
          adminStatus={adminStatus}
          unsyncedLocalCount={unsyncedLocalCount}
          localCacheStatus={localCacheStatus}
          workspaceFileInputRef={workspaceFileInputRef}
          onSyncLocalToDb={onSyncLocalToDb}
          onSaveWorkspaceJson={onSaveWorkspaceJson}
          onLoadWorkspaceJson={onLoadWorkspaceJson}
          onExportHtmlSnapshot={onExportHtmlSnapshot}
        />
      </div>

      {isSaveListOpen && tickers.length > 0 && (
        <SaveBasketListForm
          tickerCount={tickers.length}
          name={saveListName}
          sector={saveListSector}
          visibility={saveListVisibility}
          onNameChange={setSaveListName}
          onSectorChange={setSaveListSector}
          onVisibilityChange={setSaveListVisibility}
          onSubmit={handleSaveListSubmit}
          onCancel={() => setIsSaveListOpen(false)}
        />
      )}
    </>
  );
}
