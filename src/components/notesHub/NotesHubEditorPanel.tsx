import { memo } from 'react';
import { ExternalLink, FileText, Loader2, Trash2 } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import { formatCurrencyInr } from '../../utils/formatters.ts';
import {
  CONVICTION_OPTIONS,
  hasThesisContent,
  STANCE_OPTIONS,
  type ConvictionLevel,
  type ResearchStance,
  type StockThesisNote,
} from '../../utils/researchThesis.ts';
import { ThesisTagInput } from './ThesisTagInput.tsx';

interface NotesHubEditorPanelProps {
  activeTicker: string;
  activeNote: StockThesisNote;
  activePeer: CompanyPeerData | null;
  activeCmp: number | null;
  exportingPdfTicker: string | null;
  confirmClearTicker: string | null;
  onUpdateNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onRequestClear: (ticker: string) => void;
  onConfirmClear: (ticker: string) => void;
  onCancelClear: () => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onExportPdf: (ticker: string) => void;
}

export const NotesHubEditorPanel = memo(function NotesHubEditorPanel({
  activeTicker,
  activeNote,
  activePeer,
  activeCmp,
  exportingPdfTicker,
  confirmClearTicker,
  onUpdateNote,
  onRequestClear,
  onConfirmClear,
  onCancelClear,
  onOpenTickerInStudy,
  onExportPdf,
}: NotesHubEditorPanelProps) {
  return (
    <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            {activeTicker} · Note Editor
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {activePeer?.companyName || activeTicker} · CMP {formatCurrencyInr(activeCmp, 1)}
            {activeNote.updatedAt ? ` · ${activeNote.updatedAt.slice(0, 10)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenTickerInStudy(activeTicker)}
            className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 sm:px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
            <span>Study</span>
          </button>
          {activePeer && (
            <button
              type="button"
              disabled={exportingPdfTicker === activeTicker}
              onClick={() => onExportPdf(activeTicker)}
              title="Export one-page Research Memo PDF"
              className="inline-flex items-center gap-1 h-9 sm:h-7 px-2.5 sm:px-2 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 rounded cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
            >
              {exportingPdfTicker === activeTicker ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="w-3 h-3" aria-hidden="true" />
              )}
              <span>PDF</span>
            </button>
          )}
          {hasThesisContent(activeNote) &&
            (confirmClearTicker === activeTicker ? (
              <div className="inline-flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded px-1.5 min-h-[36px] sm:min-h-0 sm:h-7">
                <span className="text-[10px] font-semibold text-red-700 dark:text-red-300">
                  Clear?
                </span>
                <button
                  type="button"
                  onClick={() => onConfirmClear(activeTicker)}
                  className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-1.5 py-0.5 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={onCancelClear}
                  className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-1 py-0.5 text-[10px] text-slate-600 dark:text-slate-300 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onRequestClear(activeTicker)}
                title={`Delete note for ${activeTicker}`}
                aria-label={`Delete note for ${activeTicker}`}
                className="inline-flex items-center justify-center min-w-[36px] h-9 sm:min-w-0 sm:h-7 px-2 text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Trash2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
              </button>
            ))}
        </div>
      </div>

      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="hub-conviction-select"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
            >
              Conviction
            </label>
            <select
              id="hub-conviction-select"
              value={activeNote.conviction}
              onChange={(e) =>
                onUpdateNote(activeTicker, {
                  conviction: e.target.value as ConvictionLevel,
                })
              }
              className="w-full h-9 sm:h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              htmlFor="hub-stance-select"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
            >
              Stance
            </label>
            <select
              id="hub-stance-select"
              value={activeNote.stance}
              onChange={(e) =>
                onUpdateNote(activeTicker, {
                  stance: e.target.value as ResearchStance,
                })
              }
              className="w-full h-9 sm:h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              htmlFor="hub-buy-input"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
            >
              Buy Zone (₹)
            </label>
            <input
              id="hub-buy-input"
              type="number"
              min="0"
              step="1"
              value={activeNote.targetBuyPrice ?? ''}
              onChange={(e) => {
                const val = e.target.value.trim();
                onUpdateNote(activeTicker, {
                  targetBuyPrice: val === '' ? null : Number(val),
                });
              }}
              placeholder="Target"
              className="w-full h-9 sm:h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="hub-exit-input"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
            >
              Exit Target (₹)
            </label>
            <input
              id="hub-exit-input"
              type="number"
              min="0"
              step="1"
              value={activeNote.targetExitPrice ?? ''}
              onChange={(e) => {
                const val = e.target.value.trim();
                onUpdateNote(activeTicker, {
                  targetExitPrice: val === '' ? null : Number(val),
                });
              }}
              placeholder="Target"
              className="w-full h-9 sm:h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>
        </div>

        <ThesisTagInput
          idPrefix="hub"
          tags={activeNote.tags}
          testIdPrefix="notes-hub-tag"
          onChange={(nextTags) => onUpdateNote(activeTicker, { tags: nextTags })}
        />

        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="hub-thesis-textarea"
              className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Core Investment Thesis
            </label>
            <span className="text-[10px] text-slate-400">Auto-saves</span>
          </div>
          <textarea
            id="hub-thesis-textarea"
            data-testid="notes-hub-thesis-textarea"
            rows={4}
            value={activeNote.thesis}
            onChange={(e) => onUpdateNote(activeTicker, { thesis: e.target.value })}
            placeholder="Why own this business? Key moat, growth drivers, valuation comfort..."
            className="w-full p-2.5 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="hub-catalysts-textarea"
              className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1"
            >
              Catalysts
            </label>
            <textarea
              id="hub-catalysts-textarea"
              rows={3}
              value={activeNote.catalysts}
              onChange={(e) => onUpdateNote(activeTicker, { catalysts: e.target.value })}
              placeholder="Upcoming triggers..."
              className="w-full p-2 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label
              htmlFor="hub-risks-textarea"
              className="block text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400 mb-1"
            >
              Risks
            </label>
            <textarea
              id="hub-risks-textarea"
              rows={3}
              value={activeNote.risks}
              onChange={(e) => onUpdateNote(activeTicker, { risks: e.target.value })}
              placeholder="Monitorables & risks..."
              className="w-full p-2 text-xs leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-300 dark:border-slate-700 rounded resize-y focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>
    </div>
  );
});
