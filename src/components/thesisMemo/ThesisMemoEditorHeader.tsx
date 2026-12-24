import { memo } from 'react';
import { FileText, Loader2, Trash2 } from 'lucide-react';
import type { CompanyPeerData, GuidanceCredibilitySummary } from '../../types/financial.ts';
import { formatCurrencyInr } from '../../utils/formatters.ts';
import { hasThesisContent, type StockThesisNote } from '../../utils/researchThesis.ts';

interface ThesisMemoEditorHeaderProps {
  selectedPeer: CompanyPeerData;
  selectedCmp: number | null;
  selectedNote: StockThesisNote;
  selectedCred: GuidanceCredibilitySummary | null;
  confirmClearTicker: string | null;
  exportingPdfTicker: string | null;
  onClearNote: (ticker: string) => void;
  onSetConfirmClearTicker: (ticker: string | null) => void;
  onDownloadMemoPdf: (peer: CompanyPeerData) => void;
}

export const ThesisMemoEditorHeader = memo(function ThesisMemoEditorHeader({
  selectedPeer,
  selectedCmp,
  selectedNote,
  selectedCred,
  confirmClearTicker,
  exportingPdfTicker,
  onClearNote,
  onSetConfirmClearTicker,
  onDownloadMemoPdf,
}: ThesisMemoEditorHeaderProps) {
  return (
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

      <div className="flex flex-wrap items-center gap-1.5">
        {hasThesisContent(selectedNote) &&
          (confirmClearTicker === selectedPeer.ticker ? (
            <div className="inline-flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded px-1.5 min-h-[36px] sm:min-h-0 sm:h-7">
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
                className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-1.5 py-0.5 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => onSetConfirmClearTicker(null)}
                className="inline-flex items-center min-h-[36px] sm:min-h-0 px-2 sm:px-1 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
              className="inline-flex items-center justify-center gap-1 min-w-[36px] h-9 sm:min-w-0 sm:h-7 px-2 text-xs font-medium text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Trash2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
            </button>
          ))}
        <button
          type="button"
          data-testid="export-memo-pdf-btn"
          disabled={exportingPdfTicker === selectedPeer.ticker}
          onClick={() => onDownloadMemoPdf(selectedPeer)}
          className="inline-flex items-center gap-1.5 h-9 sm:h-7 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-70 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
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
  );
});
