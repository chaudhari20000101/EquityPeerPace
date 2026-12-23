import { useEffect, useRef, useState } from 'react';
import { Check, Download } from 'lucide-react';
import type {
  FinancialRow,
  FinancialTable,
  GuidanceRevisionDirection,
  ProjectedPeriodColumn,
  ProjectedRangeValue,
} from '../../types/financial.ts';
import { formatIndianNumber, formatPercent } from '../../utils/formatters.ts';
import { triggerCsvDownload } from '../../utils/peerMatrixCsvExport.ts';
import {
  computeScreenerGrowthCell,
  generateScreenerTableCsv,
  type StatementDisplayMode,
} from '../../utils/researchThesis.ts';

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

export function ScreenerDataTableCard({
  title,
  subtitle,
  table,
  projectedColumns = [],
  tickerKey,
  displayMode = 'abs',
  isQuarterlyTable = false,
  isCompact = false,
}: {
  title: string;
  subtitle: string;
  table: FinancialTable;
  projectedColumns?: ProjectedPeriodColumn[];
  tickerKey: string;
  displayMode?: StatementDisplayMode;
  isQuarterlyTable?: boolean;
  isCompact?: boolean;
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
      <div
        className={`${
          isCompact ? 'px-4 py-2' : 'px-5 py-3.5'
        } border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 transition-[padding] duration-150 motion-reduce:transition-none`}
      >
        <div>
          <h3 className={`font-display ${isCompact ? 'text-sm' : 'text-base'} font-bold text-slate-900 dark:text-slate-100`}>{title}</h3>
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
        <table
          data-density={isCompact ? 'compact' : 'comfortable'}
          className={`w-full ${isCompact ? 'text-[11px] leading-tight' : 'text-xs'} border-collapse`}
        >
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <th
                scope="col"
                className={`sticky left-0 z-20 bg-slate-50 dark:bg-slate-800 ${
                  isCompact ? 'py-1.5 pl-4 pr-3 min-w-[162px]' : 'py-2.5 pl-5 pr-4 min-w-[185px]'
                } text-left font-semibold border-r border-slate-200 dark:border-slate-700`}
              >
                Particulars (1st Level)
              </th>
              {table.columns.map((col) => {
                const isTtm = col.trim().toUpperCase() === 'TTM';
                return (
                  <th
                    key={col}
                    scope="col"
                    className={`${
                      isCompact ? 'py-1.5 px-2 min-w-[66px]' : 'py-2.5 px-3 min-w-[78px]'
                    } text-right font-mono font-semibold whitespace-nowrap ${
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
                    } ${
                      isCompact ? 'py-1.5 px-2.5 min-w-[108px]' : 'py-2.5 px-3.5 min-w-[126px]'
                    } text-right font-mono font-bold whitespace-nowrap bg-blue-50 dark:bg-blue-950 text-blue-950 dark:text-blue-100 ${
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
                  className={`sticky left-0 z-10 ${
                    isCompact ? 'py-1 pl-4 pr-3' : 'py-2.5 pl-5 pr-4'
                  } text-left border-r border-slate-200 dark:border-slate-800 whitespace-nowrap ${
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
                        className={`${
                          isCompact ? 'py-1 px-2' : 'py-2.5 px-3'
                        } text-right font-mono tabular-nums whitespace-nowrap ${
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
                      className={`${
                        isCompact ? 'py-1 px-2' : 'py-2.5 px-3'
                      } text-right font-mono tabular-nums whitespace-nowrap ${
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
                      } ${
                        isCompact ? 'py-1 px-2.5' : 'py-2 px-3.5'
                      } text-right font-mono tabular-nums whitespace-nowrap bg-blue-50/85 dark:bg-blue-950 ${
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
