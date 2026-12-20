import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  Loader2,
  Search,
  StickyNote,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatCrores, formatCurrencyInr } from '../utils/formatters.ts';
import { hasThesisContent, type ThesisNotesMap } from '../utils/researchThesis.ts';
import {
  computeGuidanceScreenerSummary,
  filterAndSortGuidanceScreenerRows,
  HIGH_HIT_MIN_EVALUATED,
  HIGH_HIT_RATE_THRESHOLD,
  isGuidanceRaised,
  isHighHitRate,
  type GuidanceScreenerFilter,
  type GuidanceScreenerRow,
  type GuidanceScreenerSort,
} from '../utils/guidanceScreener.ts';

import type { CompanyPeerData, ManagementGuidance, SavedPeerList } from '../types/financial.ts';
import { FundamentalScreenerView } from './FundamentalScreenerView.tsx';

type ScreenerMode = 'guidance' | 'fundamentals';

interface GuidanceScreenerHubProps {
  notes: ThesisNotesMap;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  activePeerCount: number;
  onBackHome: () => void;
  onBackToStudy: () => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onOpenTickersInStudy?: (tickers: string[]) => void;
  onSavePeerList?: (payload: {
    name: string;
    tickers: string[];
    sectorTag?: string;
  }) => SavedPeerList | null | void;
  onAddTickerToNotes: (ticker: string) => void;
}

const FILTER_OPTIONS: Array<{ key: GuidanceScreenerFilter; label: string }> = [
  { key: 'all', label: 'All guided' },
  { key: 'raised', label: 'Guidance raised' },
  { key: 'high_hit', label: `High hit rate (≥${HIGH_HIT_RATE_THRESHOLD}%)` },
  { key: 'raised_and_high', label: 'Raised + High hit' },
  { key: 'conservative', label: 'Conservative' },
  { key: 'lowered', label: 'Guidance lowered' },
];

const SORT_OPTIONS: Array<{ key: GuidanceScreenerSort; label: string }> = [
  { key: 'raised_first', label: 'Raised first' },
  { key: 'hit_rate', label: 'Highest hit rate' },
  { key: 'evaluated', label: 'Most evaluated' },
  { key: 'mcap', label: 'Market cap' },
  { key: 'updated', label: 'Recently updated' },
  { key: 'ticker', label: 'Ticker (A → Z)' },
];

function renderTrendBadge(row: GuidanceScreenerRow) {
  if (isGuidanceRaised(row)) {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
        Raised
      </span>
    );
  }
  if (row.netRevisionTrend === 'lowered' || row.latestSalesDirection === 'lowered') {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 whitespace-nowrap">
        <ArrowDownRight className="w-3 h-3" aria-hidden="true" />
        Lowered
      </span>
    );
  }
  if (row.netRevisionTrend === 'steady') {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 whitespace-nowrap">
        <ArrowRight className="w-3 h-3" aria-hidden="true" />
        Steady
      </span>
    );
  }
  return <span className="text-[11px] text-slate-400">—</span>;
}

function formatSalesGuide(row: GuidanceScreenerRow): string {
  if (row.latestSalesGrowthLow === null && row.latestSalesGrowthHigh === null) return '—';
  const lo = row.latestSalesGrowthLow;
  const hi = row.latestSalesGrowthHigh;
  if (lo !== null && hi !== null && lo !== hi) return `${lo}–${hi}%`;
  return `${(lo ?? hi)!}%`;
}

export function GuidanceScreenerHub({
  notes,
  cachedPeersByTicker,
  guidanceByTicker,
  activePeerCount,
  onBackHome,
  onBackToStudy,
  onOpenTickerInStudy,
  onOpenTickersInStudy,
  onSavePeerList,
  onAddTickerToNotes,
}: GuidanceScreenerHubProps) {
  const [mode, setMode] = useState<ScreenerMode>('guidance');
  const [rows, setRows] = useState<GuidanceScreenerRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<GuidanceScreenerFilter>('all');
  const [sort, setSort] = useState<GuidanceScreenerSort>('raised_first');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadScreener() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/guidance/screener');
        if (!res.ok) {
          throw new Error(`Failed to load guidance screener (${res.status}).`);
        }
        const data = (await res.json()) as { rows?: GuidanceScreenerRow[] };
        if (!cancelled) {
          setRows(Array.isArray(data.rows) ? data.rows : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load guidance screener.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void loadScreener();
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => computeGuidanceScreenerSummary(rows), [rows]);
  const visibleRows = useMemo(
    () => filterAndSortGuidanceScreenerRows(rows, { filter, sort, search }),
    [rows, filter, sort, search],
  );
  const guidedTickers = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) set.add(row.ticker);
    for (const [ticker, guidance] of Object.entries(guidanceByTicker)) {
      if ((guidance?.entries?.length ?? 0) > 0) set.add(ticker);
    }
    return set;
  }, [rows, guidanceByTicker]);

  return (
    <section
      data-testid="guidance-screener-hub"
      aria-label="Guidance raised and hit-rate screener"
      className="space-y-4"
    >
      {/* Header */}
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
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {mode === 'guidance' ? 'Guidance Screener' : 'Fundamental Screener'}
            </h1>
            <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === 'guidance'
              ? `Find cached companies with raised management guidance and high historical hit rates (≥${HIGH_HIT_RATE_THRESHOLD}% across ${HIGH_HIT_MIN_EVALUATED}+ evaluated periods).`
              : 'Screen all cached NSE/BSE stocks instantaneously by Market Cap, P/E, RoCE, ROE, daily move, and guidance coverage.'}
          </p>
        </div>

        {/* Mode Toggle */}
        <div
          className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md self-start sm:self-end shrink-0"
          role="tablist"
          aria-label="Screener mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'guidance'}
            data-testid="screener-mode-guidance"
            onClick={() => setMode('guidance')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'guidance'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Guidance
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'fundamentals'}
            data-testid="screener-mode-fundamentals"
            onClick={() => setMode('fundamentals')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'fundamentals'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Fundamentals
          </button>
        </div>
      </div>

      {mode === 'fundamentals' ? (
        <FundamentalScreenerView
          cachedPeersByTicker={cachedPeersByTicker}
          guidedTickers={guidedTickers}
          notes={notes}
          onOpenTickerInStudy={onOpenTickerInStudy}
          onOpenTickersInStudy={onOpenTickersInStudy}
          onSavePeerList={onSavePeerList}
          onAddTickerToNotes={onAddTickerToNotes}
        />
      ) : (
        <>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Guided Stocks
          </div>
          <div
            data-testid="screener-kpi-total"
            className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
          >
            {summary.totalGuided}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Guidance Raised
          </div>
          <div
            data-testid="screener-kpi-raised"
            className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
          >
            {summary.raisedCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            High Hit Rate (≥{HIGH_HIT_RATE_THRESHOLD}%)
          </div>
          <div
            data-testid="screener-kpi-high-hit"
            className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400 mt-0.5"
          >
            {summary.highHitCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Raised + High Hit
          </div>
          <div
            data-testid="screener-kpi-combo"
            className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5"
          >
            {summary.raisedAndHighCount}
          </div>
        </div>
      </div>

      {/* Filters & Sort */}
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
              data-testid="screener-search"
              placeholder="Search ticker, company, style..."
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
                  data-testid={`screener-filter-${opt.key}`}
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
            onChange={(e) => setSort(e.target.value as GuidanceScreenerSort)}
            data-testid="screener-sort"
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

      {/* Results */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
        {isLoading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Loading guidance signals…</span>
          </div>
        ) : error ? (
          <div className="py-12 px-4 text-center text-xs text-red-700 dark:text-red-400">
            {error}
          </div>
        ) : rows.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              No guidance records cached yet
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Open a peer study and extract or import management guidance to see raised targets and hit-rate rankings across your entire watchlist.
            </p>
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No stocks match this filter.{' '}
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
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {visibleRows.map((row) => {
                const hasNote = Boolean(notes[row.ticker] && hasThesisContent(notes[row.ticker]));
                return (
                  <div key={row.ticker} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                            {row.ticker}
                          </span>
                          {renderTrendBadge(row)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {row.companyName}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div
                          className={`text-sm font-bold ${
                            isHighHitRate(row)
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {row.hitRatePct !== null ? `${row.hitRatePct}%` : '—'}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {row.evaluatedCount > 0
                            ? `${row.beatCount}B / ${row.inRangeCount}I / ${row.missedCount}M`
                            : 'Unrated'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      <span>CMP {formatCurrencyInr(row.cmp, 0)}</span>
                      <span>Sales Guide {formatSalesGuide(row)}</span>
                      <span className="font-sans">{row.managementStyle}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenTickerInStudy(row.ticker)}
                        className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 rounded cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open Study</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddTickerToNotes(row.ticker)}
                        className="flex-1 inline-flex items-center justify-center gap-1 h-8 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded cursor-pointer"
                      >
                        <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{hasNote ? 'Edit Note' : 'Add to Notes'}</span>
                      </button>
                    </div>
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
                      Guidance Trend
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      Hit Rate
                    </th>
                    <th className="py-2.5 px-2 text-left font-semibold whitespace-nowrap">
                      Style
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      Sales Guide
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      CMP
                    </th>
                    <th className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                      MCap
                    </th>
                    <th className="py-2.5 pl-2 pr-4 text-right font-semibold whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleRows.map((row) => {
                    const hasNote = Boolean(
                      notes[row.ticker] && hasThesisContent(notes[row.ticker]),
                    );
                    return (
                      <tr
                        key={row.ticker}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 pl-4 pr-2">
                          <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {row.ticker}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                            {row.companyName}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">{renderTrendBadge(row)}</td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={`font-bold ${
                              isHighHitRate(row)
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {row.hitRatePct !== null ? `${row.hitRatePct}%` : '—'}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {row.evaluatedCount > 0
                              ? `${row.beatCount}B/${row.inRangeCount}I/${row.missedCount}M`
                              : 'Unrated'}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {row.managementStyle}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {formatSalesGuide(row)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {formatCurrencyInr(row.cmp, 0)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatCrores(row.marketCapCr, 0)}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`screener-open-study-${row.ticker}`}
                              onClick={() => onOpenTickerInStudy(row.ticker)}
                              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              <span>Open Study</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`screener-add-note-${row.ticker}`}
                              onClick={() => onAddTickerToNotes(row.ticker)}
                              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer"
                            >
                              <StickyNote className="w-3 h-3" aria-hidden="true" />
                              <span>{hasNote ? 'Edit Note' : 'Add to Notes'}</span>
                            </button>
                          </div>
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
        </>
      )}
    </section>
  );
}
