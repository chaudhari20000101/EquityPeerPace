import { useMemo, useState } from 'react';
import { ArrowDownUp, CheckCircle2 } from 'lucide-react';
import type {
  CompanyPeerData,
  CrossPeerScorecardRow,
  HeatmapQuarterStatus,
  ManagementGuidance,
  ManagementStyle,
  ReliabilityTier,
} from '../types/financial.ts';
import { buildCrossPeerGuidanceScorecard } from '../utils/guidance.ts';
import { formatPercent, getPeerColor } from '../utils/formatters.ts';
import { useTheme } from '../context/ThemeContext.tsx';

type CoreScorecardMetric = 'sales' | 'opm' | 'ebitda' | 'net_profit' | 'eps';
type MetricFilter = 'all' | CoreScorecardMetric;
type VerdictFilter = 'all' | 'has_misses' | 'full_hit' | 'conservative';
type ScorecardSortBy = 'hit_rate' | 'evaluated' | 'avg_drift' | 'ticker';

interface GuidanceScorecardMatrixProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
}

const CORE_METRICS: { key: CoreScorecardMetric; label: string }[] = [
  { key: 'sales', label: 'Sales' },
  { key: 'opm', label: 'OPM %' },
  { key: 'ebitda', label: 'EBITDA' },
  { key: 'net_profit', label: 'PAT' },
  { key: 'eps', label: 'EPS' },
];

const METRIC_FILTER_OPTIONS: { key: MetricFilter; label: string }[] = [
  { key: 'all', label: 'All Metrics' },
  ...CORE_METRICS,
];

const VERDICT_FILTER_OPTIONS: { key: VerdictFilter; label: string }[] = [
  { key: 'all', label: 'All Peers' },
  { key: 'full_hit', label: '100% Hit' },
  { key: 'conservative', label: 'Conservative' },
  { key: 'has_misses', label: 'Has Misses' },
];

function tierBadgeClass(tier: ReliabilityTier): string {
  switch (tier) {
    case 'High':
      return 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/80';
    case 'Moderate':
      return 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80';
    case 'Low':
      return 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800/80';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700';
  }
}

function styleTextClass(style: ManagementStyle): string {
  switch (style) {
    case 'Conservative':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Accurate':
      return 'text-blue-700 dark:text-blue-400';
    case 'Aggressive':
      return 'text-red-700 dark:text-red-400';
    case 'Mixed':
      return 'text-amber-700 dark:text-amber-400';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
}

function quarterBoxStyle(status: HeatmapQuarterStatus): {
  shortText: string;
  label: string;
  className: string;
} {
  switch (status) {
    case 'beat':
      return {
        shortText: 'Beat',
        label: 'Beat Range',
        className:
          'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
      };
    case 'in_range':
      return {
        shortText: 'In',
        label: 'In Range',
        className:
          'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800',
      };
    case 'mixed':
      return {
        shortText: 'Mix',
        label: 'Mixed',
        className:
          'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
      };
    case 'missed':
      return {
        shortText: 'Miss',
        label: 'Missed',
        className:
          'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-300 dark:border-red-800',
      };
    case 'pending':
      return {
        shortText: 'Pend',
        label: 'Pending',
        className:
          'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700',
      };
    default:
      return {
        shortText: '—',
        label: 'Not Guided',
        className:
          'bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800',
      };
  }
}

export function GuidanceScorecardMatrix({
  peers,
  guidanceByTicker,
  focalTicker,
  onFocusPeer,
  onOpenGuidanceTrail,
}: GuidanceScorecardMatrixProps) {
  const { isDark } = useTheme();
  const [metricFilter, setMetricFilter] = useState<MetricFilter>('all');
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('all');
  const [sortBy, setSortBy] = useState<ScorecardSortBy>('hit_rate');

  const peerIndexByTicker = useMemo(() => {
    const map: Record<string, number> = {};
    peers.forEach((p, idx) => {
      map[p.ticker] = idx;
    });
    return map;
  }, [peers]);

  const rawRows = useMemo(
    () => buildCrossPeerGuidanceScorecard(peers, guidanceByTicker),
    [peers, guidanceByTicker],
  );

  const visibleMetrics = useMemo(
    () =>
      metricFilter === 'all'
        ? CORE_METRICS
        : CORE_METRICS.filter((m) => m.key === metricFilter),
    [metricFilter],
  );

  const filteredAndSortedRows = useMemo(() => {
    const filtered = rawRows.filter((row) => {
      if (metricFilter !== 'all') {
        const cell = row.metricVerdicts[metricFilter];
        if (!cell) return false;
        if (verdictFilter === 'has_misses' && cell.missed === 0) return false;
        if (verdictFilter === 'full_hit' && (cell.evaluated === 0 || cell.missed > 0)) return false;
      } else {
        if (verdictFilter === 'has_misses' && row.missedCount === 0) return false;
        if (verdictFilter === 'full_hit' && (row.evaluatedCount === 0 || row.missedCount > 0)) {
          return false;
        }
      }
      if (verdictFilter === 'conservative' && row.managementStyle !== 'Conservative') {
        return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === 'ticker') {
        return a.ticker.localeCompare(b.ticker);
      }
      if (sortBy === 'evaluated') {
        const diff = b.evaluatedCount - a.evaluatedCount;
        if (diff !== 0) return diff;
      } else if (sortBy === 'avg_drift') {
        const av = a.avgDriftPct ?? -Infinity;
        const bv = b.avgDriftPct ?? -Infinity;
        if (bv !== av) return bv - av;
      } else {
        // Default: hit_rate descending, then evaluatedCount descending
        const ah = a.hitRatePct ?? -1;
        const bh = b.hitRatePct ?? -1;
        if (bh !== ah) return bh - ah;
        const evalDiff = b.evaluatedCount - a.evaluatedCount;
        if (evalDiff !== 0) return evalDiff;
      }
      return a.ticker.localeCompare(b.ticker);
    });

    return sorted;
  }, [rawRows, metricFilter, verdictFilter, sortBy]);

  const basketStats = useMemo(() => {
    const evaluatedPeers = rawRows.filter((r) => r.evaluatedCount > 0);
    const avgHitRate =
      evaluatedPeers.length > 0
        ? Math.round(
            evaluatedPeers.reduce((sum, r) => sum + (r.hitRatePct ?? 0), 0) /
              evaluatedPeers.length,
          )
        : null;
    const totalEval = rawRows.reduce((s, r) => s + r.evaluatedCount, 0);
    const totalHits = rawRows.reduce((s, r) => s + r.beatCount + r.inRangeCount, 0);
    const conservativeCount = rawRows.filter((r) => r.managementStyle === 'Conservative').length;
    return { evaluatedPeerCount: evaluatedPeers.length, avgHitRate, totalEval, totalHits, conservativeCount };
  }, [rawRows]);

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
      data-testid="guidance-scorecard-matrix"
    >
      {/* Scorecard Filter & Summary Strip */}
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
                {basketStats.evaluatedPeerCount}/{rawRows.length} peers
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
            className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 overflow-x-auto"
            role="group"
            aria-label="Filter scorecard by metric"
          >
            {METRIC_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                data-testid={`scorecard-metric-filter-${opt.key}`}
                onClick={() => setMetricFilter(opt.key)}
                className={`px-2 py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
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
            className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5"
            role="group"
            aria-label="Filter scorecard by delivery verdict"
          >
            {VERDICT_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                data-testid={`scorecard-verdict-filter-${opt.key}`}
                onClick={() => setVerdictFilter(opt.key)}
                className={`px-2 py-1 text-[11px] font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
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
              onChange={(e) => setSortBy(e.target.value as ScorecardSortBy)}
              className="h-7 px-2 text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
            >
              <option value="hit_rate">Sort: Hit Rate</option>
              <option value="evaluated">Sort: Evaluated Count</option>
              <option value="avg_drift">Sort: Avg Drift %</option>
              <option value="ticker">Sort: Ticker (A–Z)</option>
            </select>
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto screener-scroll">
        {filteredAndSortedRows.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No peers match the current metric and verdict filters.{' '}
            <button
              type="button"
              onClick={() => {
                setMetricFilter('all');
                setVerdictFilter('all');
              }}
              className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <th scope="col" className="py-2.5 pl-4 pr-2.5 text-left font-semibold whitespace-nowrap">
                  Peer
                </th>
                <th scope="col" className="py-2.5 px-2 text-center font-semibold whitespace-nowrap">
                  Tier
                </th>
                <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                  Hit Rate
                </th>
                <th
                  scope="col"
                  title="Beat / In-Range / Missed count across evaluated periods"
                  className="py-2.5 px-2 text-center font-semibold whitespace-nowrap"
                >
                  B / In / M
                </th>
                <th
                  scope="col"
                  title="Average percentage surprise relative to guided midpoint"
                  className="py-2.5 px-2 text-right font-semibold whitespace-nowrap"
                >
                  Avg Drift
                </th>
                <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                  Style
                </th>
                {visibleMetrics.map((m) => (
                  <th
                    key={m.key}
                    scope="col"
                    className="py-2.5 px-2 text-center font-semibold whitespace-nowrap"
                  >
                    {m.label}
                  </th>
                ))}
                <th scope="col" className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                  Last 4Q Strip
                </th>
                <th scope="col" className="py-2.5 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                  Fwd Sales &amp; Rev
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredAndSortedRows.map((row: CrossPeerScorecardRow) => {
                const peerIdx = peerIndexByTicker[row.ticker] ?? 0;
                const isFocal = focalTicker === row.ticker;
                const hitCount = row.beatCount + row.inRangeCount;

                let fwdSalesText = '—';
                if (row.latestSalesRange) {
                  const { low, mid, high } = row.latestSalesRange;
                  fwdSalesText =
                    Math.abs(high - low) > 0.05
                      ? `${formatPercent(low, 1, true)}–${formatPercent(high, 1, true)}`
                      : formatPercent(mid, 1, true);
                }

                const revSymbol =
                  row.netRevisionTrend === 'raised'
                    ? '↑'
                    : row.netRevisionTrend === 'lowered'
                      ? '↓'
                      : row.netRevisionTrend === 'steady'
                        ? '→'
                        : '';
                const revColor =
                  row.netRevisionTrend === 'raised'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : row.netRevisionTrend === 'lowered'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400';

                return (
                  <tr
                    key={row.ticker}
                    data-testid={`scorecard-row-${row.ticker}`}
                    className={`transition-colors ${
                      isFocal
                        ? 'bg-blue-50/50 dark:bg-blue-950/35'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td
                      className={`py-2.5 pl-4 pr-2.5 whitespace-nowrap ${
                        isFocal ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onFocusPeer(row.ticker)}
                        className="inline-flex items-center gap-2 text-left cursor-pointer focus-visible:outline-none focus-visible:underline"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: getPeerColor(peerIdx, isDark) }}
                          aria-hidden="true"
                        />
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {row.ticker}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 truncate max-w-[110px]">
                          {row.companyName}
                        </span>
                      </button>
                    </td>

                    <td className="py-2.5 px-2 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded border ${tierBadgeClass(
                          row.reliabilityTier,
                        )}`}
                      >
                        {row.reliabilityTier}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.hitRatePct !== null ? (
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.hitRatePct}%
                          <span className="ml-1 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                            ({hitCount}/{row.evaluatedCount})
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-2 text-center font-mono tabular-nums whitespace-nowrap">
                      {row.evaluatedCount > 0 ? (
                        <span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            {row.beatCount}
                          </span>
                          <span className="text-slate-400 mx-0.5">/</span>
                          <span className="text-blue-700 dark:text-blue-400 font-semibold">
                            {row.inRangeCount}
                          </span>
                          <span className="text-slate-400 mx-0.5">/</span>
                          <span className="text-red-700 dark:text-red-400 font-semibold">
                            {row.missedCount}
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.avgDriftPct !== null ? (
                        <span
                          className={`font-semibold ${
                            row.avgDriftPct > 0.5
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : row.avgDriftPct < -0.5
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {formatPercent(row.avgDriftPct, 1, true)}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>

                    <td className={`py-2.5 px-2 text-left font-semibold whitespace-nowrap ${styleTextClass(row.managementStyle)}`}>
                      {row.managementStyle}
                    </td>

                    {visibleMetrics.map((m) => {
                      const cell = row.metricVerdicts[m.key];
                      if (!cell || cell.evaluated === 0) {
                        return (
                          <td
                            key={m.key}
                            className="py-2.5 px-2 text-center font-mono text-slate-400 dark:text-slate-600 whitespace-nowrap"
                          >
                            {cell?.latestEntryId ? (
                              <button
                                type="button"
                                onClick={() => onOpenGuidanceTrail(row.ticker, cell.latestEntryId!)}
                                title={`View forward ${m.label} guidance (${cell.latestPeriodLabel ?? ''})`}
                                className="text-[10px] font-sans text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                              >
                                Fwd
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        );
                      }

                      const cellColor =
                        cell.missed === 0
                          ? cell.latestVerdict === 'beat'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                          : cell.hits === 0
                            ? 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
                            : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';

                      return (
                        <td key={m.key} className="py-2.5 px-2 text-center whitespace-nowrap">
                          <button
                            type="button"
                            disabled={!cell.latestEntryId}
                            onClick={() => {
                              if (cell.latestEntryId) {
                                onOpenGuidanceTrail(row.ticker, cell.latestEntryId);
                              }
                            }}
                            title={`${row.ticker} ${m.label}: ${cell.hits}/${cell.evaluated} met or beat (click for trail)`}
                            className={`inline-block px-1.5 py-0.5 font-mono tabular-nums text-[10.5px] font-semibold rounded border transition-opacity hover:opacity-85 cursor-pointer disabled:cursor-default ${cellColor}`}
                          >
                            {cell.hits}/{cell.evaluated}
                          </button>
                        </td>
                      );
                    })}

                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {row.quarterVerdicts.map((q) => {
                          const st = quarterBoxStyle(q.status);
                          return (
                            <button
                              key={q.quarterLabel}
                              type="button"
                              onClick={() => {
                                if (q.primaryEntryId) {
                                  onOpenGuidanceTrail(row.ticker, q.primaryEntryId);
                                } else {
                                  onFocusPeer(row.ticker);
                                }
                              }}
                              title={`${row.ticker} ${q.quarterLabel}: ${st.label}${
                                q.evaluated > 0 ? ` (${q.hits}/${q.evaluated})` : ''
                              }`}
                              className={`px-1.5 py-0.5 rounded border text-[10px] leading-tight font-mono cursor-pointer hover:opacity-85 ${st.className}`}
                            >
                              <span className="opacity-75 mr-0.5">{q.shortLabel.split(' ')[0]}</span>
                              <span className="font-semibold">{st.shortText}</span>
                            </button>
                          );
                        })}
                      </div>
                    </td>

                    <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-slate-900 dark:text-slate-100">{fwdSalesText}</span>
                      {revSymbol && (
                        <span className={`ml-1 font-bold ${revColor}`}>{revSymbol}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
