import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import { useMarketExplorerState } from '../hooks/useMarketExplorerState.ts';
import type { SaveMarketPeerListPayload } from './screenerMarket/marketExplorerUtils.ts';
import { MarketExplorerHeader } from './screenerMarket/MarketExplorerHeader.tsx';
import { MarketIndustrySidebar } from './screenerMarket/MarketIndustrySidebar.tsx';
import { MarketCompaniesTable } from './screenerMarket/MarketCompaniesTable.tsx';
import { MarketSelectionTray } from './screenerMarket/MarketSelectionTray.tsx';

export type { SaveMarketPeerListPayload };

interface ScreenerMarketExplorerModalProps {
  isOpen: boolean;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  initialTickers?: string[];
  adminToken?: string | null;
  onRequireAdmin?: (reason: string) => void;
  onClose: () => void;
  onGoHome?: () => void;
  onSavePeerList: (payload: SaveMarketPeerListPayload) => SavedPeerList | null;
}

export function ScreenerMarketExplorerModal({
  isOpen,
  cachedPeersByTicker,
  initialTickers,
  adminToken,
  onRequireAdmin,
  onClose,
  onGoHome,
  onSavePeerList,
}: ScreenerMarketExplorerModalProps) {
  const s = useMarketExplorerState({
    isOpen,
    cachedPeersByTicker,
    initialTickers,
    adminToken,
    onRequireAdmin,
    onClose,
    onSavePeerList,
  });

  if (!isOpen) return null;

  const { marketData } = s;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="screener-market-modal-title"
      data-testid="screener-market-modal"
    >
      <div className="w-full max-w-7xl h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-2xl flex flex-col overflow-hidden">
        <MarketExplorerHeader
          showUrlBar={s.showUrlBar}
          urlInput={s.urlInput}
          isLoadingIndustry={marketData.isLoadingIndustry}
          uploadNotice={marketData.uploadNotice}
          htmlFileInputRef={marketData.htmlFileInputRef}
          onToggleUrlBar={() => s.setShowUrlBar((v) => !v)}
          onUrlInputChange={s.setUrlInput}
          onLoadUrlSubmit={s.handleLoadUrlSubmit}
          onUploadMarketHtml={(e) => void marketData.handleUploadMarketHtml(e)}
          onDismissUploadNotice={() => marketData.setUploadNotice(null)}
          onGoHome={onGoHome}
          onClose={onClose}
        />

        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <MarketIndustrySidebar
            directory={marketData.directory}
            filteredIndustries={s.filteredIndustries}
            isLoadingDirectory={marketData.isLoadingDirectory}
            directoryError={marketData.directoryError}
            industrySearch={s.industrySearch}
            industrySortId={s.industrySortId}
            selectedIndustryPath={marketData.selectedIndustryPath}
            onIndustrySearchChange={s.setIndustrySearch}
            onIndustrySortIdChange={s.setIndustrySortId}
            onRefreshDirectory={() => void marketData.loadDirectory(true)}
            onSelectIndustry={(path) => void marketData.loadIndustry(path, 1, false)}
            onTriggerUploadHtml={() => marketData.htmlFileInputRef.current?.click()}
          />

          <MarketCompaniesTable
            industryDetail={marketData.industryDetail}
            filteredCompanies={s.filteredCompanies}
            isLoadingIndustry={marketData.isLoadingIndustry}
            industryError={marketData.industryError}
            selectedIndustryPath={marketData.selectedIndustryPath}
            companySearch={s.companySearch}
            minMcap={s.minMcap}
            nseOnly={s.nseOnly}
            companySort={s.companySort}
            columnRanges={s.columnRanges}
            showColumnFilters={s.showColumnFilters}
            focusedFilterCol={s.focusedFilterCol}
            activeRangeChips={s.activeRangeChips}
            hasAnyActiveFilter={s.hasAnyActiveFilter}
            selectedTickerSet={s.selectedTickerSet}
            cachedPeersByTicker={cachedPeersByTicker}
            onCompanySearchChange={s.setCompanySearch}
            onMinMcapChange={s.setMinMcap}
            onNseOnlyChange={s.setNseOnly}
            onToggleShowColumnFilters={() => s.setShowColumnFilters((v) => !v)}
            onToggleSort={s.handleToggleSort}
            onOpenFilterForColumn={s.handleOpenFilterForColumn}
            onRangeChange={s.handleRangeChange}
            onClearColumnRange={s.handleClearColumnRange}
            onResetAllFilters={s.handleResetAllFilters}
            onSelectTopVisible={s.selectTopVisible}
            onToggleCompany={s.toggleCompany}
            onLoadIndustry={(path, page, force) => void marketData.loadIndustry(path, page, force)}
            onTriggerUploadHtml={() => marketData.htmlFileInputRef.current?.click()}
          />
        </div>

        <MarketSelectionTray
          selectedPeers={s.selectedPeers}
          listName={s.listName}
          notes={s.notes}
          trayError={s.trayError}
          onRemoveTicker={(ticker) =>
            s.setSelectedPeers((prev) => prev.filter((p) => p.ticker !== ticker))
          }
          onClearSelection={() => s.setSelectedPeers([])}
          onListNameChange={(val) => {
            s.setListName(val);
            s.setHasEditedListName(true);
          }}
          onNotesChange={s.setNotes}
          onSave={s.handleSave}
        />
      </div>
    </div>
  );
}
