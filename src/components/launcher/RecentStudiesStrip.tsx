import { memo } from 'react';
import { Clock, Play, Trash2, X } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import {
  formatRelativeStudyTime,
  type RecentStudyRecord,
} from '../../utils/recentStudies.ts';

interface RecentStudiesStripProps {
  studies: RecentStudyRecord[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  onOpenStudy: (study: RecentStudyRecord) => void;
  onRemoveStudy: (id: string) => void;
  onClearAll: () => void;
}

export const RecentStudiesStrip = memo(function RecentStudiesStrip({
  studies,
  cachedPeersByTicker,
  onOpenStudy,
  onRemoveStudy,
  onClearAll,
}: RecentStudiesStripProps) {
  if (studies.length === 0) return null;

  return (
    <section
      aria-labelledby="recent-studies-heading"
      data-testid="recent-studies-strip"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock
            className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0"
            aria-hidden="true"
          />
          <h2
            id="recent-studies-heading"
            className="font-display text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200"
          >
            Recent Studies
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
            ({studies.length})
          </span>
        </div>

        <button
          type="button"
          onClick={onClearAll}
          data-testid="recent-studies-clear-btn"
          className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          <Trash2 className="w-3 h-3" aria-hidden="true" />
          <span>Clear</span>
        </button>
      </div>

      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
        {studies.map((study, idx) => {
          const visibleTickers = study.tickers.slice(0, 4);
          const extraCount = study.tickers.length - visibleTickers.length;
          const cachedCount = study.tickers.filter((t) =>
            Boolean(cachedPeersByTicker[t]),
          ).length;

          return (
            <div
              key={study.id}
              data-testid={`recent-study-card-${idx}`}
              className="group relative min-w-[210px] max-w-[270px] shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-blue-400 dark:hover:border-blue-500 rounded-md p-2.5 flex flex-col justify-between gap-2 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {study.label || study.tickers.slice(0, 2).join(' vs ')}
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatRelativeStudyTime(study.openedAt)} · {cachedCount}/{study.tickers.length} cached
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveStudy(study.id)}
                  data-testid={`recent-study-remove-${idx}`}
                  aria-label={`Remove ${study.label || study.tickers.join(', ')} from recent studies`}
                  className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 sm:p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                {visibleTickers.map((t) => (
                  <span
                    key={t}
                    className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                  >
                    {t}
                  </span>
                ))}
                {extraCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    +{extraCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenStudy(study)}
                data-testid={`recent-study-open-${idx}`}
                className="w-full inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>Reopen Study</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
});
