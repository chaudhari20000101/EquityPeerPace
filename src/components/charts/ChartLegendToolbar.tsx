import { Activity, Eye, EyeOff, Flag, Focus } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import { getPeerColor } from '../../utils/formatters.ts';

interface ChartLegendToolbarProps {
  peers: CompanyPeerData[];
  isDark: boolean;
  activeSoloTicker: string | null;
  hiddenTickers: Set<string>;
  hasAnyValuationPane: boolean;
  showValuationBands: boolean;
  effectiveFairComparison: boolean;
  showEvents: boolean;
  hasAnyGuidanceEntries: boolean;
  visibleGuidedPeers: Array<{ peer: CompanyPeerData; peerIdx: number }>;
  showGuidanceOverlay: boolean;
  onTogglePeerVisibility: (ticker: string) => void;
  onToggleValuationBands: () => void;
  onToggleEvents: () => void;
  onToggleGuidanceOverlay: () => void;
  onSelectSolo: (ticker: string | null) => void;
}

export function ChartLegendToolbar({
  peers,
  isDark,
  activeSoloTicker,
  hiddenTickers,
  hasAnyValuationPane,
  showValuationBands,
  effectiveFairComparison,
  showEvents,
  hasAnyGuidanceEntries,
  visibleGuidedPeers,
  showGuidanceOverlay,
  onTogglePeerVisibility,
  onToggleValuationBands,
  onToggleEvents,
  onToggleGuidanceOverlay,
  onSelectSolo,
}: ChartLegendToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
        {activeSoloTicker ? 'Solo Stock:' : 'Toggle Series:'}
      </span>
      {peers.map((peer, idx) => {
        const isHidden = activeSoloTicker
          ? peer.ticker !== activeSoloTicker
          : hiddenTickers.has(peer.ticker);
        const color = getPeerColor(idx, isDark);
        return (
          <button
            key={peer.ticker}
            type="button"
            onClick={() => onTogglePeerVisibility(peer.ticker)}
            aria-pressed={!isHidden}
            title={
              activeSoloTicker
                ? peer.ticker === activeSoloTicker
                  ? `${peer.ticker} isolated in Solo view`
                  : `Switch Solo view to ${peer.ticker}`
                : `Toggle ${peer.ticker} visibility on charts`
            }
            className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 text-xs font-medium transition-all duration-200 ease-out active:scale-[0.96] motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded px-2 sm:px-1.5 py-1.5 sm:py-0.5 whitespace-nowrap shrink-0 origin-center ${
              isHidden
                ? 'opacity-35 scale-[0.96] line-through text-slate-500 dark:text-slate-500'
                : 'opacity-100 scale-100 text-slate-900 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
            }`}
          >
            <span
              className={`w-3 h-0.5 rounded-xs shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${
                isHidden ? 'scale-x-75 opacity-60' : 'scale-x-100 opacity-100'
              }`}
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
            <span className="font-mono font-semibold">{peer.ticker}</span>
          </button>
        );
      })}

      <div className="sm:ml-auto flex flex-wrap items-center gap-2.5 shrink-0">
        {hasAnyValuationPane && (
          <button
            type="button"
            data-testid="toggle-valuation-bands-btn"
            aria-pressed={showValuationBands && !effectiveFairComparison}
            disabled={effectiveFairComparison}
            onClick={onToggleValuationBands}
            title={
              effectiveFairComparison
                ? 'Disable Fair Comparison % mode to overlay Median and ±1 SD valuation bands'
                : 'Show or hide historical Median and ±1 SD valuation bands for the focal/sole peer'
            }
            className={`inline-flex items-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-semibold rounded-md border transition-all duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              showValuationBands && !effectiveFairComparison
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 dark:border-amber-600 text-amber-900 dark:text-amber-200'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bands: {showValuationBands && !effectiveFairComparison ? 'On' : 'Off'}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="toggle-chart-events-btn"
          aria-pressed={showEvents}
          onClick={onToggleEvents}
          title="Show or hide inline earnings release & guidance revision event markers on all chart panes"
          className={`inline-flex items-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-semibold rounded-md border transition-all duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            showEvents
              ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-600 text-indigo-800 dark:text-indigo-200'
              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
        >
          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Events: {showEvents ? 'On' : 'Off'}</span>
        </button>

        {hasAnyGuidanceEntries && (
          <button
            type="button"
            data-testid="toggle-guidance-overlay"
            aria-pressed={showGuidanceOverlay}
            onClick={onToggleGuidanceOverlay}
            title={`Show or hide Low/Mid/High guidance lines for ${visibleGuidedPeers
              .map(({ peer }) => peer.ticker)
              .join(', ')} on fundamental chart panes`}
            className={`inline-flex items-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-semibold rounded-md border transition-all duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              showGuidanceOverlay
                ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 dark:border-blue-500 text-blue-900 dark:text-blue-200'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            {showGuidanceOverlay ? (
              <Eye className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            )}
            <span>
              Guidance (
              {visibleGuidedPeers.length === 1
                ? visibleGuidedPeers[0].peer.ticker
                : `${visibleGuidedPeers.length} peers`}
              ): {showGuidanceOverlay ? 'On' : 'Off'}
            </span>
          </button>
        )}

        {peers.length > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="solo-peer-select"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
            >
              <Focus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>Solo:</span>
            </label>
            <select
              id="solo-peer-select"
              data-testid="solo-select"
              aria-label="Solo stock view"
              value={activeSoloTicker ?? ''}
              onChange={(e) => onSelectSolo(e.target.value || null)}
              className={`h-9 sm:h-8 pl-2.5 pr-7 text-xs font-mono font-semibold rounded-md border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap ${
                activeSoloTicker
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 dark:border-blue-500 text-blue-900 dark:text-blue-200'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <option value="">All Peers</option>
              {peers.map((peer) => (
                <option key={peer.ticker} value={peer.ticker}>
                  {peer.ticker}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
