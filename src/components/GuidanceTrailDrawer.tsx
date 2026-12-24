import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceDriverReference,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
} from '../types/financial.ts';
import {
  evaluateEntryPromiseVsDelivery,
  getGuidanceMetricLabel,
  recomputeRevisionDirections,
} from '../utils/guidance.ts';
import { formatPercent } from '../utils/formatters.ts';
import { GuidanceRevisionForm } from './guidance/GuidanceRevisionForm.tsx';
import { GuidanceTrailTimeline } from './guidance/GuidanceTrailTimeline.tsx';
import {
  formatAbsoluteByMetric,
  formatRangeValue,
  verdictMeta,
} from './guidance/guidanceTrailHelpers.ts';

interface GuidanceTrailDrawerProps {
  peer: CompanyPeerData;
  entry: GuidancePeriodEntry;
  allEntries: GuidancePeriodEntry[];
  linkedDrivers: GuidanceDriverReference[];
  onClose: () => void;
  onAppendRevision: (
    ticker: string,
    entryId: string,
    snapshot: Omit<GuidanceRevisionSnapshot, 'id' | 'direction'>,
  ) => void;
}

export function GuidanceTrailDrawer({
  peer,
  entry,
  allEntries,
  linkedDrivers,
  onClose,
  onAppendRevision,
}: GuidanceTrailDrawerProps) {
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const orderedRevs = recomputeRevisionDirections(entry.revisions);
  const evalResult = evaluateEntryPromiseVsDelivery(peer, entry, allEntries);
  const vMeta = verdictMeta(evalResult.verdict);
  const isEstimatedEntry = entry.guidanceBasis === 'estimated';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 dark:bg-slate-950/70"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guidance-trail-drawer-title"
        data-testid="guidance-trail-drawer"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50 dark:bg-slate-800/60">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-slate-600 dark:text-slate-400">
              <span className="font-bold text-slate-900 dark:text-slate-100">{peer.ticker}</span>
              <span aria-hidden="true">·</span>
              <span>{getGuidanceMetricLabel(entry.metric)}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-sans font-semibold ${vMeta.className}`}>{vMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="drawer-guidance-basis"
                className={`font-sans font-semibold ${
                  isEstimatedEntry
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {isEstimatedEntry ? 'Estimated / Derived' : 'Direct Guidance'}
              </span>
            </div>
            <h2
              id="guidance-trail-drawer-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5"
            >
              {entry.periodLabel} Guidance Revision Trail
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close revision trail panel"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Active Guidance Range & Promise vs. Delivery Summary */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-md p-4 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Current Active Guidance Range
              </span>
              {entry.currentRange.rawPhrase && (
                <span className="text-xs text-slate-500 dark:text-slate-400 italic truncate max-w-[230px]">
                  “{entry.currentRange.rawPhrase}”
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">Low</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatRangeValue(entry.currentRange.low, entry.valueType)}
                </div>
                {evalResult.resolvedRange && entry.valueType === 'growth_pct' && (
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {formatAbsoluteByMetric(evalResult.resolvedRange.low, entry.metric)}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] text-blue-700 dark:text-blue-400 font-medium">Mid</div>
                <div className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatRangeValue(entry.currentRange.mid, entry.valueType)}
                </div>
                {evalResult.resolvedRange && entry.valueType === 'growth_pct' && (
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {formatAbsoluteByMetric(evalResult.resolvedRange.mid, entry.metric)}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">High</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatRangeValue(entry.currentRange.high, entry.valueType)}
                </div>
                {evalResult.resolvedRange && entry.valueType === 'growth_pct' && (
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {formatAbsoluteByMetric(evalResult.resolvedRange.high, entry.metric)}
                  </div>
                )}
              </div>
            </div>

            {evalResult.actual !== null && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  Reported Screener Actual ({entry.periodLabel})
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatAbsoluteByMetric(evalResult.actual, entry.metric)}
                  {evalResult.variancePct !== null && (
                    <span className={`ml-2 font-medium ${vMeta.className}`}>
                      ({formatPercent(evalResult.variancePct, 1, true)} vs Mid)
                    </span>
                  )}
                </span>
              </div>
            )}

            {entry.derivationBasis && (
              <div
                data-testid="drawer-derivation-basis"
                className="pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-amber-900 dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/30 -mx-4 -mb-4 px-4 py-2.5 rounded-b-md"
              >
                <span className="font-semibold">Derivation Basis: </span>
                <span className="leading-relaxed">{entry.derivationBasis}</span>
              </div>
            )}
          </div>

          {/* Chronological Revision Trail */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Chronological Revision Trail ({orderedRevs.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Tracks raises, reiterations, or cuts to this exact {entry.periodLabel} target across calls
                </p>
              </div>
              <button
                type="button"
                data-testid="drawer-toggle-add-revision"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1 h-9 sm:h-8 px-2.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {showAddForm ? (
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{showAddForm ? 'Cancel' : 'Append Revision'}</span>
              </button>
            </div>

            {showAddForm && (
              <GuidanceRevisionForm
                ticker={peer.ticker}
                entry={entry}
                onCancel={() => setShowAddForm(false)}
                onAppendRevision={onAppendRevision}
              />
            )}

            <GuidanceTrailTimeline
              entry={entry}
              orderedRevs={orderedRevs}
              linkedDrivers={linkedDrivers}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
