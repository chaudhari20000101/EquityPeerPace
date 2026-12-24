import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  DownloadCloud,
  FileSpreadsheet,
  Lock,
  MessageSquarePlus,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { AdminAuthStatus, CompanyPeerData, PeerFetchError } from '../../types/financial.ts';

interface BasketStatusBannersProps {
  pendingTickers: string[];
  peersWithoutPrices: CompanyPeerData[];
  isLauncherOpen: boolean;
  adminStatus: AdminAuthStatus;
  importNotice: { kind: 'success' | 'warning'; message: string } | null;
  validationError: string | null;
  fetchErrors: PeerFetchError[];
  isLoading: boolean;
  onFetchMissingTickers: (missingTickers: string[]) => void;
  onRequestStockFetch: (ticker?: string) => void;
  onOpenImportPriceCsv: (targetTicker?: string) => void;
  onDismissImportNotice: () => void;
  onRetryTicker: (ticker: string) => void;
  onOpenImportHtml: (targetTicker?: string) => void;
}

export function BasketStatusBanners({
  pendingTickers,
  peersWithoutPrices,
  isLauncherOpen,
  adminStatus,
  importNotice,
  validationError,
  fetchErrors,
  isLoading,
  onFetchMissingTickers,
  onRequestStockFetch,
  onOpenImportPriceCsv,
  onDismissImportNotice,
  onRetryTicker,
  onOpenImportHtml,
}: BasketStatusBannersProps) {
  return (
    <>
      {pendingTickers.length > 0 && !isLauncherOpen && (
        <div
          role="status"
          data-testid="pending-tickers-banner"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md border border-blue-200 dark:border-blue-800/80 bg-blue-50 dark:bg-blue-950/40 text-xs text-blue-900 dark:text-blue-200"
        >
          <div className="flex items-center gap-2">
            <DownloadCloud
              className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400"
              aria-hidden="true"
            />
            <span>
              {pendingTickers.length} {pendingTickers.length === 1 ? 'stock' : 'stocks'} in this
              list not fetched yet: <strong className="font-mono">{pendingTickers.join(', ')}</strong>.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {adminStatus.authenticated ? (
              <button
                type="button"
                onClick={() => onFetchMissingTickers(pendingTickers)}
                data-testid="fetch-missing-tickers-btn"
                className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <DownloadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fetch Missing ({pendingTickers.length})</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onRequestStockFetch(pendingTickers[0])}
                  data-testid="request-missing-stock-btn"
                  className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Request Fetch ({pendingTickers.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => onFetchMissingTickers(pendingTickers)}
                  data-testid="fetch-missing-tickers-btn"
                  title="Site Admin only — unlock Admin to fetch live directly"
                  className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium text-blue-800 dark:text-blue-200 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 hover:bg-blue-100/60 dark:hover:bg-blue-950 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  <span>Admin Fetch</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {peersWithoutPrices.length > 0 && !isLauncherOpen && (
        <div
          role="status"
          data-testid="missing-prices-banner"
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
            <span>
              Weekly price history unavailable from live feeds for{' '}
              <strong className="font-mono">
                {peersWithoutPrices.map((p) => p.ticker).join(', ')}
              </strong>
              . Upload a historical price CSV to plot price &amp; valuation multiples.
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {peersWithoutPrices.map((p) => (
              <button
                key={p.ticker}
                type="button"
                onClick={() => onOpenImportPriceCsv(p.ticker)}
                data-testid={`upload-csv-${p.ticker}`}
                className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
                <span>Upload {p.ticker} CSV</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {importNotice && (
        <div
          role="status"
          data-testid="peer-import-notice"
          className={`flex items-start justify-between gap-3 px-3 py-2.5 rounded-md border text-xs ${
            importNotice.kind === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {importNotice.kind === 'warning' ? (
              <AlertTriangle
                className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400 mt-0.5"
                aria-hidden="true"
              />
            )}
            <span>{importNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissImportNotice}
            aria-label="Dismiss notice"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 sm:p-0.5 opacity-70 hover:opacity-100 rounded cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {(validationError || fetchErrors.length > 0) && (
        <div
          role="alert"
          data-testid="peer-fetch-errors"
          className="flex flex-col gap-2 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md text-xs text-red-800 dark:text-red-200"
        >
          {validationError && (
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle
                className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400"
                aria-hidden="true"
              />
              <span>{validationError}</span>
            </div>
          )}
          {fetchErrors.map((err) => (
            <div
              key={err.ticker}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 first:pt-0 border-t first:border-t-0 border-red-200/70 dark:border-red-900/70"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle
                  className="w-3.5 h-3.5 shrink-0 text-red-600 dark:text-red-400 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-mono">{err.ticker}</strong>: {err.message}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 pl-5 sm:pl-0">
                <button
                  type="button"
                  onClick={() => onRequestStockFetch(err.ticker)}
                  data-testid={`request-stock-${err.ticker}`}
                  className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium text-blue-800 dark:text-blue-200 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <MessageSquarePlus className="w-3 h-3" aria-hidden="true" />
                  <span>Request Fetch</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRetryTicker(err.ticker)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium text-red-900 dark:text-red-200 bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 hover:bg-red-100/60 dark:hover:bg-red-950/60 disabled:opacity-50 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenImportHtml(err.ticker)}
                  data-testid={`upload-html-${err.ticker}`}
                  className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Upload className="w-3 h-3" aria-hidden="true" />
                  <span>Upload HTML</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
