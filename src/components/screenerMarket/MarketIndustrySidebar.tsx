import { AlertCircle, RefreshCw, Search } from 'lucide-react';
import type {
  ScreenerMarketDirectoryResponse,
  ScreenerMarketIndustry,
} from '../../types/financial.ts';
import { formatLocalSaveTimestamp } from '../../utils/localWorkspaceDb.ts';
import {
  INDUSTRY_SORT_OPTIONS,
  formatCrCompact,
  formatNum,
} from './marketExplorerUtils.ts';

interface MarketIndustrySidebarProps {
  directory: ScreenerMarketDirectoryResponse | null;
  filteredIndustries: ScreenerMarketIndustry[];
  isLoadingDirectory: boolean;
  directoryError: string | null;
  industrySearch: string;
  industrySortId: string;
  selectedIndustryPath: string | null;
  onIndustrySearchChange: (value: string) => void;
  onIndustrySortIdChange: (value: string) => void;
  onRefreshDirectory: () => void;
  onSelectIndustry: (path: string) => void;
  onTriggerUploadHtml: () => void;
}

export function MarketIndustrySidebar({
  directory,
  filteredIndustries,
  isLoadingDirectory,
  directoryError,
  industrySearch,
  industrySortId,
  selectedIndustryPath,
  onIndustrySearchChange,
  onIndustrySortIdChange,
  onRefreshDirectory,
  onSelectIndustry,
  onTriggerUploadHtml,
}: MarketIndustrySidebarProps) {
  return (
    <div className="w-full md:w-64 lg:w-[270px] border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col min-h-0 h-44 md:h-auto shrink-0 bg-slate-50/50 dark:bg-slate-950/40">
      <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Industries ({filteredIndustries.length}
            {directory ? `/${directory.industries.length}` : ''})
          </span>
          <button
            type="button"
            onClick={onRefreshDirectory}
            disabled={isLoadingDirectory}
            title="Refresh Screener.in /market/ industry directory"
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 rounded cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RefreshCw
              className={`w-3 h-3 ${isLoadingDirectory ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {directory ? formatLocalSaveTimestamp(directory.fetchedAt) : 'Refresh'}
            </span>
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={industrySearch}
              onChange={(e) => onIndustrySearchChange(e.target.value)}
              placeholder="Search industries..."
              data-testid="market-industry-search"
              className="w-full h-9 sm:h-7 pl-7 pr-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
          <select
            aria-label="Sort industries by"
            value={industrySortId}
            onChange={(e) => onIndustrySortIdChange(e.target.value)}
            data-testid="market-industry-sort-select"
            className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-1.5 text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
          >
            {INDUSTRY_SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/80">
        {isLoadingDirectory && !directory ? (
          <div className="p-3 space-y-2">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-9 bg-slate-200/70 dark:bg-slate-800 rounded animate-pulse"
              />
            ))}
          </div>
        ) : directoryError ? (
          <div className="p-3 space-y-2 text-xs text-red-700 dark:text-red-300">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{directoryError}</span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onRefreshDirectory}
                className="min-h-[36px] sm:min-h-0 px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={onTriggerUploadHtml}
                className="min-h-[36px] sm:min-h-0 px-2.5 py-1 bg-blue-700 text-white rounded font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
              >
                Upload HTML
              </button>
            </div>
          </div>
        ) : filteredIndustries.length === 0 ? (
          <div className="p-3 text-xs text-slate-500 dark:text-slate-400">
            No industries match &quot;{industrySearch}&quot;.
          </div>
        ) : (
          filteredIndustries.map((ind: ScreenerMarketIndustry) => {
            const isActive = selectedIndustryPath === ind.path;
            return (
              <button
                key={ind.path}
                type="button"
                onClick={() => onSelectIndustry(ind.path)}
                data-testid={`market-industry-item-${ind.name
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')}`}
                className={`w-full text-left px-2.5 py-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-l-2 border-l-blue-700 dark:border-l-blue-400'
                    : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-xs font-semibold truncate ${
                      isActive
                        ? 'text-blue-900 dark:text-blue-200'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {ind.name}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {ind.companyCount ?? '—'} cos
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  <span>MCap ₹{formatCrCompact(ind.totalMarketCapCr)} Cr</span>
                  <span>
                    P/E {formatNum(ind.medianPe, 0)} · ROCE{' '}
                    {ind.rocePct !== null ? `${ind.rocePct.toFixed(0)}%` : '—'}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
