import type { CompanyPeerData, SavedPeerList } from '../types/financial.ts';
import type { ThesisNotesMap } from '../utils/researchThesis.ts';
import { FundamentalScreenerToolbar } from './fundamentalScreener/FundamentalScreenerToolbar.tsx';
import { FundamentalScreenerResults } from './fundamentalScreener/FundamentalScreenerResults.tsx';
import { FundamentalScreenerSelectionBar } from './fundamentalScreener/FundamentalScreenerSelectionBar.tsx';
import { useFundamentalScreenerState } from './fundamentalScreener/useFundamentalScreenerState.ts';

interface FundamentalScreenerViewProps {
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidedTickers: Set<string>;
  notes: ThesisNotesMap;
  onOpenTickerInStudy: (ticker: string) => void;
  onOpenTickersInStudy?: (tickers: string[]) => void;
  onSavePeerList?: (payload: {
    name: string;
    tickers: string[];
    sectorTag?: string;
  }) => SavedPeerList | null | void;
  onAddTickerToNotes: (ticker: string) => void;
}

export function FundamentalScreenerView({
  cachedPeersByTicker,
  guidedTickers,
  notes,
  onOpenTickerInStudy,
  onOpenTickersInStudy,
  onSavePeerList,
  onAddTickerToNotes,
}: FundamentalScreenerViewProps) {
  const s = useFundamentalScreenerState({
    cachedPeersByTicker,
    guidedTickers,
    notes,
    onOpenTickerInStudy,
    onOpenTickersInStudy,
    onSavePeerList,
  });

  return (
    <div data-testid="fundamental-screener-view" className="space-y-4">
      <FundamentalScreenerToolbar
        summary={s.summary}
        search={s.search}
        filter={s.filter}
        sort={s.sort}
        industry={s.industry}
        industryOptions={s.industryOptions}
        showCustomFilters={s.showCustomFilters}
        activeCustomCount={s.activeCustomCount}
        hasAnyFilter={s.hasAnyFilter}
        minRoceInput={s.rangeInputs.minRoce}
        minRoeInput={s.rangeInputs.minRoe}
        maxPeInput={s.rangeInputs.maxPe}
        minMcapInput={s.rangeInputs.minMcap}
        minOpmInput={s.rangeInputs.minOpm}
        maxEvEbitdaInput={s.rangeInputs.maxEvEbitda}
        minDivYieldInput={s.rangeInputs.minDivYield}
        minSalesCagrInput={s.rangeInputs.minSalesCagr}
        filteredCount={s.filteredRows.length}
        csvExported={s.csvExported}
        activePresetId={s.activePresetId}
        onApplyPreset={s.handleApplyPreset}
        onSearchChange={s.updateSearch}
        onFilterChange={s.updateFilter}
        onSortChange={s.updateSort}
        onIndustryChange={s.updateIndustry}
        onToggleCustomFilters={s.handleToggleCustomFilters}
        onMinRoceChange={(v) => s.updateRange('minRoce', v)}
        onMinRoeChange={(v) => s.updateRange('minRoe', v)}
        onMaxPeChange={(v) => s.updateRange('maxPe', v)}
        onMinMcapChange={(v) => s.updateRange('minMcap', v)}
        onMinOpmChange={(v) => s.updateRange('minOpm', v)}
        onMaxEvEbitdaChange={(v) => s.updateRange('maxEvEbitda', v)}
        onMinDivYieldChange={(v) => s.updateRange('minDivYield', v)}
        onMinSalesCagrChange={(v) => s.updateRange('minSalesCagr', v)}
        onResetAllFilters={s.handleResetAllFilters}
        onExportCsv={s.handleExportCsv}
      />

      <FundamentalScreenerSelectionBar
        selectedList={s.selectedList}
        showSaveForm={s.showSaveForm}
        basketName={s.basketName}
        canSavePeerList={Boolean(onSavePeerList)}
        savedNotice={s.savedNotice}
        onBasketNameChange={s.setBasketName}
        onOpenSelected={s.handleOpenSelected}
        onToggleSaveForm={s.handleOpenSaveForm}
        onCancelSaveForm={() => s.setShowSaveForm(false)}
        onConfirmSave={s.handleConfirmSave}
        onClearSelection={s.handleClearSelection}
        onDismissSavedNotice={() => s.setSavedNotice(null)}
      />

      <FundamentalScreenerResults
        allRowsLength={s.allRows.length}
        filteredRowsLength={s.filteredRows.length}
        zeroMatchTips={s.zeroMatchTips}
        pageData={s.pageData}
        sort={s.sort}
        selectedTickers={s.selectedTickers}
        allPageSelected={s.allPageSelected}
        onSortChange={s.updateSort}
        onToggleRow={s.handleToggleRow}
        onTogglePage={s.handleTogglePage}
        onPageChange={s.setPage}
        onRemoveZeroTip={s.handleRemoveZeroTip}
        onResetAllFilters={s.handleResetAllFilters}
        onOpenTickerInStudy={onOpenTickerInStudy}
        onAddTickerToNotes={onAddTickerToNotes}
      />
    </div>
  );
}
