import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Plus,
  RefreshCw,
  X,
  AlertCircle,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Download,
  FolderOpen,
  Share2,
} from 'lucide-react';
import type {
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerFetchError,
  PriceDataSource,
  TimeframeRange,
} from '../types/financial.ts';
import { formatCurrencyInr, getPeerColor } from '../utils/formatters.ts';
import { formatLocalSaveTimestamp } from '../utils/localWorkspaceDb.ts';
import { useTheme } from '../context/ThemeContext.tsx';

function getBackupPriceSourceLabel(source?: PriceDataSource): string | null {
  switch (source) {
    case 'moneycontrol':
      return 'Moneycontrol';
    case 'groww':
      return 'Groww';
    case 'csv':
      return 'CSV';
    default:
      return null;
  }
}

export interface PresetBasket {
  id: string;
  label: string;
  tickers: string[];
}

export const PEER_PRESETS: PresetBasket[] = [
  {
    id: 'value-retail',
    label: 'Value Retail',
    tickers: ['TRENT', 'V2RETAIL', 'VMART', 'STYLEBAAZA'],
  },
  {
    id: 'it-services',
    label: 'IT Services',
    tickers: ['TCS', 'INFY', 'HCLTECH', 'WIPRO'],
  },
  {
    id: 'diagnostics',
    label: 'Diagnostics',
    tickers: ['LALPATHLAB', 'METROPOLIS', 'THYROCARE', 'VIJAYA'],
  },
  {
    id: 'qsr',
    label: 'QSR Chains',
    tickers: ['JUBLFOOD', 'WESTLIFE', 'DEVYANI', 'SAPPHIRE'],
  },
];

interface PeerBasketBarProps {
  tickers: string[];
  peers: CompanyPeerData[];
  fetchErrors: PeerFetchError[];
  validationError: string | null;
  importNotice: { kind: 'success' | 'warning'; message: string } | null;
  isLoading: boolean;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  isSingleVisible: boolean;
  reportingLagEnabled: boolean;
  focalTicker: string | null;
  onAddTickers: (rawInput: string) => void;
  onRemoveTicker: (ticker: string) => void;
  onClearAll: () => void;
  onSelectPreset: (tickers: string[]) => void;
  onRefreshLive: () => void;
  onOpenImportHtml: (targetTicker?: string) => void;
  onOpenImportPriceCsv: (targetTicker?: string) => void;
  onRetryTicker: (ticker: string) => void;
  onDismissImportNotice: () => void;
  onTimeframeChange: (range: TimeframeRange) => void;
  onToggleFairComparison: () => void;
  onToggleMultiYAxis: () => void;
  onToggleReportingLag: () => void;
  onFocalTickerChange: (ticker: string) => void;
  localCacheStatus: LocalCacheStatusSummary;
  onSaveWorkspaceJson: () => void;
  onLoadWorkspaceJson: (rawJsonText: string) => void;
  onExportHtmlSnapshot: () => void;
}

export function PeerBasketBar({
  tickers,
  peers,
  fetchErrors,
  validationError,
  importNotice,
  isLoading,
  timeframe,
  fairComparison,
  multiYAxis,
  isSingleVisible,
  reportingLagEnabled,
  focalTicker,
  onAddTickers,
  onRemoveTicker,
  onClearAll,
  onSelectPreset,
  onRefreshLive,
  onOpenImportHtml,
  onOpenImportPriceCsv,
  onRetryTicker,
  onDismissImportNotice,
  onTimeframeChange,
  onToggleFairComparison,
  onToggleMultiYAxis,
  onToggleReportingLag,
  onFocalTickerChange,
  localCacheStatus,
  onSaveWorkspaceJson,
  onLoadWorkspaceJson,
  onExportHtmlSnapshot,
}: PeerBasketBarProps) {
  const [inputVal, setInputVal] = useState('');
  const workspaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const { isDark } = useTheme();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    onAddTickers(inputVal);
    setInputVal('');
  };

  const handleWorkspaceFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      onLoadWorkspaceJson(text);
      if (workspaceFileInputRef.current) {
        workspaceFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const peerMap = new Map(peers.map((p) => [p.ticker, p]));
  const peersWithoutPrices = peers.filter((p) => p.priceHistoryStatus === 'unavailable');

  return (
    <section
      id="top"
      aria-label="Peer selection and comparison controls"
      className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-4">
        {/* Row 1: Ticker Input + Import HTML + Refresh + Sector Presets */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <form onSubmit={handleSubmit} className="flex flex-1 max-w-4xl items-center gap-2">
            <label htmlFor="ticker-input" className="sr-only">
              Enter 1 to 15 Indian stock tickers
            </label>
            <input
              id="ticker-input"
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Add NSE tickers (e.g. TRENT or TRENT, V2RETAIL) — 1 to 15 stocks"
              className="flex-1 min-w-0 h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-400 focus:border-blue-600 dark:focus:border-blue-400"
            />
            <button
              type="submit"
              disabled={!inputVal.trim()}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 text-sm font-medium text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Stock</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenImportHtml()}
              data-testid="open-import-html-btn"
              title="Upload one or more saved Screener.in HTML pages to import stock fundamentals"
              className="inline-flex items-center gap-1.5 h-10 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import HTML</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenImportPriceCsv()}
              disabled={peers.length === 0}
              data-testid="open-import-csv-btn"
              title="Upload a historical price CSV file for any stock in the active basket"
              className="inline-flex items-center gap-1.5 h-10 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Price CSV</span>
            </button>
            <button
              type="button"
              onClick={onRefreshLive}
              disabled={isLoading || tickers.length < 1}
              aria-label="Refresh live prices and Screener data"
              className="inline-flex items-center gap-1.5 h-10 px-3 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </form>

          {/* Preset Peer Baskets */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:pb-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              Presets:
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md shrink-0">
              {PEER_PRESETS.map((preset) => {
                const isActive =
                  tickers.length === preset.tickers.length &&
                  preset.tickers.every((t) => tickers.includes(t));
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset.tickers)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Row 2: Active Peer Basket List */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2" data-testid="active-peer-list">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Active Basket ({tickers.length}/15):
            </span>
            {tickers.map((ticker, idx) => {
              const peer = peerMap.get(ticker);
              const color = getPeerColor(idx, isDark);
              const isFocal = focalTicker === ticker;
              const isHtmlSource = peer?.dataSource === 'screener_html';
              const isScreenerOnly = peer?.priceHistoryStatus === 'unavailable';
              const backupPriceLabel = getBackupPriceSourceLabel(peer?.priceSource);
              return (
                <div
                  key={ticker}
                  data-testid={`peer-chip-${ticker}`}
                  className={`inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-md border text-xs transition-colors ${
                    isFocal
                      ? 'bg-blue-50/70 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-slate-900 dark:text-slate-100'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onFocalTickerChange(ticker)}
                    className="inline-flex items-center gap-1.5 font-medium cursor-pointer focus-visible:outline-none focus-visible:underline"
                    title={
                      peer?.sourceNote
                        ? `${ticker} · ${peer.sourceNote}`
                        : `Focus ${ticker} for chart highlight and financial statements`
                    }
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="font-mono font-semibold">{ticker}</span>
                    {peer?.latestPrice != null && (
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatCurrencyInr(peer.latestPrice, 0)}
                      </span>
                    )}
                    {isHtmlSource && (
                      <span className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
                        · HTML
                        {isScreenerOnly
                          ? ' · No Prices'
                          : backupPriceLabel
                            ? ` · ${backupPriceLabel}`
                            : ''}
                      </span>
                    )}
                    {!isHtmlSource && isScreenerOnly && (
                      <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                        · No Prices
                      </span>
                    )}
                    {!isHtmlSource && !isScreenerOnly && backupPriceLabel && (
                      <span
                        className={`text-[11px] font-medium ${
                          peer?.priceSource === 'csv'
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        · {backupPriceLabel}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveTicker(ticker)}
                    aria-label={`Remove ${ticker}`}
                    className="p-0.5 text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-600"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            {tickers.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 px-2 py-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <span
              className="tabular-nums whitespace-nowrap"
              data-testid="local-cache-status"
            >
              {localCacheStatus.cachedPeerCount > 0
                ? `Saved locally (${localCacheStatus.cachedPeerCount} ${
                    localCacheStatus.cachedPeerCount === 1 ? 'stock' : 'stocks'
                  }) · ${formatLocalSaveTimestamp(localCacheStatus.lastSavedAt)}`
                : 'Local IndexedDB ready'}
            </span>
            <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700 shrink-0">
              <button
                type="button"
                onClick={onSaveWorkspaceJson}
                disabled={peers.length === 0 && localCacheStatus.cachedPeerCount === 0}
                data-testid="save-workspace-json-btn"
                title="Save all locally cached stocks, active basket, and guidance to a portable .json workspace file"
                className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save JSON</span>
              </button>
              <button
                type="button"
                onClick={() => workspaceFileInputRef.current?.click()}
                data-testid="load-workspace-json-btn"
                title="Load a saved EquityPeerPace .json workspace file into local browser storage"
                className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Load JSON</span>
              </button>
              <input
                ref={workspaceFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleWorkspaceFileChange}
                data-testid="load-workspace-json-input"
                aria-label="Load EquityPeerPace workspace JSON file"
                className="hidden"
              />
            </div>
            <button
              type="button"
              onClick={onExportHtmlSnapshot}
              disabled={peers.length === 0}
              data-testid="share-html-snapshot-btn"
              title="Download a self-contained read-only interactive HTML report of the current basket, charts, guidance, and financials"
              className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-md disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Share HTML</span>
            </button>
          </div>
        </div>

        {/* Inline CSV recovery prompt whenever any loaded stock has no live weekly price history */}
        {peersWithoutPrices.length > 0 && (
          <div
            role="status"
            data-testid="missing-prices-banner"
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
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
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
                  <span>Upload {p.ticker} CSV</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Dismissible HTML Import / Fallback Notice */}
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
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
              )}
              <span>{importNotice.message}</span>
            </div>
            <button
              type="button"
              onClick={onDismissImportNotice}
              aria-label="Dismiss notice"
              className="p-0.5 opacity-70 hover:opacity-100 rounded cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Validation or Per-Ticker Fetch Errors with inline Retry & Upload HTML recovery */}
        {(validationError || fetchErrors.length > 0) && (
          <div
            role="alert"
            data-testid="peer-fetch-errors"
            className="flex flex-col gap-2 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded-md text-xs text-red-800 dark:text-red-200"
          >
            {validationError && (
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
                <span>{validationError}</span>
              </div>
            )}
            {fetchErrors.map((err) => (
              <div
                key={err.ticker}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 first:pt-0 border-t first:border-t-0 border-red-200/70 dark:border-red-900/70"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600 dark:text-red-400 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="font-mono">{err.ticker}</strong>: {err.message}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 pl-5 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onRetryTicker(err.ticker)}
                    disabled={isLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-900 dark:text-red-200 bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 hover:bg-red-100/60 dark:hover:bg-red-950/60 disabled:opacity-50 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenImportHtml(err.ticker)}
                    data-testid={`upload-html-${err.ticker}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" aria-hidden="true" />
                    <span>Upload HTML</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Row 3: Analytical Controls Bar (Timeframe, Fair Comparison, Multi Y-Axis, Reporting Lag) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            {/* Timeframe Selector */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md" role="group" aria-label="Chart timeframe">
              {(['1y', '3y', '5y'] as TimeframeRange[]).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => onTimeframeChange(tf)}
                  aria-pressed={timeframe === tf}
                  className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    timeframe === tf
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tf.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Fair Comparison Mode Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={!isSingleVisible && fairComparison}
              disabled={isSingleVisible}
              onClick={onToggleFairComparison}
              title={
                isSingleVisible
                  ? 'Actual values are shown automatically when viewing 1 stock. Your preference is restored with 2+ stocks.'
                  : 'Indexes all peers to 0% at the start of the visible window for relative comparison.'
              }
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                isSingleVisible
                  ? 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  : fairComparison
                    ? 'bg-blue-700 dark:bg-blue-600 border-blue-700 dark:border-blue-600 text-white cursor-pointer'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer'
              }`}
            >
              <span>Fair Comparison (0% Indexed)</span>
              <span className="font-mono text-[11px] opacity-90">
                {isSingleVisible ? 'AUTO' : fairComparison ? 'ON' : 'OFF'}
              </span>
            </button>

            {/* Independent Multi Y-Axis per Peer Toggle (fits each peer to full pane height) */}
            <button
              type="button"
              role="switch"
              aria-checked={!isSingleVisible && !fairComparison && multiYAxis}
              disabled={isSingleVisible}
              onClick={onToggleMultiYAxis}
              title={
                isSingleVisible
                  ? 'Single stock uses one native Y-axis automatically.'
                  : 'Assigns an independent color-coded Y-axis to each peer so companies of different sizes fit the full height of every chart pane.'
              }
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                isSingleVisible
                  ? 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  : !fairComparison && multiYAxis
                    ? 'bg-indigo-700 dark:bg-indigo-600 border-indigo-700 dark:border-indigo-600 text-white cursor-pointer'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer'
              }`}
            >
              <span>Multi Y-Axis (Fit Peers)</span>
              <span className="font-mono text-[11px] opacity-90">
                {isSingleVisible ? '1-AXIS' : !fairComparison && multiYAxis ? 'ON' : 'OFF'}
              </span>
            </button>

            {/* 45-Day Reporting Delay Alignment Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={reportingLagEnabled}
              onClick={onToggleReportingLag}
              title="Shifts quarterly financial releases by +45 days from quarter-end to match when investors actually received earnings news."
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                reportingLagEnabled
                  ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-950'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <span>Reporting Lag (+45d)</span>
              <span className="font-mono text-[11px] opacity-90">
                {reportingLagEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
