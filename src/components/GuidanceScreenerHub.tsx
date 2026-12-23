import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Loader2,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ThesisNotesMap } from '../utils/researchThesis.ts';
import {
  computeGuidanceScreenerSummary,
  filterAndSortGuidanceScreenerRows,
  HIGH_HIT_MIN_EVALUATED,
  HIGH_HIT_RATE_THRESHOLD,
  type GuidanceScreenerFilter,
  type GuidanceScreenerRow,
  type GuidanceScreenerSort,
} from '../utils/guidanceScreener.ts';
import type { CompanyPeerData, ManagementGuidance, SavedPeerList } from '../types/financial.ts';
import { GuidanceScreenerResults } from './screener/GuidanceScreenerResults.tsx';

const FundamentalScreenerView = lazy(() =>
  import('./FundamentalScreenerView.tsx').then((m) => ({
    default: m.FundamentalScreenerView,
  })),
);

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
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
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
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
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
        <Suspense
          fallback={
            <div
              role="status"
              aria-live="polite"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md py-16 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400"
            >
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Loading fundamental screener…</span>
            </div>
          }
        >
          <FundamentalScreenerView
            cachedPeersByTicker={cachedPeersByTicker}
            guidedTickers={guidedTickers}
            notes={notes}
            onOpenTickerInStudy={onOpenTickerInStudy}
            onOpenTickersInStudy={onOpenTickersInStudy}
            onSavePeerList={onSavePeerList}
            onAddTickerToNotes={onAddTickerToNotes}
          />
        </Suspense>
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
                  className={`h-8 sm:h-7 px-2.5 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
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
          <GuidanceScreenerResults
            rows={visibleRows}
            notes={notes}
            onOpenTickerInStudy={onOpenTickerInStudy}
            onAddTickerToNotes={onAddTickerToNotes}
          />
        )}
      </div>
        </>
      )}
    </section>
  );
}
