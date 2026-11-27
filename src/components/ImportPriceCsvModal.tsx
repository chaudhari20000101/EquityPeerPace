import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  AlertCircle,
  FileSpreadsheet,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  ImportPriceCsvResponse,
} from '../types/financial.ts';

interface ImportPriceCsvModalProps {
  isOpen: boolean;
  peers: CompanyPeerData[];
  targetTicker: string | null;
  onClose: () => void;
  onImportSuccess: (result: ImportPriceCsvResponse) => void;
}

interface StagedCsvFile {
  fileName: string;
  sizeBytes: number;
  lineCount: number;
  csvText: string;
}

const MAX_CSV_BYTES = 2 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImportPriceCsvModal({
  isOpen,
  peers,
  targetTicker,
  onClose,
  onImportSuccess,
}: ImportPriceCsvModalProps) {
  const defaultTicker = useMemo(() => {
    if (targetTicker && peers.some((p) => p.ticker === targetTicker)) {
      return targetTicker;
    }
    const missingPrices = peers.find((p) => p.priceHistoryStatus === 'unavailable');
    return missingPrices?.ticker ?? peers[0]?.ticker ?? '';
  }, [peers, targetTicker]);

  const [selectedTicker, setSelectedTicker] = useState<string>(defaultTicker);
  const [stagedFile, setStagedFile] = useState<StagedCsvFile | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedTicker(defaultTicker);
    setStagedFile(null);
    setIsDragging(false);
    setIsImporting(false);
    setErrorMessage(null);
  }, [isOpen, defaultTicker]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isImporting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isImporting, onClose]);

  if (!isOpen) return null;

  const ingestFile = async (file: File) => {
    setErrorMessage(null);

    if (
      !/\.(csv|txt)$/i.test(file.name) &&
      file.type !== 'text/csv' &&
      file.type !== 'text/plain' &&
      file.type !== 'application/vnd.ms-excel'
    ) {
      setErrorMessage(`"${file.name}" is not a .csv file.`);
      return;
    }
    if (file.size === 0) {
      setErrorMessage(`"${file.name}" is empty.`);
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      setErrorMessage(
        `"${file.name}" (${formatFileSize(file.size)}) exceeds the 2 MB CSV upload limit.`,
      );
      return;
    }

    try {
      const csvText = await file.text();
      const nonEmptyLines = csvText
        .split(/\r\n|\n|\r/)
        .filter((line) => line.trim().length > 0).length;
      if (nonEmptyLines < 2) {
        setErrorMessage(`"${file.name}" must contain at least 2 price rows.`);
        return;
      }

      setStagedFile({
        fileName: file.name,
        sizeBytes: file.size,
        lineCount: nonEmptyLines,
        csvText,
      });
    } catch {
      setErrorMessage(`Could not read "${file.name}".`);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void ingestFile(file);
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void ingestFile(file);
    }
  };

  const handleSubmit = async () => {
    if (!stagedFile || !selectedTicker || isImporting) return;

    setIsImporting(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/peer/import-price-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: selectedTicker,
          csvText: stagedFile.csvText,
          fileName: stagedFile.fileName,
        }),
      });

      const payload = (await res.json()) as Partial<ImportPriceCsvResponse> & {
        error?: string;
      };

      if (!res.ok || !Array.isArray(payload.weeklyPrices) || !payload.ticker) {
        setErrorMessage(payload.error || `Price CSV import failed (HTTP ${res.status}).`);
        setIsImporting(false);
        return;
      }

      onImportSuccess(payload as ImportPriceCsvResponse);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Network error importing historical price CSV.',
      );
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-price-csv-modal-title"
      data-testid="import-csv-modal"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <h2
              id="import-price-csv-modal-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Upload Historical Price CSV
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Import daily or weekly close prices from a CSV file when live feeds are unavailable or
              to override a stock&apos;s price history.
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
          {/* Target Stock Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="csv-target-ticker"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Target Stock in Active Basket
            </label>
            <select
              id="csv-target-ticker"
              value={selectedTicker}
              onChange={(e) => setSelectedTicker(e.target.value)}
              disabled={isImporting || peers.length === 0}
              data-testid="csv-target-ticker-select"
              className="w-full h-9 px-3 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            >
              {peers.map((peer) => (
                <option key={peer.ticker} value={peer.ticker}>
                  {peer.ticker} — {peer.companyName}
                  {peer.priceHistoryStatus === 'unavailable' ? ' (No Prices)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Supported CSV Formats Guidance */}
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Supported formats:</span> Yahoo Finance,
            NSE India historical CSV, TradingView, Investing.com, or any two-column{' '}
            <span className="font-mono text-slate-800 dark:text-slate-200">Date, Close</span> file. Daily rows are
            automatically resampled to weekly Friday closes.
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
              accept=".csv,text/csv,.txt,text/plain"
              onChange={handleFileChange}
              className="hidden"
              data-testid="import-csv-file-input"
            />
            <div className="w-9 h-9 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 mx-auto mb-2.5 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Drop a historical price <span className="font-mono">.csv</span> file here
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Prefers <span className="font-mono">Adj Close</span> or <span className="font-mono">Close</span> · Max 2 MB
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Choose CSV File</span>
            </button>
          </div>

          {/* Staged File Preview */}
          {stagedFile && (
            <div className="border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2.5 flex items-center justify-between gap-3 bg-white dark:bg-slate-800/60">
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate" title={stagedFile.fileName}>
                  {stagedFile.fileName}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatFileSize(stagedFile.sizeBytes)} · {stagedFile.lineCount.toLocaleString()} lines
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStagedFile(null);
                  setErrorMessage(null);
                }}
                disabled={isImporting}
                aria-label={`Remove ${stagedFile.fileName}`}
                className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Error Alert */}
          {errorMessage && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md flex items-start gap-2 text-xs text-red-800 dark:text-red-300 font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Updates Stock Price &amp; Historical Valuation charts immediately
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
              onClick={() => void handleSubmit()}
              disabled={!stagedFile || !selectedTicker || isImporting}
              data-testid="confirm-import-csv-btn"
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
                  <span>Import Prices{selectedTicker ? ` for ${selectedTicker}` : ''}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
