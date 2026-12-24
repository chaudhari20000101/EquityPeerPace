import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type {
  CompanyPeerData,
  ProjectedPeriodColumn,
  ScreenerSectionKey,
} from '../types/financial.ts';
import { getPeerColor } from '../utils/formatters.ts';
import type { StatementDisplayMode } from '../utils/researchThesis.ts';
import { handleRovingArrowKeyDown } from '../utils/keyboardNav.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { ScreenerDataTableCard } from './screener/ScreenerDataTableCard.tsx';
import {
  ScreenerControlsBar,
  ScreenerKeyRatiosStrip,
  loadStatementDensity,
  saveStatementDensity,
  type StatementDensity,
} from './screener/ScreenerControlsBar.tsx';

interface ScreenerTablesProps {
  peers: CompanyPeerData[];
  activeTicker: string | null;
  projectedColumnsByTicker: Record<string, ProjectedPeriodColumn[]>;
  onSelectTicker: (ticker: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function ScreenerTables({
  peers,
  activeTicker,
  projectedColumnsByTicker,
  onSelectTicker,
  isCollapsed = false,
  onToggleCollapse,
}: ScreenerTablesProps) {
  const { isDark } = useTheme();
  const [selectedSection, setSelectedSection] = useState<'all' | ScreenerSectionKey>('all');
  const [displayMode, setDisplayMode] = useState<StatementDisplayMode>('abs');
  const [density, setDensity] = useState<StatementDensity>(() => loadStatementDensity());

  const handleDensityChange = (next: StatementDensity) => {
    setDensity(next);
    saveStatementDensity(next);
  };
  const isCompact = density === 'compact';

  const activePeer = peers.find((p) => p.ticker === activeTicker) ?? peers[0] ?? null;
  if (!activePeer) return null;

  const activeProjectedCols = projectedColumnsByTicker[activePeer.ticker] ?? [];
  const shouldShow = (key: ScreenerSectionKey) =>
    selectedSection === 'all' || selectedSection === key;

  return (
    <section
      id="financials"
      aria-label="Authentic Screener-style financial tables"
      className="space-y-4 scroll-mt-28"
    >
      {/* Header + Company Switcher Tabs */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              data-testid="collapse-section-financials-btn"
              aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Expand Financials section' : 'Collapse Financials section'}
              className="mt-0.5 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 sm:p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Screener-Style Financial Statements
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isCollapsed
                ? `Collapsed · ${activePeer.companyName} (${activePeer.ticker})`
                : '1st-level main statement items retrieved live from Screener.in · All figures in ₹ Crores unless specified'}
            </p>
          </div>
        </div>

        {/* Company Switcher */}
        {!isCollapsed && (
          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md"
            role="tablist"
            aria-label="Select peer for financial statements"
            onKeyDown={(e) =>
              handleRovingArrowKeyDown(
                e,
                peers.map((p) => p.ticker),
                activePeer.ticker,
                onSelectTicker,
                '[role="tab"]',
              )
            }
          >
            {peers.map((peer, idx) => {
              const isSelected = peer.ticker === activePeer.ticker;
              return (
                <button
                  key={peer.ticker}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onSelectTicker(peer.ticker)}
                  className={`inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-mono font-semibold rounded transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isSelected
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: getPeerColor(idx, isDark) }}
                    aria-hidden="true"
                  />
                  <span>{peer.ticker}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!isCollapsed && (
        <>
          <ScreenerKeyRatiosStrip activePeer={activePeer} />

          <ScreenerControlsBar
            selectedSection={selectedSection}
            onSelectSection={setSelectedSection}
            density={density}
            onDensityChange={handleDensityChange}
            displayMode={displayMode}
            onDisplayModeChange={setDisplayMode}
          />

          <div className="space-y-5" data-testid="screener-tables-container">
            {shouldShow('quarters') && (
              <ScreenerDataTableCard
                tickerKey={activePeer.ticker}
                title="Quarterly Results"
                subtitle={`${activePeer.screener.sourceType === 'consolidated' ? 'Consolidated' : 'Standalone'} Figures in Rs. Crores · Top-level reported quarters chronologically`}
                table={activePeer.screener.quarters}
                displayMode={displayMode}
                isQuarterlyTable
                isCompact={isCompact}
              />
            )}

            {shouldShow('profitLoss') && (
              <ScreenerDataTableCard
                tickerKey={activePeer.ticker}
                title={
                  activeProjectedCols.length > 0
                    ? 'Profit & Loss (Yearly + TTM + Guided Range)'
                    : 'Profit & Loss (Yearly + TTM)'
                }
                subtitle={
                  activeProjectedCols.length > 0
                    ? 'Multi-year annual performance, Trailing 12 Months (TTM), and multi-year forward Low–High range derived strictly from management guidance'
                    : 'Multi-year annual performance and Trailing 12 Months (TTM) in Rs. Crores'
                }
                table={activePeer.screener.profitLoss}
                projectedColumns={activeProjectedCols}
                displayMode={displayMode}
                isCompact={isCompact}
              />
            )}

            {shouldShow('balanceSheet') && (
              <ScreenerDataTableCard
                tickerKey={activePeer.ticker}
                title="Balance Sheet"
                subtitle="1st-level liabilities and asset structure in Rs. Crores"
                table={activePeer.screener.balanceSheet}
                displayMode={displayMode}
                isCompact={isCompact}
              />
            )}

            {shouldShow('cashFlow') && (
              <ScreenerDataTableCard
                tickerKey={activePeer.ticker}
                title="Cash Flows"
                subtitle="Operating, investing, financing, and net cash flow in Rs. Crores"
                table={activePeer.screener.cashFlow}
                displayMode={displayMode}
                isCompact={isCompact}
              />
            )}

            {shouldShow('ratios') && (
              <ScreenerDataTableCard
                tickerKey={activePeer.ticker}
                title="Ratios"
                subtitle="Working capital efficiency and return on capital employed (ROCE %)"
                table={activePeer.screener.ratios}
                displayMode={displayMode}
                isCompact={isCompact}
              />
            )}

            {shouldShow('shareholdingQuarterly') && (
              <ScreenerDataTableCard
                tickerKey={activePeer.ticker}
                title="Shareholding Pattern (Quarterly)"
                subtitle="Quarterly ownership breakdown across Promoters, FIIs, DIIs, Government, and Public"
                table={activePeer.screener.shareholdingQuarterly}
                displayMode={displayMode}
                isQuarterlyTable
                isCompact={isCompact}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}
