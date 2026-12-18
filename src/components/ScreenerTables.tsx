import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Download, ExternalLink } from 'lucide-react';
import type {
  CompanyPeerData,
  FinancialRow,
  FinancialTable,
  GuidanceRevisionDirection,
  ProjectedPeriodColumn,
  ProjectedRangeValue,
  ScreenerSectionKey,
} from '../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatMultiple,
  formatPercent,
  getPeerColor,
} from '../utils/formatters.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import {
  computeScreenerGrowthCell,
  generateScreenerTableCsv,
  type StatementDisplayMode,
} from '../utils/researchThesis.ts';
import { useTheme } from '../context/ThemeContext.tsx';

interface ScreenerTablesProps {
  peers: CompanyPeerData[];
  activeTicker: string | null;
  projectedColumnsByTicker: Record<string, ProjectedPeriodColumn[]>;
  onSelectTicker: (ticker: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const SECTION_TABS: { key: 'all' | ScreenerSectionKey; label: string }[] = [
  { key: 'all', label: 'All 6 Statements' },
  { key: 'quarters', label: 'Quarterly Results' },
  { key: 'profitLoss', label: 'Profit & Loss' },
  { key: 'balanceSheet', label: 'Balance Sheet' },
  { key: 'cashFlow', label: 'Cash Flows' },
  { key: 'ratios', label: 'Ratios' },
  { key: 'shareholdingQuarterly', label: 'Shareholding (Qtr)' },
];

function directionArrow(dir: GuidanceRevisionDirection | null): {
  symbol: string;
  className: string;
} | null {
  if (dir === 'raised') return { symbol: '↑', className: 'text-emerald-700 dark:text-emerald-400' };
  if (dir === 'lowered') return { symbol: '↓', className: 'text-red-700 dark:text-red-400' };
  if (dir === 'reiterated') return { symbol: '→', className: 'text-slate-500 dark:text-slate-400' };
  if (dir === 'narrowed' || dir === 'widened')
    return { symbol: '↔', className: 'text-blue-700 dark:text-blue-400' };
  return null;
}

function getProjectedRangeForPlRow(
  row: FinancialRow,
  col: ProjectedPeriodColumn,
): { range: ProjectedRangeValue; kind: 'cr' | 'pct' | 'eps' } | null {
  const label = row.label.toLowerCase().trim();

  if (label === 'sales' || label === 'revenue') {
    return { range: col.sales, kind: 'cr' };
  }
  if (label === 'expenses') {
    return { range: col.expenses, kind: 'cr' };
  }
  if (label === 'operating profit' || label === 'financing profit') {
    return { range: col.operatingProfit, kind: 'cr' };
  }
  if (label === 'opm %' || label === 'financing margin %') {
    return { range: col.opmPct, kind: 'pct' };
  }
  if (label === 'net profit') {
    return { range: col.netProfit, kind: 'cr' };
  }
  if (label === 'eps in rs' || label === 'eps') {
    return { range: col.eps, kind: 'eps' };
  }
  return null;
}

function formatProjectedCellParts(
  range: ProjectedRangeValue,
  kind: 'cr' | 'pct' | 'eps',
): { primary: string; subRange: string | null } {
  if (range.mid === null) return { primary: '—', subRange: null };

  const fmt = (v: number): string => {
    if (kind === 'pct') return formatPercent(v, 1);
    if (kind === 'eps') return formatIndianNumber(v, 2);
    return formatIndianNumber(v, 0);
  };

  const primary = fmt(range.mid);
  const hasSpread =
    range.low !== null &&
    range.high !== null &&
    Math.abs(range.high - range.low) > (kind === 'cr' ? 0.5 : 0.05);

  const subRange = hasSpread
    ? `${fmt(range.low as number)}–${fmt(range.high as number)}`
    : null;

  return { primary, subRange };
}

function ScreenerDataTableCard({
  title,
  subtitle,
  table,
  projectedColumns = [],
  tickerKey,
  displayMode = 'abs',
  isQuarterlyTable = false,
}: {
  title: string;
  subtitle: string;
  table: FinancialTable;
  projectedColumns?: ProjectedPeriodColumn[];
  tickerKey: string;
  displayMode?: StatementDisplayMode;
  isQuarterlyTable?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [exported, setExported] = useState(false);

  // Auto-scroll to show the most recent years/quarters + TTM + Forward Guided columns immediately
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [tickerKey, table.columns.length, projectedColumns.length]);

  if (!table || table.columns.length === 0 || table.rows.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-5">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">{title}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          No 1st-level statement rows were returned for this section on Screener.in.
        </p>
      </div>
    );
  }

  const hasProjected = projectedColumns.length > 0;
  const stickySingleProjected = projectedColumns.length === 1;

  const handleExportTableCsv = () => {
    const csv = generateScreenerTableCsv(table, displayMode, isQuarterlyTable);
    const slug = `${tickerKey}-${title}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    triggerCsvDownload(csv, `equitypeerpace-${slug}-${displayMode}.csv`);
    setExported(true);
    window.setTimeout(() => setExported(false), 1800);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {displayMode === 'abs'
              ? subtitle
              : displayMode === 'yoy'
                ? isQuarterlyTable
                  ? 'Year-over-Year % change vs same quarter last year (percentage rows shown in pp delta)'
                  : 'Year-over-Year % change vs prior FY (percentage rows shown in pp delta)'
                : isQuarterlyTable
                  ? 'Quarter-over-Quarter sequential % change vs prior quarter (percentage rows in pp delta)'
                  : 'Sequential % change vs preceding column (percentage rows shown in pp delta)'}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {hasProjected && displayMode === 'abs' && (
            <span className="hidden sm:inline text-xs text-blue-700 dark:text-blue-400 font-medium">
              Guided Range ({projectedColumns.map((c) => c.horizonLabel).join(', ')}) · Mid with
              Low–High band
            </span>
          )}
          <button
            type="button"
            onClick={handleExportTableCsv}
            title={`Export ${title} (${displayMode.toUpperCase()}) as CSV`}
            className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap"
          >
            {exported ? (
              <>
                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>CSV</span>
              </>
            ) : (
              <>
                <Download className="w-3 h-3" />
                <span>CSV</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="overflow-x-auto screener-scroll">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <th
                scope="col"
                className="sticky left-0 z-20 bg-slate-50 dark:bg-slate-800 py-2.5 pl-5 pr-4 text-left font-semibold min-w-[185px] border-r border-slate-200 dark:border-slate-700"
              >
                Particulars (1st Level)
              </th>
              {table.columns.map((col) => {
                const isTtm = col.trim().toUpperCase() === 'TTM';
                return (
                  <th
                    key={col}
                    scope="col"
                    className={`py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap min-w-[78px] ${
                      isTtm ? 'bg-slate-100 dark:bg-slate-700/80 text-slate-900 dark:text-slate-100' : ''
                    }`}
                  >
                    {col}
                  </th>
                );
              })}
              {projectedColumns.map((pCol, pIdx) => {
                const arrow = directionArrow(pCol.latestDirection);
                return (
                  <th
                    key={`proj-head-${pCol.horizonLabel}`}
                    scope="col"
                    data-testid={`projected-pl-col-${pCol.horizonLabel}`}
                    className={`${
                      stickySingleProjected ? 'sticky right-0 z-20' : ''
                    } py-2.5 px-3.5 text-right font-mono font-bold whitespace-nowrap min-w-[126px] bg-blue-50 dark:bg-blue-950 text-blue-950 dark:text-blue-100 ${
                      pIdx === 0
                        ? 'border-l-2 border-blue-200 dark:border-blue-800'
                        : 'border-l border-blue-100 dark:border-blue-900'
                    }`}
                  >
                    <span>{pCol.horizonLabel}</span>
                    {arrow && (
                      <span className={`ml-1 ${arrow.className}`} aria-hidden="true">
                        {arrow.symbol}
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {table.rows.map((row, rIdx) => (
              <tr
                key={`${row.label}-${rIdx}`}
                className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/70 transition-colors ${
                  rIdx % 2 === 1 ? 'bg-slate-50/40 dark:bg-slate-800/35' : 'bg-white dark:bg-slate-900'
                }`}
              >
                <th
                  scope="row"
                  className={`sticky left-0 z-10 py-2.5 pl-5 pr-4 text-left border-r border-slate-200 dark:border-slate-800 whitespace-nowrap ${
                    rIdx % 2 === 1 ? 'bg-slate-50 dark:bg-slate-800' : 'bg-white dark:bg-slate-900'
                  } ${
                    row.isStrong
                      ? 'font-semibold text-slate-900 dark:text-slate-100'
                      : 'font-normal text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {row.label}
                </th>

                {table.columns.map((col, cIdx) => {
                  const isTtm = col.trim().toUpperCase() === 'TTM';
                  if (displayMode === 'abs') {
                    const raw = row.rawValues[cIdx] || '—';
                    return (
                      <td
                        key={`${col}-${cIdx}`}
                        className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          isTtm
                            ? 'bg-slate-100/70 dark:bg-slate-800/80 font-medium text-slate-900 dark:text-slate-100'
                            : 'text-slate-700 dark:text-slate-300'
                        } ${row.isStrong ? 'font-semibold text-slate-900 dark:text-slate-100' : ''}`}
                      >
                        {raw}
                      </td>
                    );
                  }
                  const growth = computeScreenerGrowthCell(
                    row,
                    table.columns,
                    cIdx,
                    displayMode,
                    isQuarterlyTable,
                  );
                  const toneClass =
                    growth.numeric === null
                      ? 'text-slate-400 dark:text-slate-500'
                      : growth.numeric > 0.05
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : growth.numeric < -0.05
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-400';
                  return (
                    <td
                      key={`${col}-${cIdx}`}
                      title={
                        growth.compareLabel
                          ? `${col} vs ${growth.compareLabel} (${row.rawValues[cIdx] || '—'})`
                          : undefined
                      }
                      className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                        isTtm ? 'bg-slate-100/70 dark:bg-slate-800/80' : ''
                      } ${toneClass} ${row.isStrong ? 'font-semibold' : ''}`}
                    >
                      {growth.text}
                    </td>
                  );
                })}

                {projectedColumns.map((pCol, pIdx) => {
                  const match = getProjectedRangeForPlRow(row, pCol);
                  const parts = match
                    ? formatProjectedCellParts(match.range, match.kind)
                    : { primary: '—', subRange: null };

                  return (
                    <td
                      key={`proj-cell-${pCol.horizonLabel}-${rIdx}`}
                      className={`${
                        stickySingleProjected ? 'sticky right-0 z-10' : ''
                      } py-2 px-3.5 text-right font-mono tabular-nums whitespace-nowrap bg-blue-50/85 dark:bg-blue-950 ${
                        pIdx === 0
                          ? 'border-l-2 border-blue-200 dark:border-blue-800'
                          : 'border-l border-blue-100 dark:border-blue-900'
                      } ${
                        row.isStrong
                          ? 'font-bold text-blue-950 dark:text-blue-100'
                          : 'font-medium text-blue-900 dark:text-blue-200'
                      }`}
                    >
                      <div>{parts.primary}</div>
                      {parts.subRange && (
                        <div className="text-[10px] font-normal text-blue-700/85 dark:text-blue-300/85 leading-tight mt-0.5">
                          {parts.subRange}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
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

  const activePeer =
    peers.find((p) => p.ticker === activeTicker) ?? peers[0] ?? null;

  if (!activePeer) return null;

  const activeProjectedCols = projectedColumnsByTicker[activePeer.ticker] ?? [];
  const r = activePeer.screener.topRatios;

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
              className="mt-0.5 p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer shrink-0"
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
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

      {/* Active Company Key Ratios Strip (Unboxed Typography) */}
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
            className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:underline mt-0.5"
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

      {/* Statement Section Filter Tabs + Abs / YoY % / QoQ % Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto"
          role="tablist"
          aria-label="Financial statement sections"
        >
          {SECTION_TABS.map((tab) => {
            const isSelected = selectedSection === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedSection(tab.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

        <div
          className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-md self-start sm:self-auto shrink-0"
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
              onClick={() => setDisplayMode(opt.key)}
              aria-pressed={displayMode === opt.key}
              className={`px-2.5 py-1.5 text-xs font-mono font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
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

      {/* Statement Tables */}
      <div className="space-y-5" data-testid="screener-tables-container">
        {shouldShow('quarters') && (
          <ScreenerDataTableCard
            tickerKey={activePeer.ticker}
            title="Quarterly Results"
            subtitle={`${activePeer.screener.sourceType === 'consolidated' ? 'Consolidated' : 'Standalone'} Figures in Rs. Crores · Top-level reported quarters chronologically`}
            table={activePeer.screener.quarters}
            displayMode={displayMode}
            isQuarterlyTable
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
          />
        )}

        {shouldShow('balanceSheet') && (
          <ScreenerDataTableCard
            tickerKey={activePeer.ticker}
            title="Balance Sheet"
            subtitle="1st-level liabilities and asset structure in Rs. Crores"
            table={activePeer.screener.balanceSheet}
            displayMode={displayMode}
          />
        )}

        {shouldShow('cashFlow') && (
          <ScreenerDataTableCard
            tickerKey={activePeer.ticker}
            title="Cash Flows"
            subtitle="Operating, investing, financing, and net cash flow in Rs. Crores"
            table={activePeer.screener.cashFlow}
            displayMode={displayMode}
          />
        )}

        {shouldShow('ratios') && (
          <ScreenerDataTableCard
            tickerKey={activePeer.ticker}
            title="Ratios"
            subtitle="Working capital efficiency and return on capital employed (ROCE %)"
            table={activePeer.screener.ratios}
            displayMode={displayMode}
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
          />
        )}
      </div>
        </>
      )}
    </section>
  );
}
