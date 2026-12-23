import { ArrowLeftRight, Check, Download } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import { formatMultiple, getPeerColor } from '../../utils/formatters.ts';
import {
  RELATIVE_LOOKBACK_OPTIONS,
  RELATIVE_RATIO_METRIC_OPTIONS,
  type RelativeLookback,
  type RelativeRatioMetric,
  type RelativeRatioPoint,
  type RelativeRatioResult,
} from '../../utils/relativeValuation.ts';

export function formatZScore(z: number | null): string {
  if (z === null || !Number.isFinite(z)) return '—';
  return `${z >= 0 ? '+' : ''}${z.toFixed(2)}σ`;
}

export function formatPctDelta(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

interface RelativeValuationToolbarProps {
  peers: CompanyPeerData[];
  peerA: CompanyPeerData | null;
  peerB: CompanyPeerData | null;
  peerAIdx: number;
  peerBIdx: number;
  metric: RelativeRatioMetric;
  lookback: RelativeLookback;
  isDark: boolean;
  csvExported: boolean;
  canExport: boolean;
  onSelectTickerA: (ticker: string) => void;
  onSelectTickerB: (ticker: string) => void;
  onSwap: () => void;
  onMetricChange: (metric: RelativeRatioMetric) => void;
  onLookbackChange: (lookback: RelativeLookback) => void;
  onExportCsv: () => void;
}

export function RelativeValuationToolbar({
  peers,
  peerA,
  peerB,
  peerAIdx,
  peerBIdx,
  metric,
  lookback,
  isDark,
  csvExported,
  canExport,
  onSelectTickerA,
  onSelectTickerB,
  onSwap,
  onMetricChange,
  onLookbackChange,
  onExportCsv,
}: RelativeValuationToolbarProps) {
  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-xs shrink-0"
            style={{ backgroundColor: getPeerColor(Math.max(0, peerAIdx), isDark) }}
            aria-hidden="true"
          />
          <label
            htmlFor="rel-val-ticker-a"
            className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            A:
          </label>
          <select
            id="rel-val-ticker-a"
            data-testid="rel-val-ticker-a"
            value={peerA?.ticker ?? ''}
            onChange={(e) => onSelectTickerA(e.target.value)}
            className="h-8 sm:h-7 px-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {peers.map((p) => (
              <option key={p.ticker} value={p.ticker}>
                {p.ticker}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleSwapClick(onSwap)}
          data-testid="rel-val-swap-btn"
          title="Swap numerator and denominator"
          aria-label="Swap numerator and denominator"
          className="inline-flex items-center justify-center w-8 h-8 sm:w-7 sm:h-7 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <div className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-xs shrink-0"
            style={{ backgroundColor: getPeerColor(Math.max(0, peerBIdx), isDark) }}
            aria-hidden="true"
          />
          <label
            htmlFor="rel-val-ticker-b"
            className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            B:
          </label>
          <select
            id="rel-val-ticker-b"
            data-testid="rel-val-ticker-b"
            value={peerB?.ticker ?? ''}
            onChange={(e) => onSelectTickerB(e.target.value)}
            className="h-8 sm:h-7 px-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {peers.map((p) => (
              <option key={p.ticker} value={p.ticker}>
                {p.ticker}
              </option>
            ))}
          </select>
        </div>

        <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
          |
        </span>

        <div
          className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
          role="group"
          aria-label="Relative valuation multiple"
        >
          {RELATIVE_RATIO_METRIC_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={metric === opt.value}
              data-testid={`rel-val-metric-${opt.value}`}
              onClick={() => onMetricChange(opt.value)}
              className={`h-7 sm:h-6 px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                metric === opt.value
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div
          className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
          role="group"
          aria-label="Lookback period"
        >
          {RELATIVE_LOOKBACK_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={lookback === opt.value}
              onClick={() => onLookbackChange(opt.value)}
              className={`h-7 sm:h-6 px-2 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                lookback === opt.value
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onExportCsv}
          disabled={!canExport}
          data-testid="export-relative-ratio-csv-btn"
          className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {csvExported ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>CSV</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>CSV</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function handleSwapClick(onSwap: () => void) {
  return () => onSwap();
}

interface RelativeValuationKpiStripProps {
  stats: NonNullable<RelativeRatioResult['stats']>;
  verdict: { label: string; tone: string } | null;
}

export function RelativeValuationKpiStrip({ stats, verdict }: RelativeValuationKpiStripProps) {
  return (
    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Current ({stats.currentDateLabel})
          </div>
          <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
            {stats.current.toFixed(2)}x{' '}
            <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
              ({formatMultiple(stats.currentMultipleA, 1)} ÷ {formatMultiple(stats.currentMultipleB, 1)})
            </span>
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Median
          </div>
          <div className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
            {stats.median.toFixed(2)}x
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            -1σ / +1σ Band
          </div>
          <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
            {stats.lower1Sd.toFixed(2)}x – {stats.upper1Sd.toFixed(2)}x
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Z-Score
          </div>
          <div className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
            {formatZScore(stats.zScore)}
          </div>
        </div>

        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            vs Median
          </div>
          <div
            className={`font-mono tabular-nums font-bold ${
              stats.pctVsMedian === null
                ? 'text-slate-500'
                : stats.pctVsMedian >= 12
                  ? 'text-red-700 dark:text-red-400'
                  : stats.pctVsMedian <= -12
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {formatPctDelta(stats.pctVsMedian)}
          </div>
        </div>
      </div>

      {verdict && (
        <div className={`text-xs font-semibold ${verdict.tone}`}>
          {verdict.label} · {stats.sampleCount}q
        </div>
      )}
    </div>
  );
}

interface RelativeValuationTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: RelativeRatioPoint }>;
  tickerA: string;
  tickerB: string;
  metricLabel: string;
}

export function RelativeValuationTooltip({
  active,
  payload,
  tickerA,
  tickerB,
  metricLabel,
}: RelativeValuationTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg px-3 py-2 text-xs">
      <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
        {pt.periodLabel}{' '}
        <span className="font-mono font-normal text-[10px] text-slate-500">
          ({pt.dateLabel})
        </span>
      </div>
      <div className="space-y-0.5 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">
            {tickerA} {metricLabel}:
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {pt.multipleA.toFixed(2)}x
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 dark:text-slate-400">
            {tickerB} {metricLabel}:
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {pt.multipleB.toFixed(2)}x
          </span>
        </div>
        <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <span className="text-blue-700 dark:text-blue-400 font-semibold">
            Ratio (A ÷ B):
          </span>
          <span className="font-bold text-blue-700 dark:text-blue-400">
            {pt.ratio.toFixed(2)}x
          </span>
        </div>
        {pt.pctVsMedian !== null && (
          <div className="flex items-center justify-between gap-4 text-[11px]">
            <span className="text-slate-500">vs Median:</span>
            <span
              className={
                pt.pctVsMedian >= 0
                  ? 'text-red-700 dark:text-red-400 font-semibold'
                  : 'text-emerald-700 dark:text-emerald-400 font-semibold'
              }
            >
              {formatPctDelta(pt.pctVsMedian)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
