import {
  AlertCircle,
  ExternalLink,
  FileCode2,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CompanyPeerData, PeerFetchError } from '../types/financial.ts';
import {
  formatHtmlFileSize,
  useScreenerHtmlImport,
} from '../hooks/useScreenerHtmlImport.ts';

interface ImportScreenerHtmlModalProps {
  isOpen: boolean;
  targetTicker: string | null;
  onClose: () => void;
  onImportSuccess: (result: {
    peers: CompanyPeerData[];
    warnings: string[];
    errors: PeerFetchError[];
  }) => void;
}

export function ImportScreenerHtmlModal({
  isOpen,
  targetTicker,
  onClose,
  onImportSuccess,
}: ImportScreenerHtmlModalProps) {
  const {
    stagedFiles,
    fetchYahooPrices,
    setFetchYahooPrices,
    isDragging,
    setIsDragging,
    isImporting,
    localError,
    serverErrors,
    fileInputRef,
    safeTargetTicker,
    screenerTargetUrl,
    handleFileChange,
    handleDrop,
    handleTickerEdit,
    handleRemoveStaged,
    handleSubmitImport,
  } = useScreenerHtmlImport({ isOpen, targetTicker, onClose, onImportSuccess });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-html-modal-title"
      data-testid="import-html-modal"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <h2
              id="import-html-modal-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {safeTargetTicker
                ? `Upload Saved Screener.in HTML for ${safeTargetTicker}`
                : 'Import Saved Screener.in HTML Pages'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Bypass live Screener.in rate limits by uploading one or more saved company pages
              (<span className="font-mono">.html</span> / <span className="font-mono">.htm</span>).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            aria-label="Close modal"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200">How to save:</span> Open the company
              page on Screener.in, press <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">Ctrl+S</span>{' '}
              (or <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">Cmd+S</span>) → choose{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">Webpage, HTML Only</span>, then upload below.
            </div>
            <a
              href={screenerTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              <span>{safeTargetTicker ? `Open ${safeTargetTicker} on Screener` : 'Open Screener.in'}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border border-dashed rounded-md p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/40'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-slate-400 dark:hover:border-slate-600'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".html,.htm,text/html"
              multiple
              onChange={handleFileChange}
              className="hidden"
              data-testid="import-html-file-input"
            />
            <div className="w-9 h-9 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 mx-auto mb-2.5 flex items-center justify-center">
              <Upload className="w-4 h-4" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Drop saved Screener.in <span className="font-mono">.html</span> files here
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Supports single stock or multi-file batch upload · Max 5 MB per file
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="mt-3 inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Choose HTML File(s)</span>
            </button>
          </div>

          {stagedFiles.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-700 rounded-md divide-y divide-slate-200 dark:divide-slate-700 overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>Staged HTML Files ({stagedFiles.length})</span>
                <span>Verify NSE/BSE Ticker Symbol</span>
              </div>
              {stagedFiles.map((item) => (
                <div
                  key={item.id}
                  className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate" title={item.fileName}>
                      {item.fileName}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatHtmlFileSize(item.sizeBytes)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label htmlFor={`ticker-${item.id}`} className="text-xs text-slate-500 dark:text-slate-400">
                      Ticker:
                    </label>
                    <input
                      id={`ticker-${item.id}`}
                      type="text"
                      value={item.ticker}
                      onChange={(e) => handleTickerEdit(item.id, e.target.value)}
                      placeholder="Auto / e.g. TRENT"
                      disabled={isImporting}
                      className="w-32 h-9 sm:h-8 px-2.5 text-xs font-mono font-semibold uppercase bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveStaged(item.id)}
                      disabled={isImporting}
                      aria-label={`Remove ${item.fileName}`}
                      className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={fetchYahooPrices}
              onChange={(e) => setFetchYahooPrices(e.target.checked)}
              disabled={isImporting}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Also fetch 5Y weekly prices (Yahoo Finance with Moneycontrol / Groww backup)
              </span>{' '}
              — enables the Stock Price chart and Historical Valuation multiples. If all live price
              feeds are unavailable, EquityPeerPace falls back to Screener-only fundamentals and lets you
              upload a price CSV.
            </span>
          </label>

          {(localError || serverErrors.length > 0) && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md space-y-1.5 text-xs text-red-800 dark:text-red-300"
            >
              {localError && (
                <div className="flex items-start gap-2 font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" aria-hidden="true" />
                  <span>{localError}</span>
                </div>
              )}
              {serverErrors.map((err) => (
                <div key={`${err.ticker}-${err.message}`} className="flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600 dark:text-red-400 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="font-mono">{err.ticker}</strong>: {err.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Parsed safely on server · 1st-level Screener statements only
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="min-h-[38px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmitImport()}
              disabled={stagedFiles.length === 0 || isImporting}
              data-testid="confirm-import-html-btn"
              className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Importing…</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Import {stagedFiles.length === 0 ? 'HTML' : stagedFiles.length === 1 ? '1 Stock' : `${stagedFiles.length} Stocks`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
