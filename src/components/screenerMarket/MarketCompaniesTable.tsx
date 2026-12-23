import { AlertCircle, Check, ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import type {
  CompanyPeerData,
  ScreenerIndustryDetailResponse,
  ScreenerMarketCompany,
} from '../../types/financial.ts';
import { formatFetchDateShort } from '../../utils/localWorkspaceDb.ts';
import type {
  MarketCompanyColumnKey,
  MarketCompanySort,
  MarketNumericColumnKey,
  NumericRangeInput,
} from '../../utils/screenerMarketFilter.ts';
import {
  formatCrCompact,
  formatNum,
  formatPct,
  type MinMarketCapFilter,
} from './marketExplorerUtils.ts';
import { MarketFilterToolbar } from './MarketFilterToolbar.tsx';
import { MarketCompaniesTableHead } from './MarketCompaniesTableHead.tsx';

interface MarketCompaniesTableProps {
  industryDetail: ScreenerIndustryDetailResponse | null;
  filteredCompanies: ScreenerMarketCompany[];
  isLoadingIndustry: boolean;
  industryError: string | null;
  selectedIndustryPath: string | null;
  companySearch: string;
  minMcap: MinMarketCapFilter;
  nseOnly: boolean;
  companySort: MarketCompanySort | null;
  columnRanges: Partial<Record<MarketNumericColumnKey, NumericRangeInput>>;
  showColumnFilters: boolean;
  focusedFilterCol: MarketCompanyColumnKey | null;
  activeRangeChips: { key: MarketNumericColumnKey; label: string }[];
  hasAnyActiveFilter: boolean;
  selectedTickerSet: Set<string>;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  onCompanySearchChange: (value: string) => void;
  onMinMcapChange: (value: MinMarketCapFilter) => void;
  onNseOnlyChange: (value: boolean) => void;
  onToggleShowColumnFilters: () => void;
  onToggleSort: (column: MarketCompanyColumnKey) => void;
  onOpenFilterForColumn: (column: MarketCompanyColumnKey) => void;
  onRangeChange: (column: MarketNumericColumnKey, bound: 'min' | 'max', value: string) => void;
  onClearColumnRange: (column: MarketNumericColumnKey) => void;
  onResetAllFilters: () => void;
  onSelectTopVisible: (count: number) => void;
  onToggleCompany: (company: ScreenerMarketCompany) => void;
  onLoadIndustry: (path: string, page: number, forceRefresh: boolean) => void;
  onTriggerUploadHtml: () => void;
}

export function MarketCompaniesTable({
  industryDetail,
  filteredCompanies,
  isLoadingIndustry,
  industryError,
  selectedIndustryPath,
  companySearch,
  minMcap,
  nseOnly,
  companySort,
  columnRanges,
  showColumnFilters,
  focusedFilterCol,
  activeRangeChips,
  hasAnyActiveFilter,
  selectedTickerSet,
  cachedPeersByTicker,
  onCompanySearchChange,
  onMinMcapChange,
  onNseOnlyChange,
  onToggleShowColumnFilters,
  onToggleSort,
  onOpenFilterForColumn,
  onRangeChange,
  onClearColumnRange,
  onResetAllFilters,
  onSelectTopVisible,
  onToggleCompany,
  onLoadIndustry,
  onTriggerUploadHtml,
}: MarketCompaniesTableProps) {
  return (
    <div className="flex-1 min-w-0 flex flex-col min-h-0 bg-white dark:bg-slate-900">
      {!industryDetail && !isLoadingIndustry && !industryError ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
            <Compass className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Select an Industry to Inspect Listed Peers
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pick any Screener.in industry on the left (or paste a Screener{' '}
              <code className="font-mono">/market/...</code> link) to sort and filter companies by
              CMP, P/E, Market Cap, Quarterly Sales/Profit growth, and ROCE.
            </p>
          </div>
        </div>
      ) : isLoadingIndustry ? (
        <div className="flex-1 p-4 space-y-2.5" role="status" aria-live="polite" aria-label="Loading industry companies">
          <div className="h-5 w-56 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="h-8 w-full bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-8 w-full bg-slate-100 dark:bg-slate-800/60 rounded animate-pulse"
            />
          ))}
        </div>
      ) : industryError ? (
        <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-3" role="alert">
          <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400" aria-hidden="true" />
          <p className="text-xs text-red-700 dark:text-red-300 max-w-md">{industryError}</p>
          <div className="flex items-center gap-2">
            {selectedIndustryPath && (
              <button
                type="button"
                onClick={() => onLoadIndustry(selectedIndustryPath, 1, true)}
                className="h-8 sm:h-7 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Retry Industry
              </button>
            )}
            <button
              type="button"
              onClick={onTriggerUploadHtml}
              className="h-8 sm:h-7 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Upload Saved HTML Instead
            </button>
          </div>
        </div>
      ) : industryDetail ? (
        <>
          <MarketFilterToolbar
            industryDetail={industryDetail}
            filteredCompanies={filteredCompanies}
            companySearch={companySearch}
            minMcap={minMcap}
            nseOnly={nseOnly}
            companySort={companySort}
            showColumnFilters={showColumnFilters}
            activeRangeChips={activeRangeChips}
            hasAnyActiveFilter={hasAnyActiveFilter}
            onCompanySearchChange={onCompanySearchChange}
            onMinMcapChange={onMinMcapChange}
            onNseOnlyChange={onNseOnlyChange}
            onToggleShowColumnFilters={onToggleShowColumnFilters}
            onClearColumnRange={onClearColumnRange}
            onResetAllFilters={onResetAllFilters}
            onSelectTopVisible={onSelectTopVisible}
            onLoadIndustry={onLoadIndustry}
          />

          <div className="flex-1 overflow-auto">
            <table className="w-full text-xs border-collapse" data-testid="market-companies-table">
              <caption className="sr-only">
                Screener.in industry peer companies with sortable valuation, growth, and profitability columns
              </caption>
              <MarketCompaniesTableHead
                companySearch={companySearch}
                companySort={companySort}
                columnRanges={columnRanges}
                showColumnFilters={showColumnFilters}
                focusedFilterCol={focusedFilterCol}
                onCompanySearchChange={onCompanySearchChange}
                onToggleSort={onToggleSort}
                onOpenFilterForColumn={onOpenFilterForColumn}
                onRangeChange={onRangeChange}
              />

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCompanies.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No companies match the active column filters.{' '}
                      <button
                        type="button"
                        onClick={onResetAllFilters}
                        className="font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        Reset all filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredCompanies.map((comp) => {
                    const isSelected = selectedTickerSet.has(comp.ticker);
                    const cachedPeer = cachedPeersByTicker[comp.ticker];
                    const stickyRowBg = isSelected
                      ? 'bg-blue-50 dark:bg-blue-950'
                      : 'bg-white dark:bg-slate-900 group-hover/row:bg-slate-50 dark:group-hover/row:bg-slate-800/90';
                    return (
                      <tr
                        key={comp.ticker}
                        tabIndex={0}
                        aria-selected={isSelected}
                        onClick={() => onToggleCompany(comp)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onToggleCompany(comp);
                          }
                        }}
                        data-testid={`market-company-row-${comp.ticker}`}
                        className={`group/row cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td
                          className={`sticky left-0 z-10 px-2 py-2 sm:py-1.5 text-center transition-colors ${stickyRowBg}`}
                        >
                          <span
                            className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border transition-colors ${
                              isSelected
                                ? 'bg-blue-700 border-blue-700 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" aria-hidden="true" />}
                          </span>
                        </td>
                        <td
                          className={`sticky left-9 z-10 border-r border-slate-200/80 dark:border-slate-800 px-2.5 py-2 sm:py-1.5 max-w-[190px] transition-colors ${stickyRowBg}`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {comp.name}
                            </span>
                            {cachedPeer && (
                              <span
                                title={`Cached locally on ${formatFetchDateShort(cachedPeer.fetchedAt)}`}
                                className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1 py-0.2 rounded-xs shrink-0"
                              >
                                Cached
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {comp.ticker}
                            {comp.isBseNumericCode ? ' · BSE' : ''}
                          </div>
                        </td>
                        <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatNum(comp.cmp, 1)}
                        </td>
                        <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatNum(comp.pe, 1)}
                        </td>
                        <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {formatCrCompact(comp.marketCapCr)}
                        </td>
                        <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatCrCompact(comp.salesQtrCr)}
                        </td>
                        <td
                          className={`px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums ${
                            comp.qtrSalesVarPct !== null && comp.qtrSalesVarPct > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : comp.qtrSalesVarPct !== null && comp.qtrSalesVarPct < 0
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {formatPct(comp.qtrSalesVarPct)}
                        </td>
                        <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatCrCompact(comp.npQtrCr)}
                        </td>
                        <td
                          className={`px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums ${
                            comp.qtrProfitVarPct !== null && comp.qtrProfitVarPct > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : comp.qtrProfitVarPct !== null && comp.qtrProfitVarPct < 0
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {formatPct(comp.qtrProfitVarPct)}
                        </td>
                        <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {comp.rocePct !== null ? `${comp.rocePct.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {industryDetail.totalPages > 1 && (
            <div className="px-3.5 py-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 shrink-0 bg-slate-50/70 dark:bg-slate-900">
              <span>
                Page {industryDetail.page} of {industryDetail.totalPages} (sorting &amp; filtering
                apply to the current page)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={industryDetail.page <= 1}
                  onClick={() =>
                    onLoadIndustry(industryDetail.industryPath, industryDetail.page - 1, false)
                  }
                  className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={industryDetail.page >= industryDetail.totalPages}
                  onClick={() =>
                    onLoadIndustry(industryDetail.industryPath, industryDetail.page + 1, false)
                  }
                  className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
