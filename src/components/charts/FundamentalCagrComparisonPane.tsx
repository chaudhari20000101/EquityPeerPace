import { memo, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ChevronDown, ChevronRight, Download, Info } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import {
  computeFundamentalCagrComparison,
  generateFundamentalCagrCsv,
  getFundamentalCagrMetricLabel,
  sortFundamentalCagrEntries,
  type FundamentalCagrMetric,
  type FundamentalCagrPeerEntry,
  type FundamentalCagrSortMode,
} from '../../utils/fundamentalCagrComparison.ts';
import { formatPercent } from '../../utils/formatters.ts';
import { FundamentalCagrTable, FundamentalCagrTooltip } from './FundamentalCagrDetails.tsx';

interface FundamentalCagrComparisonPaneProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  isDark: boolean;
  onSelectFocalTicker?: (ticker: string) => void;
}

const METRIC_OPTIONS: { id: FundamentalCagrMetric; label: string }[] = [
  { id: 'revenue', label: 'Revenue' },
  { id: 'pat', label: 'PAT' },
];

const SORT_OPTIONS: { id: FundamentalCagrSortMode; label: string }[] = [
  { id: 'basket', label: 'Basket' },
  { id: 'cagr3y_desc', label: '3Y ↓' },
  { id: 'cagr5y_desc', label: '5Y ↓' },
  { id: 'accel_desc', label: 'Accel ↓' },
];

export const FundamentalCagrComparisonPane = memo(function FundamentalCagrComparisonPane({
  peers,
  focalTicker,
  isDark,
  onSelectFocalTicker,
}: FundamentalCagrComparisonPaneProps) {
  const [metric, setMetric] = useState<FundamentalCagrMetric>('revenue');
  const [sortMode, setSortMode] = useState<FundamentalCagrSortMode>('cagr3y_desc');
  const [isMinimized, setIsMinimized] = useState(false);

  const metricLabel = getFundamentalCagrMetricLabel(metric);
  const comparison = useMemo(
    () => computeFundamentalCagrComparison(peers, metric),
    [peers, metric],
  );
  const sortedEntries = useMemo(
    () => sortFundamentalCagrEntries(comparison.entries, sortMode),
    [comparison.entries, sortMode],
  );

  const chartData = useMemo(
    () =>
      sortedEntries.map((entry) => ({
        ...entry,
        cagr3yPlot: entry.cagr3yPct,
        cagr5yPlot: entry.cagr5yPct,
      })),
    [sortedEntries],
  );

  const omittedNotes = useMemo(() => {
    const notes: string[] = [];
    for (const e of sortedEntries) {
      if (e.cagr3yPct === null && e.cagr5yPct === null) {
        notes.push(`${e.ticker}: 3Y/5Y unavailable (${e.unavailableReason3y ?? e.unavailableReason5y})`);
      } else if (e.cagr5yPct === null && e.unavailableReason5y) {
        notes.push(`${e.ticker} 5Y: ${e.unavailableReason5y}`);
      } else if (e.cagr3yPct === null && e.unavailableReason3y) {
        notes.push(`${e.ticker} 3Y: ${e.unavailableReason3y}`);
      }
    }
    return notes;
  }, [sortedEntries]);

  const handleExportCsv = () => {
    if (sortedEntries.length === 0) return;
    const csv = generateFundamentalCagrCsv(sortedEntries, metric);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const datePart = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `equitypeerpace-${metric}-cagr-${datePart}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (peers.length === 0) return null;

  const bar3yColor = metric === 'revenue'
    ? (isDark ? '#A78BFA' : '#6D28D9')
    : (isDark ? '#FBBF24' : '#B45309');
  const bar3yMuted = metric === 'revenue'
    ? (isDark ? '#8B5CF6' : '#A78BFA')
    : (isDark ? '#F59E0B' : '#FBBF24');
  const bar5yColor = metric === 'revenue'
    ? (isDark ? '#2DD4BF' : '#0F766E')
    : (isDark ? '#38BDF8' : '#0369A1');
  const bar5yMuted = metric === 'revenue'
    ? (isDark ? '#14B8A6' : '#5EEAD4')
    : (isDark ? '#0EA5E9' : '#7DD3FC');
  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const tickFill = isDark ? '#94A3B8' : '#64748B';

  return (
    <div
      id="chart-pane-rev-pat-cagr"
      data-testid="rev-pat-cagr-comparison-pane"
      className="scroll-mt-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setIsMinimized((v) => !v)}
            aria-expanded={!isMinimized}
            data-testid="rev-pat-cagr-minimize-btn"
            title={isMinimized ? 'Expand Revenue/PAT CAGR pane' : 'Minimize Revenue/PAT CAGR pane'}
            className="p-1.5 sm:p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer shrink-0"
          >
            {isMinimized ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <BarChart3
            className={`w-4 h-4 shrink-0 ${
              metric === 'revenue'
                ? 'text-violet-700 dark:text-violet-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
            aria-hidden="true"
          />
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
            {metricLabel.short} CAGR Comparison (3-Year vs. 5-Year)
          </h2>
          <span className="hidden md:inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-400 ml-2">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: bar3yColor }} />
              3Y CAGR
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: bar5yColor }} />
              5Y CAGR
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Select CAGR metric"
            className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5"
          >
            {METRIC_OPTIONS.map((opt) => {
              const active = metric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`rev-pat-cagr-metric-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => setMetric(opt.id)}
                  className={`px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer ${
                    active
                      ? opt.id === 'revenue'
                        ? 'bg-violet-700 text-white dark:bg-violet-600'
                        : 'bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Sort Revenue and PAT CAGR peers"
            className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5"
          >
            {SORT_OPTIONS.map((opt) => {
              const active = sortMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`rev-pat-cagr-sort-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => setSortMode(opt.id)}
                  className={`px-2 py-1.5 sm:py-1 text-[11px] font-semibold rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            data-testid="rev-pat-cagr-export-csv-btn"
            disabled={!comparison.hasAnyData}
            title={`Export 3Y and 5Y ${metricLabel.short} CAGR comparison as CSV`}
            className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {/* Summary Median Strip */}
          <div className="px-4 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/25 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <div className="flex items-start gap-1.5 min-w-0">
              <Info className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Annual reported {metricLabel.full} from Screener Profit &amp; Loss (excludes TTM &amp; non-positive base/end years).
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums" aria-live="polite">
              <span data-testid="rev-pat-cagr-median-3y">
                Med 3Y:{' '}
                <strong
                  className={
                    metric === 'revenue'
                      ? 'text-violet-700 dark:text-violet-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }
                >
                  {comparison.median3yPct !== null ? formatPercent(comparison.median3yPct, 1, true) : '—'}
                </strong>
                <span className="text-slate-400 dark:text-slate-500"> ({comparison.valid3yCount}/{peers.length})</span>
              </span>
              <span data-testid="rev-pat-cagr-median-5y">
                Med 5Y:{' '}
                <strong
                  className={
                    metric === 'revenue'
                      ? 'text-teal-700 dark:text-teal-400'
                      : 'text-sky-700 dark:text-sky-400'
                  }
                >
                  {comparison.median5yPct !== null ? formatPercent(comparison.median5yPct, 1, true) : '—'}
                </strong>
                <span className="text-slate-400 dark:text-slate-500"> ({comparison.valid5yCount}/{peers.length})</span>
              </span>
            </div>
          </div>

          {!comparison.hasAnyData ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Not enough positive annual {metricLabel.short} history (3 or 5 fiscal years) to plot CAGR for the currently visible peers.
            </div>
          ) : (
            <div className="p-3 sm:p-4 space-y-3">
              <div className="h-[250px] sm:h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 10, right: 16, left: 2, bottom: chartData.length > 8 ? 28 : 8 }}
                    barGap={4}
                    onClick={(state) => {
                      const clickedTicker = (state as { activeLabel?: string } | null)?.activeLabel;
                      if (clickedTicker && onSelectFocalTicker) {
                        onSelectFocalTicker(clickedTicker);
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="ticker"
                      tick={{
                        fontSize: 11,
                        fill: tickFill,
                        fontFamily: 'IBM Plex Mono',
                      }}
                      interval={0}
                      angle={chartData.length > 8 ? -32 : 0}
                      textAnchor={chartData.length > 8 ? 'end' : 'middle'}
                      height={chartData.length > 8 ? 50 : 28}
                      axisLine={{ stroke: isDark ? '#334155' : '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      width={52}
                      tickFormatter={(v) => `${v}%`}
                      tick={{
                        fontSize: 11,
                        fill: tickFill,
                        fontFamily: 'IBM Plex Mono',
                      }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ReferenceLine y={0} stroke={isDark ? '#64748B' : '#94A3B8'} strokeWidth={1.2} />
                    {comparison.median3yPct !== null && (
                      <ReferenceLine
                        y={comparison.median3yPct}
                        stroke={bar3yColor}
                        strokeDasharray="4 4"
                        strokeOpacity={0.6}
                      />
                    )}
                    {comparison.median5yPct !== null && (
                      <ReferenceLine
                        y={comparison.median5yPct}
                        stroke={bar5yColor}
                        strokeDasharray="4 4"
                        strokeOpacity={0.6}
                      />
                    )}
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.04)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const entry = payload[0].payload as FundamentalCagrPeerEntry;
                        return (
                          <FundamentalCagrTooltip
                            entry={entry}
                            metricLabelShort={metricLabel.short}
                            bar3yColor={bar3yColor}
                            bar5yColor={bar5yColor}
                          />
                        );
                      }}
                    />
                    <Bar dataKey="cagr3yPlot" name={`3Y ${metricLabel.short} CAGR %`} radius={[3, 3, 0, 0]} maxBarSize={28}>
                      {chartData.map((entry) => {
                        const isFocal = focalTicker === entry.ticker;
                        return (
                          <Cell
                            key={`3y-${metric}-${entry.ticker}`}
                            fill={isFocal || !focalTicker ? bar3yColor : bar3yMuted}
                            fillOpacity={isFocal || !focalTicker ? 1 : 0.72}
                            cursor={onSelectFocalTicker ? 'pointer' : undefined}
                          />
                        );
                      })}
                    </Bar>
                    <Bar dataKey="cagr5yPlot" name={`5Y ${metricLabel.short} CAGR %`} radius={[3, 3, 0, 0]} maxBarSize={28}>
                      {chartData.map((entry) => {
                        const isFocal = focalTicker === entry.ticker;
                        return (
                          <Cell
                            key={`5y-${metric}-${entry.ticker}`}
                            fill={isFocal || !focalTicker ? bar5yColor : bar5yMuted}
                            fillOpacity={isFocal || !focalTicker ? 1 : 0.72}
                            cursor={onSelectFocalTicker ? 'pointer' : undefined}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <FundamentalCagrTable
                entries={sortedEntries}
                metric={metric}
                metricLabel={metricLabel}
                focalTicker={focalTicker}
                omittedNotes={omittedNotes}
                onSelectFocalTicker={onSelectFocalTicker}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
});
