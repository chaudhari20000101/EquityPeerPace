import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, Upload, X } from 'lucide-react';
import type { CompanyPeerData, ImportPriceCsvResponse } from '../types/financial.ts';
import {
  ImportPriceCsvDropzone,
  readAndValidatePriceCsvFile,
  type StagedCsvFile,
} from './ImportPriceCsvDropzone.tsx';

interface ImportPriceCsvModalProps {
  isOpen: boolean;
  peers: CompanyPeerData[];
  targetTicker: string | null;
  onClose: () => void;
  onImportSuccess: (result: ImportPriceCsvResponse) => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900';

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

  const handleFileSelected = async (file: File) => {
    setErrorMessage(null);
    const result = await readAndValidatePriceCsvFile(file);
    if ('error' in result) {
      setErrorMessage(result.error);
      return;
    }
    setStagedFile(result.staged);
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
            className={`inline-flex items-center justify-center min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-50 ${FOCUS_RING}`}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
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
              className={`w-full min-h-[40px] sm:min-h-0 h-10 sm:h-9 px-3 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 ${FOCUS_RING}`}
            >
              {peers.map((peer) => (
                <option key={peer.ticker} value={peer.ticker}>
                  {peer.ticker} — {peer.companyName}
                  {peer.priceHistoryStatus === 'unavailable' ? ' (No Prices)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="pb-3 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Supported formats:
            </span>{' '}
            Yahoo Finance, NSE India historical CSV, TradingView, Investing.com, or any two-column{' '}
            <span className="font-mono text-slate-800 dark:text-slate-200">Date, Close</span> file.
            Daily rows are automatically resampled to weekly Friday closes.
          </div>

          <ImportPriceCsvDropzone
            stagedFile={stagedFile}
            isDragging={isDragging}
            isImporting={isImporting}
            onDraggingChange={setIsDragging}
            onFileSelected={(file) => void handleFileSelected(file)}
            onClearStagedFile={() => {
              setStagedFile(null);
              setErrorMessage(null);
            }}
          />

          {errorMessage && (
            <div
              role="alert"
              className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md flex items-start gap-2 text-xs text-red-800 dark:text-red-300 font-medium"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Updates Stock Price &amp; Historical Valuation charts immediately
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className={`min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${FOCUS_RING}`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!stagedFile || !selectedTicker || isImporting}
              data-testid="confirm-import-csv-btn"
              className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${FOCUS_RING}`}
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
