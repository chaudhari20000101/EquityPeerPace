import { memo } from 'react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
} from '../../types/financial.ts';
import type { computePeerForwardValuation } from '../../utils/guidance.ts';
import {
  HEATMAP_LEGEND_STEPS,
  type PeerHeatmapScores,
} from '../../utils/peerMatrixHeatmap.ts';
import type { ThesisNotesMap } from '../../utils/researchThesis.ts';
import { PeerMatrixMetricRow } from './PeerMatrixMetricRow.tsx';

interface PeerMatrixMetricsTableProps {
  peers: CompanyPeerData[];
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  forwardValuationByTicker: Record<string, ReturnType<typeof computePeerForwardValuation>>;
  heatmapByTicker: Record<string, PeerHeatmapScores> | null;
  isHeatmapActive: boolean;
  focalTicker: string | null;
  isDark: boolean;
  thesisNotes: ThesisNotesMap;
  onFocusPeer: (ticker: string) => void;
  onOpenNotesForTicker: (ticker: string) => void;
}

export const PeerMatrixMetricsTable = memo(function PeerMatrixMetricsTable({
  peers,
  credibilityByTicker,
  forwardValuationByTicker,
  heatmapByTicker,
  isHeatmapActive,
  focalTicker,
  isDark,
  thesisNotes,
  onFocusPeer,
  onOpenNotesForTicker,
}: PeerMatrixMetricsTableProps) {
  return (
    <div
      className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden flex flex-col"
      data-heatmap-active={isHeatmapActive ? 'true' : 'false'}
    >
      <div className="overflow-x-auto screener-scroll flex-1">
        <table className="w-full text-xs border-collapse">
          <caption className="sr-only">
            Side-by-side valuation, growth, profitability, and guidance credibility comparison
          </caption>
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <th scope="col" className="py-3 pl-4 pr-2.5 text-left font-semibold whitespace-nowrap">
                Company
              </th>
              <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                Mkt Cap
              </th>
              <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                CMP (₹)
              </th>
              <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                P/E
              </th>
              <th
                scope="col"
                title="Trailing EV/EBITDA = (Market Cap + Borrowings) ÷ TTM EBITDA"
                className="py-3 px-2 text-right font-semibold whitespace-nowrap"
              >
                EV/EBITDA
              </th>
              <th
                scope="col"
                title="Forward P/E derived from management-guided FY+1E earnings"
                className="py-3 px-2 text-right font-semibold whitespace-nowrap"
              >
                Fwd P/E
              </th>
              <th
                scope="col"
                title="Forward EV/EBITDA derived from guided FY+1E EBITDA (non-bank peers)"
                className="py-3 px-2 text-right font-semibold whitespace-nowrap"
              >
                Fwd EV/EBITDA
              </th>
              <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                TTM Sales
              </th>
              <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                TTM OPM
              </th>
              <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                TTM PAT
              </th>
              <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                ROCE / ROE
              </th>
              <th scope="col" className="py-3 px-2 text-right font-semibold whitespace-nowrap">
                Guided Sales
              </th>
              <th scope="col" className="py-3 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                Credibility
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {peers.map((peer, idx) => (
              <PeerMatrixMetricRow
                key={peer.ticker}
                peer={peer}
                index={idx}
                credibility={credibilityByTicker[peer.ticker]}
                forwardValuation={forwardValuationByTicker[peer.ticker]}
                heatmap={heatmapByTicker?.[peer.ticker] ?? null}
                isFocal={focalTicker === peer.ticker}
                isDark={isDark}
                note={thesisNotes[peer.ticker]}
                onFocusPeer={onFocusPeer}
                onOpenNotesForTicker={onOpenNotesForTicker}
              />
            ))}
          </tbody>
        </table>
      </div>

      {isHeatmapActive && (
        <div
          data-testid="peer-matrix-heatmap-legend"
          className="px-4 py-2 bg-slate-50/90 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Percentile rank:
            </span>
            <div className="inline-flex items-center gap-1.5">
              {HEATMAP_LEGEND_STEPS.map((step) => (
                <span
                  key={step.tier}
                  title={`${step.shortLabel}: ${step.rangeLabel} percentile`}
                  className="inline-flex items-center gap-1"
                >
                  <span
                    className={`w-3 h-3 rounded-xs border ${step.swatchClassName}`}
                    aria-hidden="true"
                  />
                  <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400">
                    {step.shortLabel}
                  </span>
                </span>
              ))}
            </div>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            P/E &amp; EV/EBITDA multiples inverted (lower = greener) · CMP unshaded
          </span>
        </div>
      )}
    </div>
  );
});
