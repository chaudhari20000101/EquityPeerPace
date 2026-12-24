import { ArrowDownUp, CheckCircle2 } from 'lucide-react';
import {
  METRIC_FILTER_OPTIONS,
  VERDICT_FILTER_OPTIONS,
  type MetricFilter,
  type ScorecardSortBy,
  type VerdictFilter,
} from './scorecardStyles.ts';

interface ScorecardFilterBarProps {
  totalPeersCount: number;
  basketStats: {
    evaluatedPeerCount: number;
    avgHitRate: number | null;
    totalEval: number;
    totalHits: number;
    conservativeCount: number;
  };
  metricFilter: MetricFilter;
  verdictFilter: VerdictFilter;
  sortBy: ScorecardSortBy;
  onMetricFilterChange: (value: MetricFilter) => void;
  onVerdictFilterChange: (value: VerdictFilter) => void;
  onSortByChange: (value: ScorecardSortBy) => void;
}

export function ScorecardFilterBar({
  totalPeersCount,
  basketStats,
  metricFilter,
  verdictFilter,
  sortBy,
  onMetricFilterChange,
  onVerdictFilterChange,
  onSortByChange,
}: ScorecardFilterBarProps) {
  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>Cross-Peer Beat / Miss Scorecard</span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
          <span>
            Evaluated:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {basketStats.evaluatedPeerCount}/{totalPeersCount} peers
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Basket Hit Rate:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {basketStats.avgHitRate !== null ? `${basketStats.avgHitRate}%` : '—'}
            </strong>
            {basketStats.totalEval > 0 && ` (${basketStats.totalHits}/${basketStats.totalEval})`}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Conservative:{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {basketStats.conservativeCount}
            </strong>
          </span>
        </div>
      </div>

      {/* Interactive Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 overflow-x-auto max-w-full"
          role="group"
          aria-label="Filter scorecard by metric"
        >
          {METRIC_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={metricFilter === opt.key}
              data-testid={`scorecard-metric-filter-${opt.key}`}
              onClick={() => onMetricFilterChange(opt.key)}
              className={`min-h-[36px] sm:min-h-0 px-2 py-1.5 sm:py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                metricFilter === opt.key
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 overflow-x-auto max-w-full"
          role="group"
          aria-label="Filter scorecard by delivery verdict"
        >
          {VERDICT_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              aria-pressed={verdictFilter === opt.key}
              data-testid={`scorecard-verdict-filter-${opt.key}`}
              onClick={() => onVerdictFilterChange(opt.key)}
              className={`min-h-[36px] sm:min-h-0 px-2 py-1.5 sm:py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                verdictFilter === opt.key
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
          <ArrowDownUp className="w-3 h-3" aria-hidden="true" />
          <select
            aria-label="Sort guidance scorecard"
            data-testid="scorecard-sort-select"
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as ScorecardSortBy)}
            className="h-9 sm:h-7 px-2 text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
          >
            <option value="hit_rate">Sort: Hit Rate</option>
            <option value="evaluated">Sort: Evaluated Count</option>
            <option value="avg_drift">Sort: Avg Drift %</option>
            <option value="ticker">Sort: Ticker (A–Z)</option>
          </select>
        </label>
      </div>
    </div>
  );
}
