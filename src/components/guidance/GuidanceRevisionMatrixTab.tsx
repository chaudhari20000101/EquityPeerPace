import type { GuidancePeriodEntry } from '../../types/financial.ts';
import { getGuidanceMetricLabel, recomputeRevisionDirections } from '../../utils/guidance.ts';
import { directionDisplay, formatRangeVal } from './guidanceDisplay.ts';

interface GuidanceRevisionMatrixTabProps {
  ticker: string;
  entries: GuidancePeriodEntry[];
  revisionMatrixColumns: string[];
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
}

export function GuidanceRevisionMatrixTab({
  ticker,
  entries,
  revisionMatrixColumns,
  onOpenGuidanceTrail,
}: GuidanceRevisionMatrixTabProps) {
  return (
    <div className="overflow-x-auto screener-scroll">
      {entries.length === 0 || revisionMatrixColumns.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            Add a target period and append quarterly revisions via the{' '}
            <strong className="text-slate-900 dark:text-slate-100">Trail</strong> button to compare
            how management raised, reiterated, or cut the same future target across Q1 → Q2 → Q3 →
            Q4.
          </p>
        </div>
      ) : (
        <table className="w-full text-xs border-collapse" data-testid="guidance-revisions-matrix">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <th scope="col" className="py-2.5 pl-5 pr-3 text-left font-semibold whitespace-nowrap">
                Target Period &amp; Metric
              </th>
              {revisionMatrixColumns.map((qCol) => (
                <th
                  key={qCol}
                  scope="col"
                  className="py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap"
                >
                  {qCol}
                </th>
              ))}
              <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold whitespace-nowrap">
                Net Trail
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {entries.map((entry) => {
              const orderedRevs = recomputeRevisionDirections(entry.revisions);
              const byQuarter = new Map(orderedRevs.map((r) => [r.asOfQuarter, r]));
              const latestRev = orderedRevs[orderedRevs.length - 1] ?? null;
              const latestDir = directionDisplay(latestRev?.direction ?? 'initial', entry.metric);

              return (
                <tr
                  key={entry.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenGuidanceTrail(ticker, entry.id)}
                      className="inline-flex flex-col justify-center min-h-[36px] sm:min-h-0 text-left hover:text-blue-700 dark:hover:text-blue-400 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
                    >
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {entry.periodLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {getGuidanceMetricLabel(entry.metric)}
                        {entry.guidanceBasis === 'estimated' && (
                          <span className="text-amber-700 dark:text-amber-400 font-medium">
                            {' '}
                            · Estimated
                          </span>
                        )}
                      </div>
                    </button>
                  </td>
                  {revisionMatrixColumns.map((qCol) => {
                    const snap = byQuarter.get(qCol);
                    if (!snap) {
                      return (
                        <td
                          key={qCol}
                          className="py-2.5 px-3 text-right font-mono text-slate-300 dark:text-slate-700 whitespace-nowrap"
                        >
                          —
                        </td>
                      );
                    }
                    const dInfo = directionDisplay(snap.direction, entry.metric);
                    return (
                      <td
                        key={qCol}
                        className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap"
                      >
                        <div className="text-slate-900 dark:text-slate-100 font-medium">
                          {formatRangeVal(snap.low, entry.valueType)}–
                          {formatRangeVal(snap.high, entry.valueType)}
                        </div>
                        <div className={`text-[10px] font-sans font-semibold ${dInfo.className}`}>
                          {dInfo.text}
                        </div>
                      </td>
                    );
                  })}
                  <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenGuidanceTrail(ticker, entry.id)}
                      className={`inline-flex items-center min-h-[36px] sm:min-h-0 px-1.5 sm:px-0 text-xs font-semibold hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${latestDir.className}`}
                    >
                      {latestDir.text}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
