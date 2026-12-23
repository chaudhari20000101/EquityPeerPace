import type { ChartPaneConfig, CustomFormulaMetric } from '../../types/financial.ts';
import { getMetricDefinition } from '../../utils/valuation.ts';

interface PaneJumpStripProps {
  panes: ChartPaneConfig[];
  customMetrics: CustomFormulaMetric[];
  showEpsCagrJump?: boolean;
  showFundamentalCagrJump?: boolean;
  showShareholdingJump?: boolean;
  showCapitalReturnJump?: boolean;
}

export function PaneJumpStrip({
  panes,
  customMetrics,
  showEpsCagrJump = false,
  showFundamentalCagrJump = false,
  showShareholdingJump = false,
  showCapitalReturnJump = false,
}: PaneJumpStripProps) {
  if (
    panes.length <= 3 &&
    !showEpsCagrJump &&
    !showFundamentalCagrJump &&
    !showShareholdingJump &&
    !showCapitalReturnJump
  ) {
    return null;
  }

  return (
    <nav
      data-testid="pane-jump-strip"
      aria-label="Jump to chart pane"
      className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
    >
      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 mr-1">
        Panes ({panes.length}):
      </span>
      {panes.map((pane, idx) => {
        const def = getMetricDefinition(pane.metric, customMetrics);
        return (
          <button
            key={`jump-${pane.id}`}
            type="button"
            onClick={() => {
              const el = document.getElementById(`chart-pane-${pane.id}`);
              el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:text-blue-800 dark:hover:text-blue-300 hover:bg-blue-50/50 dark:hover:bg-blue-950/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="font-mono text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              {String(idx + 1).padStart(2, '0')}
            </span>
            <span>{def.shortLabel}</span>
          </button>
        );
      })}
      {showEpsCagrJump && (
        <button
          type="button"
          data-testid="jump-eps-cagr-btn"
          onClick={() => {
            const el = document.getElementById('chart-pane-eps-cagr');
            el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-[11px] font-medium text-blue-800 dark:text-blue-200 bg-blue-50/60 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 hover:border-blue-500 hover:bg-blue-100/70 dark:hover:bg-blue-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="font-mono text-[10px] font-semibold text-blue-600 dark:text-blue-400">
            CAGR
          </span>
          <span>EPS CAGR (3Y/5Y)</span>
        </button>
      )}
      {showFundamentalCagrJump && (
        <button
          type="button"
          data-testid="jump-rev-pat-cagr-btn"
          onClick={() => {
            const el = document.getElementById('chart-pane-rev-pat-cagr');
            el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-[11px] font-medium text-violet-800 dark:text-violet-200 bg-violet-50/60 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 hover:border-violet-500 hover:bg-violet-100/70 dark:hover:bg-violet-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="font-mono text-[10px] font-semibold text-violet-600 dark:text-violet-400">
            CAGR
          </span>
          <span>Rev / PAT (3Y/5Y)</span>
        </button>
      )}
      {showShareholdingJump && (
        <button
          type="button"
          data-testid="jump-shareholding-btn"
          onClick={() => {
            const el = document.getElementById('chart-pane-shareholding');
            el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 hover:border-emerald-500 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
            SHP
          </span>
          <span>Shareholding</span>
        </button>
      )}
      {showCapitalReturnJump && (
        <button
          type="button"
          data-testid="jump-capital-return-btn"
          onClick={() => {
            const el = document.getElementById('chart-pane-capital-return');
            el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-[11px] font-medium text-sky-800 dark:text-sky-200 bg-sky-50/60 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 hover:border-sky-500 hover:bg-sky-100/70 dark:hover:bg-sky-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="font-mono text-[10px] font-semibold text-sky-700 dark:text-sky-400">
            RET
          </span>
          <span>ROE / ROCE</span>
        </button>
      )}
    </nav>
  );
}
