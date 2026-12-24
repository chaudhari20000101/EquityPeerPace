import { useMemo, useState } from 'react';
import type {
  CompanyPeerData,
  CrossPeerScorecardRow,
  ManagementGuidance,
} from '../types/financial.ts';
import { buildCrossPeerGuidanceScorecard } from '../utils/guidance.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import {
  CORE_METRICS,
  type MetricFilter,
  type ScorecardSortBy,
  type VerdictFilter,
} from './guidance/scorecardStyles.ts';
import { ScorecardFilterBar } from './guidance/ScorecardFilterBar.tsx';
import { ScorecardMatrixRow } from './guidance/ScorecardMatrixRow.tsx';

interface GuidanceScorecardMatrixProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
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
      <ScorecardFilterBar
        totalPeersCount={rawRows.length}
        basketStats={basketStats}
        metricFilter={metricFilter}
        verdictFilter={verdictFilter}
        sortBy={sortBy}
        onMetricFilterChange={setMetricFilter}
        onVerdictFilterChange={setVerdictFilter}
        onSortByChange={setSortBy}
      />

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
              className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-0 text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <caption className="sr-only">
              Cross-peer management guidance beat/miss scorecard with hit rates, drift, metric verdicts, and last 4 quarter status
            </caption>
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
              {filteredAndSortedRows.map((row: CrossPeerScorecardRow) => (
                <ScorecardMatrixRow
                  key={row.ticker}
                  row={row}
                  peerIdx={peerIndexByTicker[row.ticker] ?? 0}
                  isFocal={focalTicker === row.ticker}
                  isDark={isDark}
                  visibleMetrics={visibleMetrics}
                  onFocusPeer={onFocusPeer}
                  onOpenGuidanceTrail={onOpenGuidanceTrail}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
