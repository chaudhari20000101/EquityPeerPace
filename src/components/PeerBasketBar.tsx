import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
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
  Compass,
  BookmarkPlus,
  ChevronDown,
  Layers,
  DownloadCloud,
  LayoutGrid,
  Lock,
  Database,
  TrendingUp,
  FileBarChart2,
  Sparkles,
  Globe,
  EyeOff,
  MessageSquarePlus,
  Search,
  Pin,
} from 'lucide-react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  LocalCacheStatusSummary,
  ManagementGuidance,
  PeerFetchError,
  PeerListVisibility,
  PriceDataSource,
  RefetchScope,
  SavedPeerList,
  TimeframeRange,
} from '../types/financial.ts';
import { formatCurrencyInr, getPeerColor } from '../utils/formatters.ts';
import { formatFetchDateShort, formatLocalSaveTimestamp } from '../utils/localWorkspaceDb.ts';
import { searchQuickSwitcherLists } from '../utils/peerListCatalog.ts';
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
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists: SavedPeerList[];
  activeListId: string | null;
  isLauncherOpen: boolean;
  fetchErrors: PeerFetchError[];
  validationError: string | null;
  importNotice: { kind: 'success' | 'warning'; message: string } | null;
  isLoading: boolean;
  refetchingScope: RefetchScope | null;
  adminStatus: AdminAuthStatus;
  unsyncedLocalCount: number;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  isSingleVisible: boolean;
  reportingLagEnabled: boolean;
  focalTicker: string | null;
  onAddTickers: (rawInput: string) => void;
  onRemoveTicker: (ticker: string) => void;
  onClearAll: () => void;
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onToggleLauncher: () => void;
  onOpenScreenerMarket: (initialTickers?: string[]) => void;
  onSaveCurrentBasketAsList: (
    name: string,
    sectorTag?: string,
    visibility?: PeerListVisibility,
  ) => SavedPeerList | null;
  onFetchMissingTickers: (missingTickers: string[]) => void;
  onGranularRefetch: (scope: RefetchScope) => void;
  onSyncLocalToDb: () => void;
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
  onRequestStockFetch: (ticker?: string) => void;
}

export function PeerBasketBar({
  tickers,
  peers,
  cachedPeersByTicker,
  guidanceByTicker,
  savedPeerLists,
  activeListId,
  isLauncherOpen,
  fetchErrors,
  validationError,
  importNotice,
  isLoading,
  refetchingScope,
  adminStatus,
  unsyncedLocalCount,
  timeframe,
  fairComparison,
  multiYAxis,
  isSingleVisible,
  reportingLagEnabled,
  focalTicker,
  onAddTickers,
  onRemoveTicker,
  onClearAll,
  onOpenStudyList,
  onToggleLauncher,
  onOpenScreenerMarket,
  onSaveCurrentBasketAsList,
  onFetchMissingTickers,
  onGranularRefetch,
  onSyncLocalToDb,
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
  onRequestStockFetch,
}: PeerBasketBarProps) {
  const [inputVal, setInputVal] = useState('');
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [switcherReadyOnly, setSwitcherReadyOnly] = useState(false);
  const [switcherHighlightIdx, setSwitcherHighlightIdx] = useState(0);
  const [isSaveListOpen, setIsSaveListOpen] = useState(false);
  const [saveListName, setSaveListName] = useState('');
  const [saveListSector, setSaveListSector] = useState('');
  const [saveListVisibility, setSaveListVisibility] = useState<PeerListVisibility>('public');
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const switcherSearchRef = useRef<HTMLInputElement | null>(null);
  const workspaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const { isDark } = useTheme();

  const switcherResult = useMemo(
    () =>
      searchQuickSwitcherLists(savedPeerLists, cachedPeersByTicker, switcherQuery, {
        readyOnly: switcherReadyOnly,
        limit: 40,
      }),
    [savedPeerLists, cachedPeersByTicker, switcherQuery, switcherReadyOnly],
  );

  useEffect(() => {
    setSwitcherHighlightIdx(0);
  }, [switcherQuery, switcherReadyOnly, isSwitcherOpen]);

  useEffect(() => {
    if (!isSwitcherOpen) {
      setSwitcherQuery('');
      setSwitcherReadyOnly(false);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      switcherSearchRef.current?.focus();
    });
    const handleOutsideClick = (event: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setIsSwitcherOpen(false);
      }
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isSwitcherOpen]);

  const handleSwitcherInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const count = switcherResult.items.length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (count > 0) setSwitcherHighlightIdx((i) => (i + 1) % count);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (count > 0) setSwitcherHighlightIdx((i) => (i - 1 + count) % count);
    } else if (event.key === 'Enter' && count > 0) {
      event.preventDefault();
      const target = switcherResult.items[Math.min(switcherHighlightIdx, count - 1)];
      if (target) {
        setIsSwitcherOpen(false);
        onOpenStudyList({
          tickers: target.list.tickers,
          listId: target.list.id,
          mode: target.stats.cachedCount > 0 ? 'cached-only' : 'fetch-missing',
        });
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    onAddTickers(inputVal);
    setInputVal('');
  };

  const handleSaveListSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = saveListName.trim();
    if (!trimmed) return;
    const saved = onSaveCurrentBasketAsList(
      trimmed,
      saveListSector.trim() || undefined,
      saveListVisibility,
    );
    if (saved) {
      setIsSaveListOpen(false);
      setSaveListName('');
      setSaveListSector('');
      setSaveListVisibility('public');
    }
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
  const errorTickerSet = new Set(fetchErrors.map((e) => e.ticker));
  const pendingTickers = !isLoading
    ? tickers.filter((t) => !peerMap.has(t) && !errorTickerSet.has(t))
    : [];
  const peersWithoutPrices = peers.filter((p) => p.priceHistoryStatus === 'unavailable');
  const activeSavedList = activeListId
    ? savedPeerLists.find((l) => l.id === activeListId) ?? null
    : null;
  const hasActiveStudy = tickers.length > 0 || peers.length > 0;

  return (
    <section
      id="top"
      aria-label="Peer selection and comparison controls"
      className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 space-y-3.5">
        {/* Row 1: Ticker Input + Tools + Study Switcher & Screener Market */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <form onSubmit={handleSubmit} className="flex flex-1 max-w-3xl items-center gap-2">
            <label htmlFor="ticker-input" className="sr-only">
              Enter Indian stock tickers
            </label>
            <input
              id="ticker-input"
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Add NSE tickers (e.g. TRENT, DMART)"
              className="flex-1 min-w-0 h-9 px-3 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-400 focus:border-blue-600 dark:focus:border-blue-400"
            />
            <button
              type="submit"
              disabled={!inputVal.trim()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Stock</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenImportHtml()}
              data-testid="open-import-html-btn"
              title="Upload one or more saved Screener.in HTML pages to import stock fundamentals"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Import HTML</span>
            </button>
            {peers.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenImportPriceCsv()}
                data-testid="open-import-csv-btn"
                title="Upload a historical price CSV file for any stock in the active basket"
                className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Price CSV</span>
              </button>
            )}
          </form>

          {/* Study Switcher, Screener Market Explorer & Launcher Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Study Switcher Dropdown */}
            <div className="relative" ref={switcherRef}>
              <button
                type="button"
                onClick={() => setIsSwitcherOpen((v) => !v)}
                data-testid="study-switcher-btn"
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span className="max-w-[160px] truncate">
                  {activeSavedList
                    ? activeSavedList.name
                    : hasActiveStudy
                      ? 'Custom Study'
                      : `Peer Lists (${savedPeerLists.length})`}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              </button>

              {isSwitcherOpen && (
                <div
                  data-testid="study-switcher-menu"
                  className="absolute right-0 mt-1.5 w-[22rem] sm:w-[25rem] max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl z-40 overflow-hidden"
                >
                  <div className="px-3 py-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Peer Lists{' '}
                      <span className="font-mono tabular-nums opacity-75">
                        ({savedPeerLists.length})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSwitcherOpen(false);
                        onToggleLauncher();
                      }}
                      className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Open Full Directory
                    </button>
                  </div>

                  {/* Quick Switcher Search + Ready Filter */}
                  {savedPeerLists.length > 0 && (
                    <div className="p-2 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
                      <div className="relative">
                        <Search
                          className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          ref={switcherSearchRef}
                          type="text"
                          value={switcherQuery}
                          onChange={(e) => setSwitcherQuery(e.target.value)}
                          onKeyDown={handleSwitcherInputKeyDown}
                          data-testid="study-switcher-search"
                          aria-label="Search saved peer lists"
                          placeholder={`Search ${savedPeerLists.length} peer groups, sectors, tickers…`}
                          className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                        />
                        {switcherQuery && (
                          <button
                            type="button"
                            onClick={() => setSwitcherQuery('')}
                            aria-label="Clear quick switcher search"
                            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {savedPeerLists.length > 6 && (
                        <div className="flex items-center justify-between text-[11px] px-0.5">
                          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={switcherReadyOnly}
                              onChange={(e) => setSwitcherReadyOnly(e.target.checked)}
                              data-testid="study-switcher-ready-only"
                              className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
                            />
                            <span>Ready instant only</span>
                          </label>
                          <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            {switcherResult.matchedCount} matched
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {savedPeerLists.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                      No saved lists yet. Use Screener Market or Save List to create one.
                    </div>
                  ) : switcherResult.items.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                      No peer groups match “{switcherQuery || 'Ready only'}”.
                    </div>
                  ) : (
                    <div
                      className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
                      role="listbox"
                      aria-label="Matching saved peer lists"
                    >
                      {switcherResult.items.map((entry, idx) => {
                        const { list, stats } = entry;
                        const isHighlighted = idx === switcherHighlightIdx;
                        const isCurrent = activeListId === list.id;
                        return (
                          <button
                            key={list.id}
                            type="button"
                            role="option"
                            aria-selected={isCurrent}
                            onMouseEnter={() => setSwitcherHighlightIdx(idx)}
                            onClick={() => {
                              setIsSwitcherOpen(false);
                              onOpenStudyList({
                                tickers: list.tickers,
                                listId: list.id,
                                mode: stats.cachedCount > 0 ? 'cached-only' : 'fetch-missing',
                              });
                            }}
                            className={`w-full text-left px-3 py-2 transition-colors cursor-pointer ${
                              isHighlighted
                                ? 'bg-blue-50/80 dark:bg-blue-950/50'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                {list.pinned && (
                                  <Pin
                                    className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0 fill-current"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {list.name}
                                </span>
                              </span>
                              <span
                                className={`text-[11px] font-mono tabular-nums shrink-0 ${
                                  stats.status === 'ready'
                                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {stats.cachedCount}/{stats.totalCount}
                                {stats.status === 'ready' ? ' Ready' : ''}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                              {list.sectorTag && (
                                <>
                                  <span className="truncate max-w-[120px]">{list.sectorTag}</span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span className="font-mono truncate">{list.tickers.join(', ')}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {switcherResult.truncated && (
                    <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">
                        Showing top {switcherResult.items.length} of {switcherResult.matchedCount}
                      </span>
                      <span>Type to narrow · ↑↓ Enter</span>
                    </div>
                  )}

                  {!switcherQuery.trim() && savedPeerLists.length < 10 && (
                    <>
                      <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Starter Templates
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {PEER_PRESETS.map((preset) => {
                          const cachedCount = preset.tickers.filter((t) =>
                            Boolean(cachedPeersByTicker[t]),
                          ).length;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setIsSwitcherOpen(false);
                                onOpenStudyList({
                                  tickers: preset.tickers,
                                  listId: null,
                                  mode:
                                    cachedCount === preset.tickers.length
                                      ? 'cached-only'
                                      : 'fetch-missing',
                                });
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                                {preset.label}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {cachedCount}/{preset.tickers.length} cached
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenScreenerMarket(tickers.length > 0 ? tickers : undefined)}
              data-testid="open-screener-market-btn"
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Screener Market</span>
            </button>

            {hasActiveStudy && (
              <button
                type="button"
                onClick={onToggleLauncher}
                data-testid="toggle-study-launcher-btn"
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isLauncherOpen ? 'Back to Study' : 'All Peer Lists'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Active Peer Basket + Local Storage / Backup Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div
            className={`flex flex-wrap items-center gap-2 ${
              tickers.length > 12 ? 'max-h-32 overflow-y-auto pr-1' : ''
            }`}
            data-testid="active-peer-list"
          >
            {tickers.length > 0 ? (
              <>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Active Basket ({tickers.length}):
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
                        !peer
                          ? 'bg-slate-100/70 dark:bg-slate-800/40 border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          : isFocal
                            ? 'bg-blue-50/70 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-slate-900 dark:text-slate-100'
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onFocalTickerChange(ticker)}
                        className="inline-flex items-center gap-1.5 font-medium cursor-pointer focus-visible:outline-none focus-visible:underline"
                        title={
                          peer
                            ? `${peer.companyName} · Fundamentals: ${formatFetchDateShort(
                                peer.fundamentalsFetchedAt ?? peer.fetchedAt,
                              )} · Prices: ${
                                peer.pricesFetchedAt
                                  ? formatFetchDateShort(peer.pricesFetchedAt)
                                  : 'None'
                              }${
                                guidanceByTicker[ticker]?.aiFetchedAt
                                  ? ` · Guidance: ${formatFetchDateShort(
                                      guidanceByTicker[ticker].aiFetchedAt,
                                    )}`
                                  : ''
                              }`
                            : `${ticker} · Not fetched yet`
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
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">
                          {peer ? `· ${formatFetchDateShort(peer.fetchedAt)}` : '· Not fetched'}
                        </span>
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
                <button
                  type="button"
                  onClick={() => {
                    const baseName = activeSavedList?.name || '';
                    const isReadOnlyAdminList =
                      activeSavedList?.source === 'admin' && !adminStatus.authenticated;
                    setSaveListName(
                      isReadOnlyAdminList && baseName
                        ? `${baseName.replace(/\s*\((?:Custom|Copy)\)\s*$/i, '').trim()} (Custom)`
                        : baseName,
                    );
                    setSaveListSector(activeSavedList?.sectorTag || '');
                    setIsSaveListOpen((v) => !v);
                  }}
                  data-testid="save-basket-as-list-btn"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline px-1.5 py-1 cursor-pointer whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save List</span>
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 px-1.5 py-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Clear All
                </button>
              </>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                No active study loaded — select a saved peer list below or explore Screener.in
                industries.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <span
              className="inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap"
              data-testid="local-cache-status"
            >
              <Database className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <span>
                {adminStatus.driver === 'turso' ? 'Turso DB' : 'SQLite DB'}:{' '}
                {localCacheStatus.cachedPeerCount}{' '}
                {localCacheStatus.cachedPeerCount === 1 ? 'stock' : 'stocks'} ·{' '}
                {localCacheStatus.savedListCount ?? savedPeerLists.length}{' '}
                {(localCacheStatus.savedListCount ?? savedPeerLists.length) === 1
                  ? 'list'
                  : 'lists'}
                {localCacheStatus.lastSavedAt
                  ? ` · ${formatLocalSaveTimestamp(localCacheStatus.lastSavedAt)}`
                  : ''}
              </span>
            </span>
            {unsyncedLocalCount > 0 && (
              <button
                type="button"
                onClick={onSyncLocalToDb}
                data-testid="sync-local-to-db-btn"
                title="Copy existing browser-cached stocks & peer lists into the shared Turso/SQLite database without re-fetching from Screener"
                className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-950 rounded-md whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3 h-3" aria-hidden="true" />
                <span>Sync Local ({unsyncedLocalCount}) → DB</span>
              </button>
            )}
            <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 divide-x divide-slate-200 dark:divide-slate-700 shrink-0">
              <button
                type="button"
                onClick={onSaveWorkspaceJson}
                disabled={
                  peers.length === 0 &&
                  localCacheStatus.cachedPeerCount === 0 &&
                  savedPeerLists.length === 0
                }
                data-testid="save-workspace-json-btn"
                title="Save all locally cached stocks, saved peer lists, active basket, and guidance to a portable .json workspace file"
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
            {peers.length > 0 && (
              <button
                type="button"
                onClick={onExportHtmlSnapshot}
                data-testid="share-html-snapshot-btn"
                title="Download a self-contained read-only interactive HTML report of the current basket, charts, guidance, and financials"
                className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-semibold text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Share HTML</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Save Current Basket as Named Peer List Form */}
        {isSaveListOpen && tickers.length > 0 && (
          <form
            onSubmit={handleSaveListSubmit}
            className="flex flex-wrap items-center gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md text-xs"
          >
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Save {tickers.length} tickers as Peer List:
            </span>
            <input
              type="text"
              value={saveListName}
              onChange={(e) => setSaveListName(e.target.value)}
              placeholder="List name (e.g. Value Retail Core)"
              required
              className="h-8 w-56 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              value={saveListSector}
              onChange={(e) => setSaveListSector(e.target.value)}
              placeholder="Optional sector tag"
              className="h-8 w-44 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div
              className="inline-flex items-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden"
              role="group"
              aria-label="Peer list visibility"
            >
              <button
                type="button"
                onClick={() => setSaveListVisibility('public')}
                className={`inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-semibold cursor-pointer ${
                  saveListVisibility === 'public'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Globe className="w-3 h-3" aria-hidden="true" />
                <span>Public</span>
              </button>
              <button
                type="button"
                onClick={() => setSaveListVisibility('private')}
                className={`inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-semibold cursor-pointer ${
                  saveListVisibility === 'private'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <EyeOff className="w-3 h-3" aria-hidden="true" />
                <span>Private</span>
              </button>
            </div>
            <button
              type="submit"
              disabled={!saveListName.trim()}
              className="h-8 px-3 font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded cursor-pointer"
            >
              Save to DB
            </button>
            <button
              type="button"
              onClick={() => setIsSaveListOpen(false)}
              className="h-8 px-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Pending Unfetched Tickers Banner (shown when user opens a partially cached list offline) */}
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
                {pendingTickers.length}{' '}
                {pendingTickers.length === 1 ? 'stock' : 'stocks'} in this list not fetched yet:{' '}
                <strong className="font-mono">{pendingTickers.join(', ')}</strong>.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {adminStatus.authenticated ? (
                <button
                  type="button"
                  onClick={() => onFetchMissingTickers(pendingTickers)}
                  data-testid="fetch-missing-tickers-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Request Fetch ({pendingTickers.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onFetchMissingTickers(pendingTickers)}
                    data-testid="fetch-missing-tickers-btn"
                    title="Site Admin only — unlock Admin to fetch live directly"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-800 dark:text-blue-200 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 hover:bg-blue-100/60 dark:hover:bg-blue-950 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    <span>Admin Fetch</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Inline CSV recovery prompt whenever any loaded stock has no live weekly price history */}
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
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
                  <span>Upload {p.ticker} CSV</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Dismissible Notice */}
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
              className="p-0.5 opacity-70 hover:opacity-100 rounded cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Validation or Per-Ticker Fetch Errors */}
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
                <div className="flex items-center gap-2 shrink-0 pl-5 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onRequestStockFetch(err.ticker)}
                    data-testid={`request-stock-${err.ticker}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-800 dark:text-blue-200 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3 h-3" aria-hidden="true" />
                    <span>Request Fetch</span>
                  </button>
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

        {/* Row 3: Analytical Controls Bar (only visible when studying peers) */}
        {peers.length > 0 && !isLauncherOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              {/* Timeframe Selector */}
              <div
                className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md"
                role="group"
                aria-label="Chart timeframe"
              >
                {(['1y', '3y', '5y'] as TimeframeRange[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => onTimeframeChange(tf)}
                    aria-pressed={timeframe === tf}
                    className={`px-3 py-1.5 text-xs font-semibold rounded transition-all duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none whitespace-nowrap cursor-pointer ${
                      timeframe === tf
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs scale-100 opacity-100'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 opacity-85 hover:opacity-100'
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

              {/* Independent Multi Y-Axis per Peer Toggle */}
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

            {/* Separate Granular Admin-Only Refetch Controls + Per-Domain Timestamps */}
            {(() => {
              const focusedPeer =
                (focalTicker ? peerMap.get(focalTicker) : null) ?? peers[0] ?? null;
              const focusedGuidance = focusedPeer ? guidanceByTicker[focusedPeer.ticker] : null;
              const busy = isLoading || refetchingScope !== null;
              const locked = !adminStatus.authenticated;
              return (
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  data-testid="granular-refetch-controls"
                >
                  {focusedPeer && (
                    <span
                      className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mr-1 whitespace-nowrap"
                      data-testid="focused-domain-timestamps"
                      title={`Per-domain fetch timestamps for ${focusedPeer.ticker}`}
                    >
                      {focusedPeer.ticker}: Fund{' '}
                      {formatFetchDateShort(
                        focusedPeer.fundamentalsFetchedAt ?? focusedPeer.fetchedAt,
                      )}{' '}
                      · Prices{' '}
                      {focusedPeer.pricesFetchedAt
                        ? formatFetchDateShort(focusedPeer.pricesFetchedAt)
                        : '—'}{' '}
                      · Guid{' '}
                      {focusedGuidance?.aiFetchedAt
                        ? formatFetchDateShort(focusedGuidance.aiFetchedAt)
                        : '—'}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onGranularRefetch('fundamentals')}
                    disabled={busy}
                    data-testid="refetch-fundamentals-btn"
                    title="Admin only: Refetch Screener.in financials & ratios (preserves cached weekly prices)"
                    className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                  >
                    {refetchingScope === 'fundamentals' ? (
                      <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : locked ? (
                      <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    ) : (
                      <FileBarChart2 className="w-3 h-3 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    )}
                    <span>Refetch Fundamentals</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onGranularRefetch('prices')}
                    disabled={busy}
                    data-testid="refetch-prices-btn"
                    title="Admin only: Refetch weekly prices from Yahoo / Moneycontrol / Groww (preserves Screener fundamentals)"
                    className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                  >
                    {refetchingScope === 'prices' ? (
                      <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : locked ? (
                      <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    ) : (
                      <TrendingUp className="w-3 h-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    )}
                    <span>Refetch Prices</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onGranularRefetch('guidance')}
                    disabled={busy}
                    data-testid="refetch-guidance-btn"
                    title="Admin only: Refetch AI guidance (archives previous AI snapshot & preserves manual entries)"
                    className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                  >
                    {refetchingScope === 'guidance' ? (
                      <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : locked ? (
                      <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-3 h-3 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                    )}
                    <span>Refetch Guidance</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onGranularRefetch('all')}
                    disabled={busy}
                    data-testid="refetch-all-btn"
                    title="Admin only: Refetch both Screener fundamentals and weekly prices for all active peers"
                    className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                  >
                    {refetchingScope === 'all' ? (
                      <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : locked ? (
                      <Lock className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>Refetch All</span>
                  </button>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </section>
  );
}
