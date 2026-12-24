import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
} from 'lucide-react';
import type {
  GuidanceDriverReference,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
} from '../../types/financial.ts';
import {
  formatSpeakerAttribution,
  getGuidanceSourceLabel,
} from '../../utils/guidance.ts';
import { directionMeta, formatRangeValue } from './guidanceTrailHelpers.ts';

interface GuidanceTrailTimelineProps {
  entry: GuidancePeriodEntry;
  orderedRevs: GuidanceRevisionSnapshot[];
  linkedDrivers: GuidanceDriverReference[];
}

export function GuidanceTrailTimeline({
  entry,
  orderedRevs,
  linkedDrivers,
}: GuidanceTrailTimelineProps) {
  return (
    <>
      <ol className="space-y-2.5" data-testid="drawer-revision-list">
        {orderedRevs.map((rev, idx) => {
          const dMeta = directionMeta(rev.direction, entry.metric);
          const DirIcon =
            rev.direction === 'raised'
              ? ArrowUpRight
              : rev.direction === 'lowered'
                ? ArrowDownRight
                : ArrowRight;
          const revSpeakerText = formatSpeakerAttribution(
            rev.speaker,
            rev.speakerName,
            rev.speakerDesignation,
          );
          const revIsEstimated = rev.guidanceBasis === 'estimated';

          return (
            <li
              key={rev.id}
              className="border border-slate-200 dark:border-slate-800 rounded-md p-3.5 bg-white dark:bg-slate-900 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {rev.asOfQuarter}
                  </span>
                  <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {rev.reportedDate}
                  </span>
                  {revIsEstimated && (
                    <>
                      <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        Estimated
                      </span>
                    </>
                  )}
                </div>

                <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${dMeta.className}`}>
                  <DirIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {idx === 0 && rev.direction === 'initial' ? 'Initial' : dMeta.label}
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatRangeValue(rev.low, entry.valueType)} –{' '}
                  {formatRangeValue(rev.high, entry.valueType)}
                  <span className="text-slate-500 dark:text-slate-400 font-normal ml-1.5">
                    (Mid {formatRangeValue(rev.mid, entry.valueType)})
                  </span>
                </span>
                {rev.rawPhrase && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                    “{rev.rawPhrase}”
                  </span>
                )}
              </div>

              {rev.quote && (
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {rev.quote}
                </p>
              )}

              {rev.derivationBasis && (
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  <span className="font-semibold">Basis: </span>
                  {rev.derivationBasis}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {revSpeakerText}
                </span>
                <span aria-hidden="true">·</span>
                <span>{getGuidanceSourceLabel(rev.sourceType)}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[200px]">{rev.sourceTitle}</span>
                {rev.sourceUrl && (
                  <a
                    href={rev.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 text-blue-700 dark:text-blue-400 hover:underline ml-auto rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <span>Source</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          Linked Unit Drivers &amp; Attribution ({linkedDrivers.length})
        </h3>
        {linkedDrivers.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            No operational unit drivers are linked to this target yet. Add drivers (store
            additions, SSSG %, capex, asset turn, deal TCV, NIM %) in the Unit Drivers tab to
            document how this guidance was derived.
          </p>
        ) : (
          <div className="space-y-2">
            {linkedDrivers.map((drv) => (
              <div
                key={drv.id}
                className="border border-slate-200 dark:border-slate-800 rounded-md p-3 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
              >
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {drv.driverName}
                  </span>
                  <span className="font-mono font-semibold text-blue-800 dark:text-blue-400">
                    {drv.guidedRangeText}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {drv.derivationNote}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {formatSpeakerAttribution(
                      drv.speaker,
                      drv.speakerName,
                      drv.speakerDesignation,
                    )}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{getGuidanceSourceLabel(drv.sourceType)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{drv.sourceDate}</span>
                  {drv.sourceUrl && (
                    <a
                      href={drv.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 text-blue-700 dark:text-blue-400 hover:underline ml-auto rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <span>Filing</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
