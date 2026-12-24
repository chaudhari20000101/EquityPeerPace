import { memo, useMemo } from 'react';
import { History, Trash2 } from 'lucide-react';
import type { CompanyPeerData, GuidancePeriodEntry } from '../../types/financial.ts';
import {
  evaluateEntryPromiseVsDelivery,
  formatSpeakerAttribution,
  getGuidanceMetricLabel,
  getGuidanceSourceLabel,
  recomputeRevisionDirections,
} from '../../utils/guidance.ts';
import { formatPercent } from '../../utils/formatters.ts';
import {
  directionDisplay,
  formatActualVal,
  formatRangeVal,
  verdictDisplay,
} from './guidanceDisplay.ts';

export type GuidanceBasisFilter = 'all' | 'direct' | 'estimated';

interface GuidanceRangesTableTabProps {
  activePeer: CompanyPeerData;
  entries: GuidancePeriodEntry[];
  basisFilter: GuidanceBasisFilter;
  onBasisFilterChange: (next: GuidanceBasisFilter) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
  onDeleteGuidanceEntry: (ticker: string, entryId: string) => void;
}

export const GuidanceRangesTableTab = memo(function GuidanceRangesTableTab({
  activePeer,
  entries,
  basisFilter,
  onBasisFilterChange,
  onOpenGuidanceTrail,
  onDeleteGuidanceEntry,
}: GuidanceRangesTableTabProps) {
  const { directCount, estimatedCount, filteredEntries } = useMemo(() => {
    let direct = 0;
    let estimated = 0;
    for (const e of entries) {
      if ((e.guidanceBasis ?? 'direct') === 'estimated') estimated++;
      else direct++;
    }
    const filtered =
      basisFilter === 'all'
        ? entries
        : entries.filter((e) => (e.guidanceBasis ?? 'direct') === basisFilter);
    return { directCount: direct, estimatedCount: estimated, filteredEntries: filtered };
  }, [entries, basisFilter]);

  return (
    <div className="overflow-x-auto screener-scroll">
      {entries.length === 0 ? (
        <div className="px-5 py-8 text-center space-y-2">
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            No structured guidance ranges recorded for{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">
              {activePeer.ticker}
            </strong>{' '}
            yet. Click{' '}
            <strong className="text-slate-900 dark:text-slate-100">Search Guidance</strong> to scan
            recent earnings calls, quarterly/annual reports, investor presentations, and business
            updates, or click{' '}
            <strong className="text-slate-900 dark:text-slate-100">+ Add Range</strong> to record
            past 4Q &amp; forward up-to-3Y targets across 10 fundamental metrics.
          </p>
        </div>
      ) : (
        <>
          <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/40 dark:bg-slate-800/30">
            <div
              className="inline-flex items-center p-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
              role="group"
              aria-label="Filter ranges by guidance basis"
            >
              {(
                [
                  { key: 'all', label: `All (${entries.length})` },
                  { key: 'direct', label: `Direct (${directCount})` },
                  { key: 'estimated', label: `Estimated (${estimatedCount})` },
                ] as { key: GuidanceBasisFilter; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  data-testid={`basis-filter-${opt.key}`}
                  aria-pressed={basisFilter === opt.key}
                  onClick={() => onBasisFilterChange(opt.key)}
                  className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    basisFilter === opt.key
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400" aria-live="polite">
              Showing {filteredEntries.length} of {entries.length} recorded targets
            </span>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No {basisFilter} guidance ranges recorded for {activePeer.ticker}.
            </div>
          ) : (
            <table className="w-full text-xs border-collapse" data-testid="guidance-ranges-table">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th
                    scope="col"
                    className="py-2.5 pl-5 pr-3 text-left font-semibold whitespace-nowrap"
                  >
                    Period &amp; Basis
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                    Parameter
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-left font-semibold">
                    Phrasing &amp; Derivation
                  </th>
                  <th
                    scope="col"
                    className="py-2.5 px-3 text-right font-semibold whitespace-nowrap"
                  >
                    Low / Mid / High
                  </th>
                  <th
                    scope="col"
                    className="py-2.5 px-3 text-right font-semibold whitespace-nowrap"
                  >
                    Actual
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                    Verdict
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                    Revision &amp; Attribution
                  </th>
                  <th
                    scope="col"
                    className="py-2.5 pl-3 pr-5 text-right font-semibold whitespace-nowrap"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEntries.map((entry) => {
                  const evalRes = evaluateEntryPromiseVsDelivery(activePeer, entry, entries);
                  const vInfo = verdictDisplay(evalRes.verdict);
                  const orderedRevs = recomputeRevisionDirections(entry.revisions);
                  const latestRev = orderedRevs[orderedRevs.length - 1] ?? null;
                  const dInfo = directionDisplay(latestRev?.direction ?? 'initial', entry.metric);
                  const isEstimated = entry.guidanceBasis === 'estimated';
                  const speakerDisplay = latestRev
                    ? formatSpeakerAttribution(
                        latestRev.speaker,
                        latestRev.speakerName,
                        latestRev.speakerDesignation,
                      )
                    : null;

                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {entry.periodLabel}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                          {entry.isHistorical ? 'Historical' : 'Forward'} · {entry.frequency} ·{' '}
                          <span
                            className={
                              isEstimated
                                ? 'font-sans font-semibold text-amber-700 dark:text-amber-400'
                                : 'font-sans text-slate-500 dark:text-slate-400'
                            }
                          >
                            {isEstimated ? 'Estimated' : 'Direct'}
                          </span>
                          {' · '}
                          <span
                            className={
                              entry.origin === 'manual'
                                ? 'font-sans font-semibold text-emerald-700 dark:text-emerald-400'
                                : entry.origin === 'document'
                                  ? 'font-sans font-semibold text-blue-700 dark:text-blue-400'
                                  : 'font-sans text-slate-400 dark:text-slate-500'
                            }
                            title={
                              entry.origin === 'manual' || entry.origin === 'document'
                                ? 'Preserved automatically during AI guidance refetches'
                                : 'AI web-extracted entry (archived & refreshed on AI refetch)'
                            }
                          >
                            {entry.origin === 'manual'
                              ? 'Manual'
                              : entry.origin === 'document'
                                ? 'Doc'
                                : 'AI'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                        {getGuidanceMetricLabel(entry.metric)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-[260px]">
                        {entry.currentRange.rawPhrase ? (
                          <div className="italic">“{entry.currentRange.rawPhrase}”</div>
                        ) : (
                          <div className="text-slate-400 dark:text-slate-600">—</div>
                        )}
                        {entry.derivationBasis && (
                          <div
                            className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5 leading-snug line-clamp-2"
                            title={entry.derivationBasis}
                          >
                            Basis: {entry.derivationBasis}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-amber-800 dark:text-amber-400">
                          {formatRangeVal(entry.currentRange.low, entry.valueType)}
                        </span>
                        <span className="text-slate-400 dark:text-slate-600"> / </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {formatRangeVal(entry.currentRange.mid, entry.valueType)}
                        </span>
                        <span className="text-slate-400 dark:text-slate-600"> / </span>
                        <span className="text-emerald-800 dark:text-emerald-400">
                          {formatRangeVal(entry.currentRange.high, entry.valueType)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {evalRes.actual !== null ? formatActualVal(evalRes.actual, entry.metric) : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`font-semibold ${vInfo.className}`}>{vInfo.text}</span>
                        {evalRes.variancePct !== null && (
                          <span className="ml-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            ({formatPercent(evalRes.variancePct, 1, true)})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div>
                          <span className={`font-semibold ${dInfo.className}`}>{dInfo.text}</span>
                          {latestRev && (
                            <span className="ml-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              · {latestRev.asOfQuarter}
                              {orderedRevs.length > 1 ? ` (${orderedRevs.length})` : ''}
                            </span>
                          )}
                        </div>
                        {latestRev && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[210px]">
                            {speakerDisplay} · {getGuidanceSourceLabel(latestRev.sourceType)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            data-testid={`open-trail-${entry.periodLabel}`}
                            onClick={() => onOpenGuidanceTrail(activePeer.ticker, entry.id)}
                            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <History className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Trail</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteGuidanceEntry(activePeer.ticker, entry.id)}
                            aria-label={`Delete ${entry.periodLabel} ${entry.metric} guidance`}
                            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
});
