import { memo, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, ChevronDown, ChevronRight, Download } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import { getPeerColor } from '../../utils/formatters.ts';
import {
  buildCapitalReturnTrendSeries,
  computeCapitalReturnComparison,
  generateCapitalReturnCsv,
  type CapitalReturnMetric,
} from '../../utils/capitalReturnTrend.ts';
import {
  CapitalReturnSummaryTable,
  CapitalReturnTooltip,
} from './CapitalReturnDetails.tsx';

interface CapitalReturnTrendPaneProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  isDark: boolean;
  onSelectFocalTicker?: (ticker: string) => void;
}

export const CapitalReturnTrendPane = memo(function CapitalReturnTrendPane({
  peers,
  focalTicker,
  isDark,
  onSelectFocalTicker,
}: CapitalReturnTrendPaneProps) {
  const [viewMode, setViewMode] = useState<'trend' | 'compare'>('trend');
  const [metric, setMetric] = useState<CapitalReturnMetric>('roce');
  const [isMinimized, setIsMinimized] = useState(false);

  const comparison = useMemo(() => computeCapitalReturnComparison(peers, 10), [peers]);

  const trendSeries = useMemo(
    () => buildCapitalReturnTrendSeries(comparison.summaries, metric, 10),
    [comparison.summaries, metric],
  );

  const compareSeries = useMemo(
    () =>
      comparison.summaries
        .filter((s) => s.latestRoce !== null || s.latestRoe !== null)
        .map((s) => ({
          ticker: s.ticker,
          ROCE: s.latestRoce,
          ROE: s.latestRoe,
        })),
    [comparison.summaries],
  );

  const activeMedian = metric === 'roce' ? comparison.medianRoce : comparison.medianRoe;

  const handleExportCsv = () => {
    if (!comparison.hasAnyData) return;
    const csv = generateCapitalReturnCsv(comparison.summaries, metric);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `equitypeerpace-roe-roce-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (peers.length === 0) return null;

  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const tickFill = isDark ? '#94A3B8' : '#64748B';
  const roceBarFill = isDark ? '#38BDF8' : '#0284C7';
  const roeBarFill = isDark ? '#A78BFA' : '#7C3AED';
  const medianStroke = isDark ? '#FBBF24' : '#D97706';

  return (
    <article
      id="chart-pane-capital-return"
      data-testid="capital-return-trend-pane"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden scroll-mt-28"
    >
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-expanded={!isMinimized}
            aria-label={
              isMinimized
                ? 'Expand ROE and ROCE trend pane'
                : 'Collapse ROE and ROCE trend pane'
            }
            onClick={() => setIsMinimized((v) => !v)}
            className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {isMinimized ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <Activity className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              Capital Return · ROE &amp; ROCE Multi-Year Trend
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Annual return on capital employed vs. equity with basket medians and 3Y/5Y averages
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="capital-return-median-roce"
            className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800 rounded whitespace-nowrap"
          >
            Med ROCE: {comparison.medianRoce !== null ? `${comparison.medianRoce.toFixed(1)}%` : '—'} ({comparison.validRoceCount}/{comparison.summaries.length})
          </span>
          <span
            data-testid="capital-return-median-roe"
            className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-violet-50 dark:bg-violet-950/40 text-violet-800 dark:text-violet-200 border border-violet-200 dark:border-violet-800 rounded whitespace-nowrap"
          >
            Med ROE: {comparison.medianRoe !== null ? `${comparison.medianRoe.toFixed(1)}%` : '—'} ({comparison.validRoeCount}/{comparison.summaries.length})
          </span>

          <div
            className="inline-flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700"
            role="group"
            aria-label="ROE and ROCE chart mode"
          >
            <button
              type="button"
              data-testid="capital-return-mode-trend"
              aria-pressed={viewMode === 'trend'}
              onClick={() => setViewMode('trend')}
              className={`h-8 sm:h-6 px-2.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                viewMode === 'trend'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Peer Trend
            </button>
            <button
              type="button"
              data-testid="capital-return-mode-compare"
              aria-pressed={viewMode === 'compare'}
              onClick={() => setViewMode('compare')}
              className={`h-8 sm:h-6 px-2.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                viewMode === 'compare'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              ROCE vs ROE
            </button>
          </div>

          {viewMode === 'trend' && (
            <div
              className="inline-flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700"
              role="group"
              aria-label="Capital return metric"
            >
              <button
                type="button"
                data-testid="capital-return-metric-roce"
                aria-pressed={metric === 'roce'}
                onClick={() => setMetric('roce')}
                className={`h-8 sm:h-6 px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  metric === 'roce'
                    ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                ROCE
              </button>
              <button
                type="button"
                data-testid="capital-return-metric-roe"
                aria-pressed={metric === 'roe'}
                onClick={() => setMetric('roe')}
                className={`h-8 sm:h-6 px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  metric === 'roe'
                    ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                ROE
              </button>
            </div>
          )}

          <button
            type="button"
            data-testid="capital-return-export-csv-btn"
            onClick={handleExportCsv}
            disabled={!comparison.hasAnyData}
            className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {!comparison.hasAnyData ? (
            <div className="py-12 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Annual ROCE % and ROE % ratio data is not available for the active peer basket.
            </div>
          ) : (
            <div className="p-4">
              {viewMode === 'trend' ? (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendSeries} margin={{ top: 10, right: 20, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis
                        dataKey="periodLabel"
                        tick={{ fontSize: 11, fill: tickFill }}
                        stroke={gridStroke}
                      />
                      <YAxis
                        tickFormatter={(v: number) => `${v}%`}
                        tick={{ fontSize: 11, fill: tickFill }}
                        stroke={gridStroke}
                        width={46}
                      />
                      <Tooltip content={<CapitalReturnTooltip />} />
                      {activeMedian !== null && (
                        <ReferenceLine
                          y={activeMedian}
                          stroke={medianStroke}
                          strokeDasharray="4 4"
                          label={{
                            value: `Med ${activeMedian.toFixed(1)}%`,
                            position: 'insideTopRight',
                            fill: medianStroke,
                            fontSize: 10,
                          }}
                        />
                      )}
                      {comparison.summaries.map((s, idx) => {
                        const isFocal = s.ticker === focalTicker;
                        return (
                          <Line
                            key={s.ticker}
                            type="monotone"
                            dataKey={s.ticker}
                            name={s.ticker}
                            stroke={getPeerColor(idx, isDark)}
                            strokeWidth={isFocal ? 2.5 : 1.75}
                            dot={{ r: isFocal ? 3.5 : 2.5 }}
                            connectNulls
                            isAnimationActive={false}
                          />
                        );
                      })}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={compareSeries} margin={{ top: 10, right: 20, left: 4, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis
                        dataKey="ticker"
                        tick={{ fontSize: 11, fill: tickFill }}
                        stroke={gridStroke}
                      />
                      <YAxis
                        tickFormatter={(v: number) => `${v}%`}
                        tick={{ fontSize: 11, fill: tickFill }}
                        stroke={gridStroke}
                        width={46}
                      />
                      <Tooltip content={<CapitalReturnTooltip />} />
                      <Bar
                        dataKey="ROCE"
                        name="ROCE %"
                        fill={roceBarFill}
                        radius={[3, 3, 0, 0]}
                        maxBarSize={36}
                        isAnimationActive={false}
                        onClick={(barData) => {
                          const ticker = (barData?.payload as { ticker?: string } | undefined)?.ticker;
                          if (ticker) onSelectFocalTicker?.(ticker);
                        }}
                      />
                      <Bar
                        dataKey="ROE"
                        name="ROE %"
                        fill={roeBarFill}
                        radius={[3, 3, 0, 0]}
                        maxBarSize={36}
                        isAnimationActive={false}
                        onClick={(barData) => {
                          const ticker = (barData?.payload as { ticker?: string } | undefined)?.ticker;
                          if (ticker) onSelectFocalTicker?.(ticker);
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {comparison.hasAnyData && (
            <CapitalReturnSummaryTable
              summaries={comparison.summaries}
              focalTicker={focalTicker}
              onSelectFocalTicker={onSelectFocalTicker}
            />
          )}
        </>
      )}
    </article>
  );
});
