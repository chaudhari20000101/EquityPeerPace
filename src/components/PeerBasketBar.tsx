import { useState, type FormEvent } from 'react';
import { Compass, FileSpreadsheet, LayoutGrid, Plus, Upload } from 'lucide-react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerFetchError,
  PeerListVisibility,
  RefetchScope,
  SavedPeerList,
  TimeframeRange,
} from '../types/financial.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { StudyQuickSwitcher } from './peerBasket/StudyQuickSwitcher.tsx';
import { ActiveBasketChips } from './peerBasket/ActiveBasketChips.tsx';
import { BasketStatusBanners } from './peerBasket/BasketStatusBanners.tsx';
import { BasketAnalyticalControls } from './peerBasket/BasketAnalyticalControls.tsx';

export interface PresetBasket {
  id: string;
  label: string;
  tickers: string[];
}

export const PEER_PRESETS: PresetBasket[] = [
  {
    id: 'value-retail',
    label: 'Value Retail',
    tickers: ['TRENT', 'V2RETAIL', 'VMART', 'STYLEBAAZA'],
  },
  {
    id: 'it-services',
    label: 'IT Services',
    tickers: ['TCS', 'INFY', 'HCLTECH', 'WIPRO'],
  },
  {
    id: 'diagnostics',
    label: 'Diagnostics',
    tickers: ['LALPATHLAB', 'METROPOLIS', 'THYROCARE', 'VIJAYA'],
  },
  {
    id: 'qsr',
    label: 'QSR Chains',
    tickers: ['JUBLFOOD', 'WESTLIFE', 'DEVYANI', 'SAPPHIRE'],
  },
];

interface PeerBasketBarProps {
  tickers: string[];
  peers: CompanyPeerData[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists: SavedPeerList[];
  activeListId: string | null;
  isLauncherOpen: boolean;
  fetchErrors: PeerFetchError[];
  validationError: string | null;
  importNotice: { kind: 'success' | 'warning'; message: string } | null;
  isLoading: boolean;
  refetchingScope: RefetchScope | null;
  adminStatus: AdminAuthStatus;
  unsyncedLocalCount: number;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  isSingleVisible: boolean;
  reportingLagEnabled: boolean;
  focalTicker: string | null;
  onAddTickers: (rawInput: string) => void;
  onRemoveTicker: (ticker: string) => void;
  onClearAll: () => void;
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onToggleLauncher: () => void;
  onOpenScreenerMarket: (initialTickers?: string[]) => void;
  onSaveCurrentBasketAsList: (
    name: string,
    sectorTag?: string,
    visibility?: PeerListVisibility,
  ) => SavedPeerList | null;
  onFetchMissingTickers: (missingTickers: string[]) => void;
  onGranularRefetch: (scope: RefetchScope) => void;
  onSyncLocalToDb: () => void;
  onOpenImportHtml: (targetTicker?: string) => void;
  onOpenImportPriceCsv: (targetTicker?: string) => void;
  onRetryTicker: (ticker: string) => void;
  onDismissImportNotice: () => void;
  onTimeframeChange: (range: TimeframeRange) => void;
  onToggleFairComparison: () => void;
  onToggleMultiYAxis: () => void;
  onToggleReportingLag: () => void;
  onFocalTickerChange: (ticker: string) => void;
  localCacheStatus: LocalCacheStatusSummary;
  onSaveWorkspaceJson: () => void;
  onLoadWorkspaceJson: (rawJsonText: string) => void;
  onExportHtmlSnapshot: () => void;
  onRequestStockFetch: (ticker?: string) => void;
}

export function PeerBasketBar({
  tickers,
  peers,
  cachedPeersByTicker,
  guidanceByTicker,
  savedPeerLists,
  activeListId,
  isLauncherOpen,
  fetchErrors,
  validationError,
  importNotice,
  isLoading,
  refetchingScope,
  adminStatus,
  unsyncedLocalCount,
  timeframe,
  fairComparison,
  multiYAxis,
  isSingleVisible,
  reportingLagEnabled,
  focalTicker,
  onAddTickers,
  onRemoveTicker,
  onClearAll,
  onOpenStudyList,
  onToggleLauncher,
  onOpenScreenerMarket,
  onSaveCurrentBasketAsList,
  onFetchMissingTickers,
  onGranularRefetch,
  onSyncLocalToDb,
  onOpenImportHtml,
  onOpenImportPriceCsv,
  onRetryTicker,
  onDismissImportNotice,
  onTimeframeChange,
  onToggleFairComparison,
  onToggleMultiYAxis,
  onToggleReportingLag,
  onFocalTickerChange,
  localCacheStatus,
  onSaveWorkspaceJson,
  onLoadWorkspaceJson,
  onExportHtmlSnapshot,
  onRequestStockFetch,
}: PeerBasketBarProps) {
  const [inputVal, setInputVal] = useState('');
  const { isDark } = useTheme();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    onAddTickers(inputVal);
    setInputVal('');
  };

  const peerMap = new Map(peers.map((p) => [p.ticker, p]));
  const errorTickerSet = new Set(fetchErrors.map((e) => e.ticker));
  const pendingTickers = !isLoading
    ? tickers.filter((t) => !peerMap.has(t) && !errorTickerSet.has(t))
    : [];
  const peersWithoutPrices = peers.filter((p) => p.priceHistoryStatus === 'unavailable');
  const activeSavedList = activeListId
    ? savedPeerLists.find((l) => l.id === activeListId) ?? null
    : null;
  const hasActiveStudy = tickers.length > 0 || peers.length > 0;

  return (
    <section
      id="top"
      aria-label="Peer selection and comparison controls"
      className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 space-y-3.5">
        {/* Row 1: Ticker Input + Tools + Study Switcher & Screener Market */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <form onSubmit={handleSubmit} className="flex flex-1 max-w-3xl items-center gap-2">
            <label htmlFor="ticker-input" className="sr-only">
              Enter Indian stock tickers
            </label>
            <input
              id="ticker-input"
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Add NSE tickers (e.g. TRENT, DMART)"
              className="flex-1 min-w-0 h-9 px-3 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-400 focus:border-blue-600 dark:focus:border-blue-400"
            />
            <button
              type="submit"
              disabled={!inputVal.trim()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Stock</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenImportHtml()}
              data-testid="open-import-html-btn"
              title="Upload one or more saved Screener.in HTML pages to import stock fundamentals"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Import HTML</span>
            </button>
            {peers.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenImportPriceCsv()}
                data-testid="open-import-csv-btn"
                title="Upload a historical price CSV file for any stock in the active basket"
                className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Price CSV</span>
              </button>
            )}
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <StudyQuickSwitcher
              savedPeerLists={savedPeerLists}
              cachedPeersByTicker={cachedPeersByTicker}
              activeListId={activeListId}
              activeSavedList={activeSavedList}
              hasActiveStudy={hasActiveStudy}
              presets={PEER_PRESETS}
              onOpenStudyList={onOpenStudyList}
              onToggleLauncher={onToggleLauncher}
            />

            <button
              type="button"
              onClick={() => onOpenScreenerMarket(tickers.length > 0 ? tickers : undefined)}
              data-testid="open-screener-market-btn"
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Screener Market</span>
            </button>

            {hasActiveStudy && (
              <button
                type="button"
                onClick={onToggleLauncher}
                data-testid="toggle-study-launcher-btn"
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isLauncherOpen ? 'Back to Study' : 'All Peer Lists'}</span>
              </button>
            )}
          </div>
        </div>

        <ActiveBasketChips
          tickers={tickers}
          peers={peers}
          peerMap={peerMap}
          guidanceByTicker={guidanceByTicker}
          savedPeerLists={savedPeerLists}
          activeSavedList={activeSavedList}
          adminStatus={adminStatus}
          unsyncedLocalCount={unsyncedLocalCount}
          focalTicker={focalTicker}
          isDark={isDark}
          localCacheStatus={localCacheStatus}
          onFocalTickerChange={onFocalTickerChange}
          onRemoveTicker={onRemoveTicker}
          onClearAll={onClearAll}
          onSaveCurrentBasketAsList={onSaveCurrentBasketAsList}
          onSyncLocalToDb={onSyncLocalToDb}
          onSaveWorkspaceJson={onSaveWorkspaceJson}
          onLoadWorkspaceJson={onLoadWorkspaceJson}
          onExportHtmlSnapshot={onExportHtmlSnapshot}
        />

        <BasketStatusBanners
          pendingTickers={pendingTickers}
          peersWithoutPrices={peersWithoutPrices}
          isLauncherOpen={isLauncherOpen}
          adminStatus={adminStatus}
          importNotice={importNotice}
          validationError={validationError}
          fetchErrors={fetchErrors}
          isLoading={isLoading}
          onFetchMissingTickers={onFetchMissingTickers}
          onRequestStockFetch={onRequestStockFetch}
          onOpenImportPriceCsv={onOpenImportPriceCsv}
          onDismissImportNotice={onDismissImportNotice}
          onRetryTicker={onRetryTicker}
          onOpenImportHtml={onOpenImportHtml}
        />

        {peers.length > 0 && !isLauncherOpen && (
          <BasketAnalyticalControls
            peers={peers}
            peerMap={peerMap}
            guidanceByTicker={guidanceByTicker}
            focalTicker={focalTicker}
            timeframe={timeframe}
            fairComparison={fairComparison}
            multiYAxis={multiYAxis}
            isSingleVisible={isSingleVisible}
            reportingLagEnabled={reportingLagEnabled}
            isLoading={isLoading}
            refetchingScope={refetchingScope}
            adminStatus={adminStatus}
            onTimeframeChange={onTimeframeChange}
            onToggleFairComparison={onToggleFairComparison}
            onToggleMultiYAxis={onToggleMultiYAxis}
            onToggleReportingLag={onToggleReportingLag}
            onGranularRefetch={onGranularRefetch}
          />
        )}
      </div>
    </section>
  );
}
