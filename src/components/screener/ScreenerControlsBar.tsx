import { ExternalLink } from 'lucide-react';
import type { CompanyPeerData, ScreenerSectionKey } from '../../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
} from '../../utils/formatters.ts';
import type { StatementDisplayMode } from '../../utils/researchThesis.ts';
import { handleRovingArrowKeyDown } from '../../utils/keyboardNav.ts';

export type StatementDensity = 'comfortable' | 'compact';

const STATEMENT_DENSITY_STORAGE_KEY = 'equitypeerpace.statementDensity.v1';

export function loadStatementDensity(): StatementDensity {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'comfortable';
    const raw = window.localStorage.getItem(STATEMENT_DENSITY_STORAGE_KEY);
    return raw === 'compact' ? 'compact' : 'comfortable';
  } catch {
    return 'comfortable';
  }
}

export function saveStatementDensity(density: StatementDensity): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STATEMENT_DENSITY_STORAGE_KEY, density);
  } catch {
    // ignore storage errors
  }
}

export const SECTION_TABS: { key: 'all' | ScreenerSectionKey; label: string }[] = [
  { key: 'all', label: 'All 6 Statements' },
  { key: 'quarters', label: 'Quarterly Results' },
  { key: 'profitLoss', label: 'Profit & Loss' },
  { key: 'balanceSheet', label: 'Balance Sheet' },
  { key: 'cashFlow', label: 'Cash Flows' },
  { key: 'ratios', label: 'Ratios' },
  { key: 'shareholdingQuarterly', label: 'Shareholding (Qtr)' },
];

export function ScreenerKeyRatiosStrip({ activePeer }: { activePeer: CompanyPeerData }) {
  const r = activePeer.screener.topRatios;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2.5">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            {activePeer.companyName}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
            · {activePeer.screener.sourceType}
          </span>
        </div>
        <a
          href={activePeer.screener.screenerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:underline mt-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span>View source on Screener.in</span>
          <ExternalLink className="w-3 h-3" aria-hidden="true" />
        </a>
      </div>

      <dl className="grid grid-cols-3 sm:grid-cols-6 gap-x-6 gap-y-2 text-xs">
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Market Cap</dt>
          <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {formatCrores(r.marketCapCr, 0)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Current Price</dt>
          <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {formatCurrencyInr(activePeer.latestPrice ?? r.currentPrice, 1)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Stock P/E</dt>
          <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {formatMultiple(r.stockPE, 1)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Book Value</dt>
          <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {formatCurrencyInr(r.bookValue, 0)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">ROCE</dt>
          <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {formatPercent(r.rocePct, 1)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">ROE</dt>
          <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {formatPercent(r.roePct, 1)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

interface ScreenerControlsBarProps {
  selectedSection: 'all' | ScreenerSectionKey;
  onSelectSection: (section: 'all' | ScreenerSectionKey) => void;
  density: StatementDensity;
  onDensityChange: (density: StatementDensity) => void;
  displayMode: StatementDisplayMode;
  onDisplayModeChange: (mode: StatementDisplayMode) => void;
}

export function ScreenerControlsBar({
  selectedSection,
  onSelectSection,
  density,
  onDensityChange,
  displayMode,
  onDisplayModeChange,
}: ScreenerControlsBarProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div
        className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto"
        role="tablist"
        aria-label="Financial statement sections"
        onKeyDown={(e) =>
          handleRovingArrowKeyDown(
            e,
            SECTION_TABS.map((t) => t.key),
            selectedSection,
            onSelectSection,
            '[role="tab"]',
          )
        }
      >
        {SECTION_TABS.map((tab) => {
          const isSelected = selectedSection === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectSection(tab.key)}
              className={`h-9 sm:h-8 px-3 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                isSelected
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
        <div
          className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-md"
          role="group"
          aria-label="Statement table density"
          data-testid="screener-density-toggle"
        >
          {(
            [
              { key: 'comfortable', label: 'Std' },
              { key: 'compact', label: 'Compact' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              data-testid={`screener-density-${opt.key}-btn`}
              onClick={() => onDensityChange(opt.key)}
              aria-pressed={density === opt.key}
              title={
                opt.key === 'compact'
                  ? 'Tighter row padding to view more quarters/years at once'
                  : 'Standard row spacing'
              }
              className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                density === opt.key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-md"
          role="group"
          aria-label="Statement value display mode"
          data-testid="screener-growth-mode-toggle"
        >
          {(
            [
              { key: 'abs', label: 'Abs' },
              { key: 'yoy', label: 'YoY %' },
              { key: 'qoq', label: 'QoQ %' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              data-testid={`screener-mode-${opt.key}-btn`}
              onClick={() => onDisplayModeChange(opt.key)}
              aria-pressed={displayMode === opt.key}
              className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-mono font-semibold rounded transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                displayMode === opt.key
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
