import { X } from 'lucide-react';
import {
  HIGH_ROCE_THRESHOLD,
  LOW_PE_THRESHOLD,
} from '../../utils/fundamentalScreener.ts';

interface FundamentalScreenerKpiStripProps {
  summary: {
    totalStocks: number;
    highRoceCount: number;
    lowPeCount: number;
    withGuidanceCount: number;
  };
}

export function FundamentalScreenerKpiStrip({ summary }: FundamentalScreenerKpiStripProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Cached Universe
        </div>
        <div
          data-testid="fund-screener-kpi-total"
          className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
        >
          {summary.totalStocks.toLocaleString('en-IN')}
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          RoCE ≥{HIGH_ROCE_THRESHOLD}%
        </div>
        <div
          data-testid="fund-screener-kpi-roce"
          className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
        >
          {summary.highRoceCount.toLocaleString('en-IN')}
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          P/E ≤{LOW_PE_THRESHOLD}x
        </div>
        <div
          data-testid="fund-screener-kpi-pe"
          className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400 mt-0.5"
        >
          {summary.lowPeCount.toLocaleString('en-IN')}
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          With Guidance
        </div>
        <div
          data-testid="fund-screener-kpi-guided"
          className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
        >
          {summary.withGuidanceCount.toLocaleString('en-IN')}
        </div>
      </div>
    </div>
  );
}

interface FundamentalScreenerCustomRangesProps {
  hasAnyFilter: boolean;
  minRoceInput: string;
  minRoeInput: string;
  maxPeInput: string;
  minMcapInput: string;
  minOpmInput: string;
  maxEvEbitdaInput: string;
  minDivYieldInput: string;
  minSalesCagrInput: string;
  onMinRoceChange: (val: string) => void;
  onMinRoeChange: (val: string) => void;
  onMaxPeChange: (val: string) => void;
  onMinMcapChange: (val: string) => void;
  onMinOpmChange: (val: string) => void;
  onMaxEvEbitdaChange: (val: string) => void;
  onMinDivYieldChange: (val: string) => void;
  onMinSalesCagrChange: (val: string) => void;
  onResetAllFilters: () => void;
}

export function FundamentalScreenerCustomRanges({
  hasAnyFilter,
  minRoceInput,
  minRoeInput,
  maxPeInput,
  minMcapInput,
  minOpmInput,
  maxEvEbitdaInput,
  minDivYieldInput,
  minSalesCagrInput,
  onMinRoceChange,
  onMinRoeChange,
  onMaxPeChange,
  onMinMcapChange,
  onMinOpmChange,
  onMaxEvEbitdaChange,
  onMinDivYieldChange,
  onMinSalesCagrChange,
  onResetAllFilters,
}: FundamentalScreenerCustomRangesProps) {
  const inputCls =
    'w-full h-9 sm:h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600';
  const labelCls =
    'block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide';

  return (
    <div
      data-testid="fund-screener-custom-panel"
      className="pt-2.5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 items-end"
    >
      <label className="space-y-1">
        <span className={labelCls}>Min RoCE (%)</span>
        <input
          type="number"
          step="0.5"
          value={minRoceInput}
          onChange={(e) => onMinRoceChange(e.target.value)}
          placeholder="e.g. 20"
          data-testid="fund-screener-min-roce"
          className={inputCls}
        />
      </label>
      <label className="space-y-1">
        <span className={labelCls}>Min ROE (%)</span>
        <input
          type="number"
          step="0.5"
          value={minRoeInput}
          onChange={(e) => onMinRoeChange(e.target.value)}
          placeholder="e.g. 15"
          data-testid="fund-screener-min-roe"
          className={inputCls}
        />
      </label>
      <label className="space-y-1">
        <span className={labelCls}>Max P/E (x)</span>
        <input
          type="number"
          step="1"
          min="0"
          value={maxPeInput}
          onChange={(e) => onMaxPeChange(e.target.value)}
          placeholder="e.g. 30"
          data-testid="fund-screener-max-pe"
          className={inputCls}
        />
      </label>
      <label className="space-y-1">
        <span className={labelCls}>Min MCap (₹ Cr)</span>
        <input
          type="number"
          step="100"
          min="0"
          value={minMcapInput}
          onChange={(e) => onMinMcapChange(e.target.value)}
          placeholder="e.g. 5000"
          data-testid="fund-screener-min-mcap"
          className={inputCls}
        />
      </label>
      <label className="space-y-1">
        <span className={labelCls}>Min OPM (%)</span>
        <input
          type="number"
          step="0.5"
          value={minOpmInput}
          onChange={(e) => onMinOpmChange(e.target.value)}
          placeholder="e.g. 15"
          data-testid="fund-screener-min-opm"
          className={inputCls}
        />
      </label>
      <label className="space-y-1">
        <span className={labelCls}>Max EV/EBITDA</span>
        <input
          type="number"
          step="0.5"
          min="0"
          value={maxEvEbitdaInput}
          onChange={(e) => onMaxEvEbitdaChange(e.target.value)}
          placeholder="e.g. 18"
          data-testid="fund-screener-max-ev-ebitda"
          className={inputCls}
        />
      </label>
      <label className="space-y-1">
        <span className={labelCls}>Min Div Yield (%)</span>
        <input
          type="number"
          step="0.1"
          min="0"
          value={minDivYieldInput}
          onChange={(e) => onMinDivYieldChange(e.target.value)}
          placeholder="e.g. 1.5"
          data-testid="fund-screener-min-div-yield"
          className={inputCls}
        />
      </label>
      <label className="space-y-1">
        <span className={labelCls}>Min 3Y Rev CAGR (%)</span>
        <input
          type="number"
          step="1"
          value={minSalesCagrInput}
          onChange={(e) => onMinSalesCagrChange(e.target.value)}
          placeholder="e.g. 12"
          data-testid="fund-screener-min-sales-cagr"
          className={inputCls}
        />
      </label>
      <div className="col-span-2 sm:col-span-4 lg:col-span-2 flex lg:justify-end">
        <button
          type="button"
          disabled={!hasAnyFilter}
          onClick={onResetAllFilters}
          data-testid="fund-screener-clear-filters"
          className="inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear filters</span>
        </button>
      </div>
    </div>
  );
}
