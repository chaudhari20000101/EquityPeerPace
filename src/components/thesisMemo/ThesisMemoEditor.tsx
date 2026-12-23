import { memo } from 'react';
import { FileText, Loader2, Trash2 } from 'lucide-react';
import type { CompanyPeerData, GuidanceCredibilitySummary } from '../../types/financial.ts';
import { formatCurrencyInr, formatPercent } from '../../utils/formatters.ts';
import type { computePeerScenarioRow } from '../../utils/valuationScenarios.ts';
import {
  computePriceDistancePct,
  CONVICTION_OPTIONS,
  hasThesisContent,
  STANCE_OPTIONS,
  type ConvictionLevel,
  type ResearchStance,
  type StockThesisNote,
} from '../../utils/researchThesis.ts';

interface ThesisMemoEditorProps {
  selectedPeer: CompanyPeerData;
  selectedNote: StockThesisNote;
  selectedScenario: ReturnType<typeof computePeerScenarioRow> | null;
  selectedCred: GuidanceCredibilitySummary | null;
  confirmClearTicker: string | null;
  exportingPdfTicker: string | null;
  onUpdateNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearNote: (ticker: string) => void;
  onSetConfirmClearTicker: (ticker: string | null) => void;
  onDownloadMemoPdf: (peer: CompanyPeerData) => void;
}

export const ThesisMemoEditor = memo(function ThesisMemoEditor({
  selectedPeer,
  selectedNote,
  selectedScenario,
  selectedCred,
  confirmClearTicker,
  exportingPdfTicker,
  onUpdateNote,
  onClearNote,
  onSetConfirmClearTicker,
  onDownloadMemoPdf,
}: ThesisMemoEditorProps) {
  const selectedCmp = selectedPeer.latestPrice ?? selectedPeer.screener.topRatios.currentPrice;
  const selectedBuyDist = computePriceDistancePct(selectedNote.targetBuyPrice, selectedCmp);
  const selectedExitDist = computePriceDistancePct(selectedNote.targetExitPrice, selectedCmp);

  return (
    <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-display font-bold text-slate-900 dark:text-slate-100">
            {selectedPeer.ticker} · Research Memo
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {selectedPeer.companyName} · CMP {formatCurrencyInr(selectedCmp, 1)}
            {selectedCred?.hitRatePct != null
              ? ` · Guidance Hit Rate ${selectedCred.hitRatePct}%`
              : ''}
            {selectedNote.updatedAt ? ` · Updated ${selectedNote.updatedAt.slice(0, 10)}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {hasThesisContent(selectedNote) &&
            (confirmClearTicker === selectedPeer.ticker ? (
              <div className="inline-flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded px-1.5 h-7">
                <span className="text-[10px] font-semibold text-red-700 dark:text-red-300">
                  Clear?
                </span>
                <button
                  type="button"
                  data-testid="confirm-clear-thesis-btn"
                  onClick={() => {
                    onClearNote(selectedPeer.ticker);
                    onSetConfirmClearTicker(null);
                  }}
                  className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => onSetConfirmClearTicker(null)}
                  className="px-1 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="clear-thesis-btn"
                aria-label={`Clear thesis note for ${selectedPeer.ticker}`}
                onClick={() => onSetConfirmClearTicker(selectedPeer.ticker)}
                title={`Clear thesis note for ${selectedPeer.ticker}`}
                className="inline-flex items-center gap-1 h-7 px-2 text-xs font-medium text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            ))}
          <button
            type="button"
            data-testid="export-memo-pdf-btn"
            disabled={exportingPdfTicker === selectedPeer.ticker}
            onClick={() => onDownloadMemoPdf(selectedPeer)}
            className="inline-flex items-center gap-1.5 h-7 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-70 rounded cursor-pointer whitespace-nowrap"
          >
            {exportingPdfTicker === selectedPeer.ticker ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Export Memo PDF</span>
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3.5">
        {selectedScenario && (
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            <span className="font-sans font-semibold text-slate-600 dark:text-slate-300">
              P/E Scenarios ({selectedScenario.horizonLabel}):
            </span>
            <button
              type="button"
              title="Use Bear price as Buy Zone target"
              onClick={() =>
                onUpdateNote(selectedPeer.ticker, {
                  targetBuyPrice: Math.round(selectedScenario.bear.impliedPrice),
                })
              }
              className="text-red-700 dark:text-red-400 hover:underline cursor-pointer"
            >
              Bear ₹{selectedScenario.bear.impliedPrice}
            </button>
            <button
              type="button"
              title="Use Base price as Exit Target"
              onClick={() =>
                onUpdateNote(selectedPeer.ticker, {
                  targetExitPrice: Math.round(selectedScenario.base.impliedPrice),
                })
              }
              className="font-bold text-slate-900 dark:text-slate-100 hover:underline cursor-pointer"
            >
              Base ₹{selectedScenario.base.impliedPrice}
            </button>
            <button
              type="button"
              title="Use Bull price as Exit Target"
              onClick={() =>
                onUpdateNote(selectedPeer.ticker, {
                  targetExitPrice: Math.round(selectedScenario.bull.impliedPrice),
                })
              }
              className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Bull ₹{selectedScenario.bull.impliedPrice}
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label
              htmlFor="thesis-conviction-select"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
            >
              Conviction
            </label>
            <select
              id="thesis-conviction-select"
              data-testid="thesis-conviction-select"
              value={selectedNote.conviction}
              onChange={(e) =>
                onUpdateNote(selectedPeer.ticker, {
                  conviction: e.target.value as ConvictionLevel,
                })
              }
              className="w-full h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {CONVICTION_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="thesis-stance-select"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
            >
              Stance
            </label>
            <select
              id="thesis-stance-select"
              data-testid="thesis-stance-select"
              value={selectedNote.stance}
              onChange={(e) =>
                onUpdateNote(selectedPeer.ticker, {
                  stance: e.target.value as ResearchStance,
                })
              }
              className="w-full h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {STANCE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="thesis-buy-input"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
            >
              Buy Zone (₹)
            </label>
            <input
              id="thesis-buy-input"
              type="number"
              min="0"
              step="1"
              value={selectedNote.targetBuyPrice ?? ''}
              onChange={(e) => {
                const val = e.target.value.trim();
                onUpdateNote(selectedPeer.ticker, {
                  targetBuyPrice: val === '' ? null : Number(val),
                });
              }}
              placeholder="Target"
              className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {selectedBuyDist !== null && (
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                {formatPercent(selectedBuyDist, 1, true)} vs CMP
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="thesis-exit-input"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
            >
              Exit Target (₹)
            </label>
            <input
              id="thesis-exit-input"
              type="number"
              min="0"
              step="1"
              value={selectedNote.targetExitPrice ?? ''}
              onChange={(e) => {
                const val = e.target.value.trim();
                onUpdateNote(selectedPeer.ticker, {
                  targetExitPrice: val === '' ? null : Number(val),
                });
              }}
              placeholder="Target"
              className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {selectedExitDist !== null && (
              <div
                className={`text-[10px] font-mono mt-0.5 ${
                  selectedExitDist >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {formatPercent(selectedExitDist, 1, true)} vs CMP
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="thesis-core-textarea"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Core Investment Thesis
            </label>
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              Auto-saves as you type
            </span>
          </div>
          <textarea
            id="thesis-core-textarea"
            data-testid="thesis-core-textarea"
            rows={4}
            value={selectedNote.thesis}
            onChange={(e) => onUpdateNote(selectedPeer.ticker, { thesis: e.target.value })}
            placeholder="Why own this business vs peers? Moat, reinvestment runway, valuation asymmetry..."
            className="w-full p-2.5 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="thesis-catalysts-textarea"
              className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1"
            >
              Key Catalysts
            </label>
            <textarea
              id="thesis-catalysts-textarea"
              rows={3}
              value={selectedNote.catalysts}
              onChange={(e) => onUpdateNote(selectedPeer.ticker, { catalysts: e.target.value })}
              placeholder="New plant commissioning, margin expansion, regulatory tailwinds..."
              className="w-full p-2.5 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label
              htmlFor="thesis-risks-textarea"
              className="block text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400 mb-1"
            >
              Key Risks &amp; Monitorables
            </label>
            <textarea
              id="thesis-risks-textarea"
              rows={3}
              value={selectedNote.risks}
              onChange={(e) => onUpdateNote(selectedPeer.ticker, { risks: e.target.value })}
              placeholder="Working capital stretch, customer concentration, guidance misses..."
              className="w-full p-2.5 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>
    </div>
  );
});
