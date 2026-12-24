import { useState, type FormEvent } from 'react';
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
import { PeerBasketTopRow } from './peerBasket/PeerBasketTopRow.tsx';
import { PEER_PRESETS, type PresetBasket } from './peerBasket/peerPresets.ts';
import { ActiveBasketChips } from './peerBasket/ActiveBasketChips.tsx';
import { BasketStatusBanners } from './peerBasket/BasketStatusBanners.tsx';
import { BasketAnalyticalControls } from './peerBasket/BasketAnalyticalControls.tsx';

export { PEER_PRESETS, type PresetBasket };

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
        <PeerBasketTopRow
          inputVal={inputVal}
          onInputChange={setInputVal}
          onSubmit={handleSubmit}
          tickers={tickers}
          peers={peers}
          cachedPeersByTicker={cachedPeersByTicker}
          savedPeerLists={savedPeerLists}
          activeListId={activeListId}
          activeSavedList={activeSavedList}
          hasActiveStudy={hasActiveStudy}
          isLauncherOpen={isLauncherOpen}
          presets={PEER_PRESETS}
          onOpenImportHtml={onOpenImportHtml}
          onOpenImportPriceCsv={onOpenImportPriceCsv}
          onOpenStudyList={onOpenStudyList}
          onToggleLauncher={onToggleLauncher}
          onOpenScreenerMarket={onOpenScreenerMarket}
        />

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
