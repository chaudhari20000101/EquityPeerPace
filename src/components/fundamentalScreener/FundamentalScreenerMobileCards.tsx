import { ExternalLink, StickyNote } from 'lucide-react';
import { formatCrores, formatCurrencyInr } from '../../utils/formatters.ts';
import type { FundamentalScreenerRow } from '../../utils/fundamentalScreener.ts';

export function formatFundPct(value: number | null, withSign = false): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const sign = withSign && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

export function formatFundPe(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1)}x`;
}

interface FundamentalScreenerMobileCardsProps {
  items: FundamentalScreenerRow[];
  selectedTickers: Set<string>;
  onToggleRow: (ticker: string) => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onAddTickerToNotes: (ticker: string) => void;
}

export function FundamentalScreenerMobileCards({
  items,
  selectedTickers,
  onToggleRow,
  onOpenTickerInStudy,
  onAddTickerToNotes,
}: FundamentalScreenerMobileCardsProps) {
  return (
    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
      {items.map((row) => {
        const isSelected = selectedTickers.has(row.ticker);
        return (
          <div
            key={row.ticker}
            className={`p-3.5 space-y-2.5 ${
              isSelected ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleRow(row.ticker)}
                  aria-label={`Select ${row.ticker} for custom basket`}
                  data-testid={`fund-screener-select-mobile-${row.ticker}`}
                  className="mt-1 w-4 h-4 shrink-0 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                      {row.ticker}
                    </span>
                    {row.hasGuidance && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Guided
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {row.companyName}
                  </div>
                  {row.industry && (
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                      {row.industry}
                    </div>
                  )}
                </div>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {row.cmp !== null ? formatCurrencyInr(row.cmp, 0) : '—'}
                </div>
                <div
                  className={`text-[10px] font-semibold ${
                    row.dayChangePct === null
                      ? 'text-slate-400'
                      : row.dayChangePct >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {formatFundPct(row.dayChangePct, true)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
              <div>
                <span className="block text-[9.5px] font-sans text-slate-400">MCap</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {row.marketCapCr !== null ? formatCrores(row.marketCapCr, 0) : '—'}
                </span>
              </div>
              <div>
                <span className="block text-[9.5px] font-sans text-slate-400">P/E</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {formatFundPe(row.stockPE)}
                </span>
              </div>
              <div>
                <span className="block text-[9.5px] font-sans text-slate-400">RoCE</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {formatFundPct(row.rocePct)}
                </span>
              </div>
              <div>
                <span className="block text-[9.5px] font-sans text-slate-400">ROE</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {formatFundPct(row.roePct)}
                </span>
              </div>
              <div>
                <span className="block text-[9.5px] font-sans text-slate-400">EV/EBITDA</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {formatFundPe(row.evToEbitda)}
                </span>
              </div>
              <div>
                <span className="block text-[9.5px] font-sans text-slate-400">OPM</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {formatFundPct(row.opmPct)}
                </span>
              </div>
              <div>
                <span className="block text-[9.5px] font-sans text-slate-400">3Y Rev</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {formatFundPct(row.salesCagr3Y, true)}
                </span>
              </div>
              <div>
                <span className="block text-[9.5px] font-sans text-slate-400">Div Yld</span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {formatFundPct(row.dividendYieldPct)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenTickerInStudy(row.ticker)}
                className="flex-1 inline-flex items-center justify-center gap-1 h-9 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open Study</span>
              </button>
              <button
                type="button"
                onClick={() => onAddTickerToNotes(row.ticker)}
                className="flex-1 inline-flex items-center justify-center gap-1 h-9 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{row.hasNote ? 'Edit Note' : 'Add to Notes'}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
