import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  FileText,
  HardDrive,
  Loader2,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { formatCurrencyInr, formatPercent } from '../utils/formatters.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import {
  CONVICTION_OPTIONS,
  createEmptyThesisNote,
  getConvictionTone,
  hasThesisContent,
  STANCE_OPTIONS,
  type ConvictionLevel,
  type ResearchStance,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../utils/researchThesis.ts';
import {
  buildNotesHubRows,
  computeNotesHubSummary,
  filterAndSortNotesHubRows,
  generateGlobalNotesCsv,
  type NotesHubFilter,
  type NotesHubSort,
} from '../utils/globalNotesHub.ts';

interface GlobalNotesHubProps {
  notes: ThesisNotesMap;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onUpdateNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearNote: (ticker: string) => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onBackHome: () => void;
  activePeerCount: number;
  onBackToStudy: () => void;
  initialSelectedTicker?: string | null;
}

const FILTER_OPTIONS: Array<{ key: NotesHubFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'buy_zone', label: 'In buy zone' },
  { key: 'near_buy', label: 'Within 10% of buy' },
  { key: 'high', label: 'High conviction' },
  { key: 'bullish', label: 'Bullish' },
  { key: 'bearish', label: 'Bearish' },
];

const SORT_OPTIONS: Array<{ key: NotesHubSort; label: string }> = [
  { key: 'updated', label: 'Recently updated' },
  { key: 'buy_distance', label: 'Closest to buy zone' },
  { key: 'exit_upside', label: 'Highest exit upside' },
  { key: 'conviction', label: 'Highest conviction' },
  { key: 'ticker', label: 'Ticker (A → Z)' },
];

function formatPreview(note: StockThesisNote): string {
  const raw = note.thesis.trim() || note.catalysts.trim() || note.risks.trim();
  if (!raw) return 'No thesis text yet';
  const clean = raw.replace(/\s+/g, ' ');
  return clean.length > 78 ? `${clean.slice(0, 78)}…` : clean;
}

function getStanceTone(stance: ResearchStance): string {
  if (stance === 'Bullish') return 'text-emerald-700 dark:text-emerald-400';
  if (stance === 'Bearish') return 'text-red-700 dark:text-red-400';
  return 'text-slate-600 dark:text-slate-400';
}

export function GlobalNotesHub({
  notes,
  cachedPeersByTicker,
  guidanceByTicker,
  credibilityByTicker,
  syncStatus,
  onUpdateNote,
  onClearNote,
  onOpenTickerInStudy,
  onBackHome,
  activePeerCount,
  onBackToStudy,
  initialSelectedTicker = null,
}: GlobalNotesHubProps) {
  const [filter, setFilter] = useState<NotesHubFilter>('all');
  const [sort, setSort] = useState<NotesHubSort>('updated');
  const [search, setSearch] = useState('');
  const [selectedTicker, setSelectedTicker] = useState<string | null>(initialSelectedTicker);

  useEffect(() => {
    if (initialSelectedTicker) {
      setSelectedTicker(initialSelectedTicker);
    }
  }, [initialSelectedTicker]);
  const [addStockQuery, setAddStockQuery] = useState('');
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [confirmClearTicker, setConfirmClearTicker] = useState<string | null>(null);
  const [csvExported, setCsvExported] = useState(false);
  const [exportingPdfTicker, setExportingPdfTicker] = useState<string | null>(null);

  const allRows = useMemo(
    () => buildNotesHubRows(notes, cachedPeersByTicker),
    [notes, cachedPeersByTicker],
  );

  const summary = useMemo(() => computeNotesHubSummary(allRows), [allRows]);

  const visibleRows = useMemo(
    () => filterAndSortNotesHubRows(allRows, { filter, sort, search }),
    [allRows, filter, sort, search],
  );

  const activeTicker =
    selectedTicker && (notes[selectedTicker] || cachedPeersByTicker[selectedTicker])
      ? selectedTicker
      : visibleRows[0]?.ticker ?? null;

  const activeNote = activeTicker
    ? notes[activeTicker] ?? createEmptyThesisNote(activeTicker)
    : null;
  const activePeer = activeTicker ? cachedPeersByTicker[activeTicker] ?? null : null;
  const activeCmp =
    activePeer?.latestPrice ?? activePeer?.screener?.topRatios?.currentPrice ?? null;

  const stockPickerMatches = useMemo(() => {
    const q = addStockQuery.trim().toLowerCase();
    if (!showAddPicker) return [];
    const list = Object.values(cachedPeersByTicker);
    const filtered = q
      ? list.filter(
          (p) =>
            p.ticker.toLowerCase().includes(q) ||
            (p.companyName || '').toLowerCase().includes(q),
        )
      : list;
    return filtered
      .sort((a, b) => a.ticker.localeCompare(b.ticker))
      .slice(0, 12);
  }, [cachedPeersByTicker, addStockQuery, showAddPicker]);

  const handleExportCsv = () => {
    if (visibleRows.length === 0) return;
    const csv = generateGlobalNotesCsv(visibleRows);
    triggerCsvDownload(csv, `equitypeerpace-all-notes-${new Date().toISOString().slice(0, 10)}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  };

  const handleExportPdf = async (ticker: string) => {
    const peer = cachedPeersByTicker[ticker];
    if (!peer || exportingPdfTicker) return;
    setExportingPdfTicker(ticker);
    try {
      const { exportStockResearchMemoPdf } = await import('../utils/researchThesisPdf.ts');
      const note = notes[ticker] ?? createEmptyThesisNote(ticker);
      exportStockResearchMemoPdf({
        peer,
        note,
        guidance: guidanceByTicker[ticker] ?? null,
        credibility: credibilityByTicker[ticker] ?? null,
      });
    } finally {
      setExportingPdfTicker(null);
    }
  };

  const renderSyncBadge = () => (
    <span
      data-testid="notes-hub-sync-status"
      className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
        syncStatus === 'synced'
          ? 'text-emerald-700 dark:text-emerald-400'
          : syncStatus === 'syncing'
            ? 'text-blue-700 dark:text-blue-400'
            : syncStatus === 'error'
              ? 'text-red-700 dark:text-red-400'
              : 'text-slate-500 dark:text-slate-400'
      }`}
    >
      {syncStatus === 'syncing' ? (
        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
      ) : syncStatus === 'error' ? (
        <CloudOff className="w-3 h-3" aria-hidden="true" />
      ) : syncStatus === 'synced' ? (
        <Cloud className="w-3 h-3" aria-hidden="true" />
      ) : (
        <HardDrive className="w-3 h-3" aria-hidden="true" />
      )}
      <span>
        {syncStatus === 'syncing'
          ? 'Syncing…'
          : syncStatus === 'synced'
            ? 'Cloud synced'
            : syncStatus === 'error'
              ? 'Sync error'
              : 'Saved locally'}
      </span>
    </span>
  );

  return (
    <section
      data-testid="global-notes-hub"
      aria-label="Global stock notes and buy-zone hub"
      className="space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Home</span>
            </button>
            {activePeerCount > 0 && (
              <>
                <span className="text-slate-300 dark:text-slate-700">/</span>
                <button
                  type="button"
                  onClick={onBackToStudy}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Back to Active Study ({activePeerCount})
                </button>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Notes &amp; Buy-Zone Hub
            </h1>
            {renderSyncBadge()}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track conviction, buy zones, exit targets, and research memos across every stock you annotate—regardless of peer list.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            data-testid="notes-hub-add-stock-btn"
            onClick={() => setShowAddPicker((prev) => !prev)}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Stock Note</span>
          </button>
          <button
            type="button"
            data-testid="notes-hub-export-csv-btn"
            disabled={visibleRows.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap disabled:cursor-not-allowed"
          >
            {csvExported ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Exported</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export CSV</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick Add Stock Picker */}
      {showAddPicker && (
        <div
          data-testid="notes-hub-stock-picker"
          className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-md p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Start or edit a note for any cached stock
            </span>
            <button
              type="button"
              onClick={() => setShowAddPicker(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Close stock picker"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={addStockQuery}
              onChange={(e) => setAddStockQuery(e.target.value)}
              data-testid="notes-hub-picker-input"
              placeholder="Search ticker or company name (e.g., TCS, HDFCBANK, DIVISLAB)..."
              autoFocus
              className="w-full h-8 pl-8 pr-3 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {stockPickerMatches.length === 0 ? (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                No matching cached stocks found.
              </span>
            ) : (
              stockPickerMatches.map((peer) => {
                const existing = notes[peer.ticker] && hasThesisContent(notes[peer.ticker]);
                return (
                  <button
                    key={peer.ticker}
                    type="button"
                    onClick={() => {
                      setSelectedTicker(peer.ticker);
                      setShowAddPicker(false);
                      setAddStockQuery('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded border cursor-pointer transition-colors ${
                      existing
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="font-mono font-semibold">{peer.ticker}</span>
                    <span className="text-slate-500 dark:text-slate-400 truncate max-w-[120px]">
                      {peer.companyName}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Noted Stocks
          </div>
          <div
            data-testid="notes-hub-kpi-total"
            className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
          >
            {summary.totalNoted}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            In Buy Zone
          </div>
          <div
            data-testid="notes-hub-kpi-buy-zone"
            className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
          >
            {summary.inBuyZoneCount}
          </div>
          {summary.nearBuyCount > 0 && (
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              +{summary.nearBuyCount} within 10%
            </div>
          )}
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            High Conviction
          </div>
          <div className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400 mt-0.5">
            {summary.highConvictionCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Avg Exit Upside
          </div>
          <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            {summary.avgExitUpsidePct !== null
              ? formatPercent(summary.avgExitUpsidePct, 1, true)
              : '—'}
          </div>
        </div>
      </div>

      {/* Filter & Sort Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
          <div className="relative sm:w-64 shrink-0">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-testid="notes-hub-search"
              placeholder="Search ticker, thesis, catalysts..."
              className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  aria-pressed={active}
                  data-testid={`notes-hub-filter-${opt.key}`}
                  className={`h-7 px-2.5 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span>Sort:</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as NotesHubSort)}
            data-testid="notes-hub-sort"
            className="h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Main Split: Cross-Basket List + Inline Editor */}
      {allRows.length === 0 && !activeNote ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-10 text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center">
            <StickyNote className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              No stock notes saved yet
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Add your first conviction rating, buy zone, exit target, or research memo for any cached stock right here—or click the note icon next to any company inside Peer Matrix.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddPicker(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add First Stock Note</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Table (Desktop) & Cards (Mobile) */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
            {visibleRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No noted stocks match your current filter.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setFilter('all');
                    setSearch('');
                  }}
                  className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleRows.map((row) => {
                    const isSelected = row.ticker === activeTicker;
                    return (
                      <div
                        key={row.ticker}
                        onClick={() => {
                          setConfirmClearTicker(null);
                          setSelectedTicker(row.ticker);
                        }}
                        className={`p-3.5 space-y-2 cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/55 dark:bg-blue-950/35 border-l-2 border-l-blue-600'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                                {row.ticker}
                              </span>
                              {row.note.conviction !== 'None' && (
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${getConvictionTone(
                                    row.note.conviction,
                                  )}`}
                                >
                                  {row.note.conviction}
                                </span>
                              )}
                              <span
                                className={`text-[11px] font-semibold ${getStanceTone(
                                  row.note.stance,
                                )}`}
                              >
                                {row.note.stance}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {row.companyName}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {formatCurrencyInr(row.cmp, 0)}
                            </div>
                            {row.inBuyZone && (
                              <span className="text-[10px] font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                                In Buy Zone
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          <span>
                            Buy:{' '}
                            {row.note.targetBuyPrice !== null
                              ? `₹${row.note.targetBuyPrice.toLocaleString('en-IN')}${
                                  row.buyDistancePct !== null
                                    ? ` (${formatPercent(row.buyDistancePct, 1, true)})`
                                    : ''
                                }`
                              : '—'}
                          </span>
                          <span>
                            Exit:{' '}
                            {row.note.targetExitPrice !== null
                              ? `₹${row.note.targetExitPrice.toLocaleString('en-IN')}${
                                  row.exitUpsidePct !== null
                                    ? ` (${formatPercent(row.exitUpsidePct, 1, true)})`
                                    : ''
                                }`
                              : '—'}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                          {formatPreview(row.note)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto screener-scroll">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <th className="py-2.5 pl-4 pr-2 text-left font-semibold whitespace-nowrap">
                          Stock
                        </th>
                        <th className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                          Conviction
                        </th>
                        <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                          CMP
                        </th>
                        <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                          Buy Zone
                        </th>
                        <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                          Exit Target
                        </th>
                        <th className="py-2.5 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                          Open
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {visibleRows.map((row) => {
                        const isSelected = row.ticker === activeTicker;
                        return (
                          <tr
                            key={row.ticker}
                            onClick={() => {
                              setConfirmClearTicker(null);
                              setSelectedTicker(row.ticker);
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-blue-50/55 dark:bg-blue-950/35'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td
                              className={`py-2.5 pl-4 pr-2 ${
                                isSelected
                                  ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5'
                                  : ''
                              }`}
                            >
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                  {row.ticker}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold ${getStanceTone(
                                    row.note.stance,
                                  )}`}
                                >
                                  {row.note.stance}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                                {formatPreview(row.note)}
                              </div>
                            </td>

                            <td className="py-2.5 px-2 whitespace-nowrap">
                              {row.note.conviction !== 'None' ? (
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded border ${getConvictionTone(
                                    row.note.conviction,
                                  )}`}
                                >
                                  {row.note.conviction}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {formatCurrencyInr(row.cmp, 0)}
                            </td>

                            <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                              {row.note.targetBuyPrice !== null ? (
                                <>
                                  <div
                                    className={`font-semibold ${
                                      row.inBuyZone
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-slate-800 dark:text-slate-200'
                                    }`}
                                  >
                                    ₹{row.note.targetBuyPrice.toLocaleString('en-IN')}
                                  </div>
                                  <div
                                    className={`text-[10px] ${
                                      row.inBuyZone
                                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                        : row.isNearBuyZone
                                          ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                          : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                  >
                                    {row.inBuyZone
                                      ? 'In Buy Zone'
                                      : row.buyDistancePct !== null
                                        ? formatPercent(row.buyDistancePct, 1, true)
                                        : '—'}
                                  </div>
                                </>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                              {row.note.targetExitPrice !== null ? (
                                <>
                                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                                    ₹{row.note.targetExitPrice.toLocaleString('en-IN')}
                                  </div>
                                  {row.exitUpsidePct !== null && (
                                    <div
                                      className={`text-[10px] font-semibold ${
                                        row.exitUpsidePct >= 0
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-red-700 dark:text-red-400'
                                      }`}
                                    >
                                      {formatPercent(row.exitUpsidePct, 1, true)}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenTickerInStudy(row.ticker);
                                }}
                                title={`Open ${row.ticker} in full study workspace`}
                                className="inline-flex items-center gap-1 h-6 px-2 text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                <span>Study</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Right: Live Memo Editor */}
          {activeTicker && activeNote && (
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

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenTickerInStudy(activeTicker)}
                    className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Study</span>
                  </button>
                  {activePeer && (
                    <button
                      type="button"
                      disabled={exportingPdfTicker === activeTicker}
                      onClick={() => void handleExportPdf(activeTicker)}
                      title="Export one-page Research Memo PDF"
                      className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 rounded cursor-pointer disabled:opacity-60"
                    >
                      {exportingPdfTicker === activeTicker ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <FileText className="w-3 h-3" />
                      )}
                      <span>PDF</span>
                    </button>
                  )}
                  {hasThesisContent(activeNote) &&
                    (confirmClearTicker === activeTicker ? (
                      <div className="inline-flex items-center gap-1 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded px-1.5 h-7">
                        <span className="text-[10px] font-semibold text-red-700 dark:text-red-300">
                          Clear?
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onClearNote(activeTicker);
                            setConfirmClearTicker(null);
                            if (selectedTicker === activeTicker) setSelectedTicker(null);
                          }}
                          className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearTicker(null)}
                          className="px-1 py-0.5 text-[10px] text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearTicker(activeTicker)}
                        title={`Delete note for ${activeTicker}`}
                        className="inline-flex items-center h-7 px-2 text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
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
                      className="w-full h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                      className="w-full h-8 px-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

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
                      onChange={(e) =>
                        onUpdateNote(activeTicker, { catalysts: e.target.value })
                      }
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
          )}
        </div>
      )}
    </section>
  );
}
