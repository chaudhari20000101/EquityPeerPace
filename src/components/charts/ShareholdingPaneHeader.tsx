import { ChevronDown, ChevronRight, Download, Users } from 'lucide-react';
import type { ShareholdingCategory } from '../../utils/shareholdingTrend.ts';

const CATEGORY_OPTIONS: Array<{ id: ShareholdingCategory; label: string }> = [
  { id: 'promoters', label: 'Promoters' },
  { id: 'fii', label: 'FIIs' },
  { id: 'dii', label: 'DIIs' },
  { id: 'institutional', label: 'FII + DII' },
];

interface ShareholdingPaneHeaderProps {
  isMinimized: boolean;
  viewMode: 'trend' | 'composition';
  category: ShareholdingCategory;
  hasAnyData: boolean;
  onToggleMinimized: () => void;
  onChangeViewMode: (mode: 'trend' | 'composition') => void;
  onChangeCategory: (category: ShareholdingCategory) => void;
  onExportCsv: () => void;
}

export function ShareholdingPaneHeader({
  isMinimized,
  viewMode,
  category,
  hasAnyData,
  onToggleMinimized,
  onChangeViewMode,
  onChangeCategory,
  onExportCsv,
}: ShareholdingPaneHeaderProps) {
  return (
    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          aria-expanded={!isMinimized}
          aria-label={isMinimized ? 'Expand shareholding pane' : 'Collapse shareholding pane'}
          onClick={onToggleMinimized}
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {isMinimized ? (
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
        <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            Shareholding Pattern · Promoter, FII &amp; DII Trend
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Quarterly Screener.in ownership shifts across the last 12 quarters (YoY in pp)
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700"
          role="group"
          aria-label="Shareholding chart mode"
        >
          <button
            type="button"
            data-testid="shareholding-mode-trend"
            aria-pressed={viewMode === 'trend'}
            onClick={() => onChangeViewMode('trend')}
            className={`h-9 sm:h-6 px-2.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              viewMode === 'trend'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Peer Trend
          </button>
          <button
            type="button"
            data-testid="shareholding-mode-composition"
            aria-pressed={viewMode === 'composition'}
            onClick={() => onChangeViewMode('composition')}
            className={`h-9 sm:h-6 px-2.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              viewMode === 'composition'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Composition
          </button>
        </div>

        {viewMode === 'trend' && (
          <div
            className="inline-flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 overflow-x-auto max-w-full"
            role="group"
            aria-label="Shareholding category"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`shareholding-cat-${opt.id}`}
                aria-pressed={category === opt.id}
                onClick={() => onChangeCategory(opt.id)}
                className={`h-9 sm:h-6 px-2.5 sm:px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  category === opt.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onExportCsv}
          disabled={!hasAnyData}
          data-testid="shareholding-export-csv-btn"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          <span>CSV</span>
        </button>
      </div>
    </div>
  );
}
