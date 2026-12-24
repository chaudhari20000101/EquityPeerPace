import type { ChangeEvent, FormEvent, RefObject } from 'react';
import { Compass, Home, Link2, Upload, X } from 'lucide-react';

interface MarketExplorerHeaderProps {
  showUrlBar: boolean;
  urlInput: string;
  isLoadingIndustry: boolean;
  uploadNotice: string | null;
  htmlFileInputRef: RefObject<HTMLInputElement | null>;
  onToggleUrlBar: () => void;
  onUrlInputChange: (val: string) => void;
  onLoadUrlSubmit: (e: FormEvent) => void;
  onUploadMarketHtml: (e: ChangeEvent<HTMLInputElement>) => void;
  onDismissUploadNotice: () => void;
  onGoHome?: () => void;
  onClose: () => void;
}

export function MarketExplorerHeader({
  showUrlBar,
  urlInput,
  isLoadingIndustry,
  uploadNotice,
  htmlFileInputRef,
  onToggleUrlBar,
  onUrlInputChange,
  onLoadUrlSubmit,
  onUploadMarketHtml,
  onDismissUploadNotice,
  onGoHome,
  onClose,
}: MarketExplorerHeaderProps) {
  return (
    <>
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="w-7 h-7 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="screener-market-modal-title"
              className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate"
            >
              Screener.in Market Explorer
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Browse screener.in/market/ industries, sort &amp; filter metrics, and build custom
              peer lists.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleUrlBar}
            aria-expanded={showUrlBar}
            data-testid="toggle-paste-market-url-btn"
            className="inline-flex items-center gap-1.5 min-h-[36px] min-w-[36px] sm:min-w-0 sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Paste /market/ URL</span>
          </button>
          <button
            type="button"
            onClick={() => htmlFileInputRef.current?.click()}
            data-testid="upload-market-html-btn"
            title="Upload a saved Screener.in /market/ directory or industry HTML page if live access is rate-limited"
            className="inline-flex items-center gap-1.5 min-h-[36px] min-w-[36px] sm:min-w-0 sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Upload Market HTML</span>
          </button>
          <input
            ref={htmlFileInputRef}
            type="file"
            accept=".html,.htm,text/html"
            onChange={onUploadMarketHtml}
            className="hidden"
            aria-label="Upload saved Screener.in market HTML file"
          />
          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              data-testid="market-modal-home-btn"
              title="Close and return to Home"
              className="inline-flex items-center gap-1 min-h-[36px] min-w-[36px] sm:min-w-0 sm:min-h-0 h-9 sm:h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Home</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Screener Market Explorer"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {showUrlBar && (
        <form
          onSubmit={onLoadUrlSubmit}
          className="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={urlInput}
            onChange={(e) => onUrlInputChange(e.target.value)}
            placeholder="Paste https://www.screener.in/market/IN02/IN0201/IN020101/IN020101002/"
            data-testid="paste-market-url-input"
            className="flex-1 h-9 sm:h-8 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          <button
            type="submit"
            disabled={!urlInput.trim() || isLoadingIndustry}
            className="min-h-[36px] sm:min-h-0 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Load Industry
          </button>
        </form>
      )}

      {uploadNotice && (
        <div
          role="status"
          aria-live="polite"
          className="px-4 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between shrink-0"
        >
          <span>{uploadNotice}</span>
          <button
            type="button"
            onClick={onDismissUploadNotice}
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-0.5 hover:opacity-80 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            aria-label="Dismiss upload notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
