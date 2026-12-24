import {
  FileBarChart2,
  Lock,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  ManagementGuidance,
  RefetchScope,
  TimeframeRange,
} from '../../types/financial.ts';
import { formatFetchDateShort } from '../../utils/localWorkspaceDb.ts';
import { handleRovingArrowKeyDown } from '../../utils/keyboardNav.ts';

const TIMEFRAME_OPTIONS: readonly TimeframeRange[] = ['1y', '3y', '5y'];

interface BasketAnalyticalControlsProps {
  peers: CompanyPeerData[];
  peerMap: Map<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  focalTicker: string | null;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  isSingleVisible: boolean;
  reportingLagEnabled: boolean;
  isLoading: boolean;
  refetchingScope: RefetchScope | null;
  adminStatus: AdminAuthStatus;
  onTimeframeChange: (range: TimeframeRange) => void;
  onToggleFairComparison: () => void;
  onToggleMultiYAxis: () => void;
  onToggleReportingLag: () => void;
  onGranularRefetch: (scope: RefetchScope) => void;
}

export function BasketAnalyticalControls({
  peers,
  peerMap,
  guidanceByTicker,
  focalTicker,
  timeframe,
  fairComparison,
  multiYAxis,
  isSingleVisible,
  reportingLagEnabled,
  isLoading,
  refetchingScope,
  adminStatus,
  onTimeframeChange,
  onToggleFairComparison,
  onToggleMultiYAxis,
  onToggleReportingLag,
  onGranularRefetch,
}: BasketAnalyticalControlsProps) {
  const focusedPeer = (focalTicker ? peerMap.get(focalTicker) : null) ?? peers[0] ?? null;
  const focusedGuidance = focusedPeer ? guidanceByTicker[focusedPeer.ticker] : null;
  const busy = isLoading || refetchingScope !== null;
  const locked = !adminStatus.authenticated;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
      <div className="flex flex-wrap items-center gap-3">
        {/* Timeframe Selector */}
        <div
          className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md"
          role="group"
          aria-label="Chart timeframe"
          onKeyDown={(e) =>
            handleRovingArrowKeyDown(e, TIMEFRAME_OPTIONS, timeframe, onTimeframeChange)
          }
        >
          {TIMEFRAME_OPTIONS.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onTimeframeChange(tf)}
              aria-pressed={timeframe === tf}
              className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold rounded transition-all duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                timeframe === tf
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs scale-100 opacity-100'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 opacity-85 hover:opacity-100'
              }`}
            >
              {tf.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Fair Comparison Mode Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={!isSingleVisible && fairComparison}
          disabled={isSingleVisible}
          onClick={onToggleFairComparison}
          title={
            isSingleVisible
              ? 'Actual values are shown automatically when viewing 1 stock. Your preference is restored with 2+ stocks.'
              : 'Indexes all peers to 0% at the start of the visible window for relative comparison.'
          }
          className={`inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
            isSingleVisible
              ? 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              : fairComparison
                ? 'bg-blue-700 dark:bg-blue-600 border-blue-700 dark:border-blue-600 text-white cursor-pointer'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer'
          }`}
        >
          <span>Fair Comparison (0% Indexed)</span>
          <span className="font-mono text-[11px] opacity-90">
            {isSingleVisible ? 'AUTO' : fairComparison ? 'ON' : 'OFF'}
          </span>
        </button>

        {/* Independent Multi Y-Axis per Peer Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={!isSingleVisible && !fairComparison && multiYAxis}
          disabled={isSingleVisible}
          onClick={onToggleMultiYAxis}
          title={
            isSingleVisible
              ? 'Single stock uses one native Y-axis automatically.'
              : 'Assigns an independent color-coded Y-axis to each peer so companies of different sizes fit the full height of every chart pane.'
          }
          className={`inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
            isSingleVisible
              ? 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              : !fairComparison && multiYAxis
                ? 'bg-indigo-700 dark:bg-indigo-600 border-indigo-700 dark:border-indigo-600 text-white cursor-pointer'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer'
          }`}
        >
          <span>Multi Y-Axis (Fit Peers)</span>
          <span className="font-mono text-[11px] opacity-90">
            {isSingleVisible ? '1-AXIS' : !fairComparison && multiYAxis ? 'ON' : 'OFF'}
          </span>
        </button>

        {/* 45-Day Reporting Delay Alignment Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={reportingLagEnabled}
          onClick={onToggleReportingLag}
          title="Shifts quarterly financial releases by +45 days from quarter-end to match when investors actually received earnings news."
          className={`inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
            reportingLagEnabled
              ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-950'
              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
        >
          <span>Reporting Lag (+45d)</span>
          <span className="font-mono text-[11px] opacity-90">
            {reportingLagEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      <div
        className="flex flex-wrap items-center gap-1.5"
        data-testid="granular-refetch-controls"
      >
        {focusedPeer && (
          <span
            className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mr-1 whitespace-nowrap"
            data-testid="focused-domain-timestamps"
            title={`Per-domain fetch timestamps for ${focusedPeer.ticker}`}
          >
            {focusedPeer.ticker}: Fund{' '}
            {formatFetchDateShort(focusedPeer.fundamentalsFetchedAt ?? focusedPeer.fetchedAt)} ·
            Prices {focusedPeer.pricesFetchedAt ? formatFetchDateShort(focusedPeer.pricesFetchedAt) : '—'}{' '}
            · Guid{' '}
            {focusedGuidance?.aiFetchedAt ? formatFetchDateShort(focusedGuidance.aiFetchedAt) : '—'}
          </span>
        )}

        <button
          type="button"
          onClick={() => onGranularRefetch('fundamentals')}
          disabled={busy}
          data-testid="refetch-fundamentals-btn"
          title="Admin only: Refetch Screener.in financials & ratios (preserves cached weekly prices)"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          {refetchingScope === 'fundamentals' ? (
            <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
          ) : locked ? (
            <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
          ) : (
            <FileBarChart2 className="w-3 h-3 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          )}
          <span>Refetch Fundamentals</span>
        </button>

        <button
          type="button"
          onClick={() => onGranularRefetch('prices')}
          disabled={busy}
          data-testid="refetch-prices-btn"
          title="Admin only: Refetch weekly prices from Yahoo / Moneycontrol / Groww (preserves Screener fundamentals)"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          {refetchingScope === 'prices' ? (
            <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
          ) : locked ? (
            <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
          ) : (
            <TrendingUp className="w-3 h-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          )}
          <span>Refetch Prices</span>
        </button>

        <button
          type="button"
          onClick={() => onGranularRefetch('guidance')}
          disabled={busy}
          data-testid="refetch-guidance-btn"
          title="Admin only: Refetch AI guidance (archives previous AI snapshot & preserves manual entries)"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          {refetchingScope === 'guidance' ? (
            <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
          ) : locked ? (
            <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
          ) : (
            <Sparkles className="w-3 h-3 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
          )}
          <span>Refetch Guidance</span>
        </button>

        <button
          type="button"
          onClick={() => onGranularRefetch('all')}
          disabled={busy}
          data-testid="refetch-all-btn"
          title="Admin only: Refetch both Screener fundamentals and weekly prices for all active peers"
          className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 text-[11px] font-semibold text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          {refetchingScope === 'all' ? (
            <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
          ) : locked ? (
            <Lock className="w-3 h-3" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
          )}
          <span>Refetch All</span>
        </button>
      </div>
    </div>
  );
}
