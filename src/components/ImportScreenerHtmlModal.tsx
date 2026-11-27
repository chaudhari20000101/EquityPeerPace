import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileCode2,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  ImportScreenerHtmlResponse,
  PeerFetchError,
} from '../types/financial.ts';

interface StagedHtmlFile {
  id: string;
  fileName: string;
  sizeBytes: number;
  ticker: string;
  html: string;
}

interface ImportScreenerHtmlModalProps {
  isOpen: boolean;
  targetTicker: string | null;
  maxAdditionalSlots: number;
  existingTickers: string[];
  onClose: () => void;
  onImportSuccess: (result: {
    peers: CompanyPeerData[];
    warnings: string[];
    errors: PeerFetchError[];
  }) => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const VALID_TICKER_RE = /^[A-Z0-9&-]{1,20}$/;

function sanitizeClientTicker(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, '')
    .replace(/[^A-Z0-9&-]/g, '')
    .slice(0, 20);
}

/**
 * Lightweight client-side heuristic solely to pre-fill the editable Ticker input
 * before server-side Cheerio validation. Never executes or injects HTML into the DOM.
 */
function guessTickerFromScreenerHtml(html: string, fileName: string, fallbackTicker?: string | null): string {
  if (fallbackTicker) {
    const clean = sanitizeClientTicker(fallbackTicker);
    if (clean) return clean;
  }

  // 1. Canonical or og:url /company/<SYMBOL>/
  const canonicalMatch = html.match(/screener\.in\/company\/([A-Za-z0-9&-]{1,20})\//i);
  if (canonicalMatch && !/^\d+$/.test(canonicalMatch[1])) {
    const clean = sanitizeClientTicker(canonicalMatch[1]);
    if (clean) return clean;
  }

  // 2. NSE: SYMBOL text
  const nseMatch = html.match(/\bNSE:\s*([A-Za-z0-9&-]{1,20})\b/i);
  if (nseMatch) {
    const clean = sanitizeClientTicker(nseMatch[1]);
    if (clean) return clean;
  }

  // 3. Filename stem (e.g. TRENT.html or V2RETAIL_consolidated.html)
  const stem = fileName.replace(/\.(html?|xhtml)$/i, '').trim();
  const firstToken = stem.split(/[\s_().]+/)[0] || '';
  const cleanStem = sanitizeClientTicker(firstToken);
  if (
    cleanStem.length >= 2 &&
    !/^(SCREENER|COMPANY|INDEX|PAGE|WWW|HTTPS?)$/i.test(cleanStem)
  ) {
    return cleanStem;
  }

  return '';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImportScreenerHtmlModal({
  isOpen,
  targetTicker,
  maxAdditionalSlots,
  existingTickers,
  onClose,
  onImportSuccess,
}: ImportScreenerHtmlModalProps) {
  const [stagedFiles, setStagedFiles] = useState<StagedHtmlFile[]>([]);
  const [fetchYahooPrices, setFetchYahooPrices] = useState<boolean>(true);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<PeerFetchError[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStagedFiles([]);
    setFetchYahooPrices(true);
    setIsDragging(false);
    setIsImporting(false);
    setLocalError(null);
    setServerErrors([]);
  }, [isOpen, targetTicker]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isImporting, onClose]);

  if (!isOpen) return null;

  const safeTargetTicker = targetTicker ? sanitizeClientTicker(targetTicker) : '';
  const screenerTargetUrl = safeTargetTicker
    ? `https://www.screener.in/company/${encodeURIComponent(safeTargetTicker)}/consolidated/`
    : 'https://www.screener.in/';

  const ingestFileList = async (files: FileList | File[]) => {
    setLocalError(null);
    setServerErrors([]);

    const incoming = Array.from(files);
    if (incoming.length === 0) return;

    const nextStaged: StagedHtmlFile[] = [];
    const rejectedMessages: string[] = [];

    for (let i = 0; i < incoming.length; i++) {
      const file = incoming[i];
      if (!/\.(html?|xhtml)$/i.test(file.name) && file.type !== 'text/html') {
        rejectedMessages.push(`"${file.name}" is not an .html or .htm file.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        rejectedMessages.push(
          `"${file.name}" (${formatFileSize(file.size)}) exceeds the 5 MB cap. Save as "Webpage, HTML Only".`,
        );
        continue;
      }
      if (file.size === 0) {
        rejectedMessages.push(`"${file.name}" is empty.`);
        continue;
      }

      try {
        const htmlText = await file.text();
        // If modal was opened for a specific failed stock and this is the first file, default to that ticker
        const fallback =
          safeTargetTicker && stagedFiles.length === 0 && nextStaged.length === 0
            ? safeTargetTicker
            : null;
        const guessed = guessTickerFromScreenerHtml(htmlText, file.name, fallback);
        nextStaged.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          sizeBytes: file.size,
          ticker: guessed,
          html: htmlText,
        });
      } catch {
        rejectedMessages.push(`Could not read "${file.name}".`);
      }
    }

    if (rejectedMessages.length > 0) {
      setLocalError(rejectedMessages.join(' '));
    }

    if (nextStaged.length > 0) {
      setStagedFiles((prev) => [...prev, ...nextStaged].slice(0, 15));
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void ingestFileList(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      void ingestFileList(e.dataTransfer.files);
    }
  };

  const handleTickerEdit = (id: string, value: string) => {
    setStagedFiles((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, ticker: value.toUpperCase().replace(/[^A-Z0-9&-]/g, '').slice(0, 20) } : item,
      ),
    );
  };

  const handleRemoveStaged = (id: string) => {
    setStagedFiles((prev) => prev.filter((item) => item.id !== id));
    setLocalError(null);
  };

  const handleSubmitImport = async () => {
    if (stagedFiles.length === 0 || isImporting) return;

    // Validate all staged tickers before sending
    const invalidFile = stagedFiles.find(
      (f) => f.ticker.trim().length > 0 && !VALID_TICKER_RE.test(f.ticker.trim()),
    );
    if (invalidFile) {
      setLocalError(
        `Invalid ticker "${invalidFile.ticker}" for "${invalidFile.fileName}". Use standard NSE/BSE symbols (e.g., TRENT).`,
      );
      return;
    }

    // Check 15-stock basket capacity for brand-new tickers
    const existingSet = new Set(existingTickers);
    const distinctNewTickers = new Set(
      stagedFiles
        .map((f) => f.ticker.trim())
        .filter((t) => t.length > 0 && !existingSet.has(t)),
    );
    if (distinctNewTickers.size > maxAdditionalSlots) {
      setLocalError(
        `Basket limit is 15 stocks (${maxAdditionalSlots} slot${
          maxAdditionalSlots === 1 ? '' : 's'
        } remaining). Remove existing stocks or upload fewer files.`,
      );
      return;
    }

    setIsImporting(true);
    setLocalError(null);
    setServerErrors([]);

    try {
      const res = await fetch('/api/peers/import-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: stagedFiles.map((f) => ({
            fileName: f.fileName,
            ticker: f.ticker.trim() || undefined,
            html: f.html,
          })),
          fetchYahooPrices,
          range: '5y',
        }),
      });

      const payload = (await res.json()) as ImportScreenerHtmlResponse & { error?: string };
      if (!res.ok) {
        setLocalError(payload.error || `HTML import failed (HTTP ${res.status}).`);
        setIsImporting(false);
        return;
      }

      const importedPeers = Array.isArray(payload.peers) ? payload.peers : [];
      const warnings = Array.isArray(payload.warnings) ? payload.warnings : [];
      const errors = Array.isArray(payload.errors) ? payload.errors : [];

      if (importedPeers.length === 0) {
        setServerErrors(errors);
        if (errors.length === 0) {
          setLocalError('No valid Screener.in company financials were parsed from the uploaded file(s).');
        }
        setIsImporting(false);
        return;
      }

      onImportSuccess({ peers: importedPeers, warnings, errors });
      onClose();
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Network error importing saved Screener.in HTML.',
      );
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-html-modal-title"
      data-testid="import-html-modal"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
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
            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Concise 2-step how-to */}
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
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 whitespace-nowrap shrink-0"
            >
              <span>{safeTargetTicker ? `Open ${safeTargetTicker} on Screener` : 'Open Screener.in'}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          {/* Drag & drop / File picker zone */}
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
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Choose HTML File(s)</span>
            </button>
          </div>

          {/* Staged Files List */}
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
                      {formatFileSize(item.sizeBytes)}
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
                      className="w-32 h-8 px-2.5 text-xs font-mono font-semibold uppercase bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveStaged(item.id)}
                      disabled={isImporting}
                      aria-label={`Remove ${item.fileName}`}
                      className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Yahoo Finance Price History Option */}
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

          {/* Local / Server Error Alerts */}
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

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Parsed safely on server · 1st-level Screener statements only
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmitImport()}
              disabled={stagedFiles.length === 0 || isImporting}
              data-testid="confirm-import-html-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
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
