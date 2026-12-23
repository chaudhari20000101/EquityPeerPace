import { memo, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronRight, Download, Users } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import { getPeerColor } from '../../utils/formatters.ts';
import {
  buildPeerShareholdingTrendSeries,
  computeShareholdingComparison,
  generateShareholdingTrendCsv,
  type ShareholdingCategory,
  type ShareholdingQuarterPoint,
} from '../../utils/shareholdingTrend.ts';
import {
  ShareholdingCompositionTooltip,
  ShareholdingPeerTooltip,
  ShareholdingSummaryTable,
} from './ShareholdingTrendDetails.tsx';

interface ShareholdingTrendPaneProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  isDark: boolean;
  onSelectFocalTicker?: (ticker: string) => void;
}

const CATEGORY_OPTIONS: Array<{ id: ShareholdingCategory; label: string }> = [
  { id: 'promoters', label: 'Promoters' },
  { id: 'fii', label: 'FIIs' },
  { id: 'dii', label: 'DIIs' },
  { id: 'institutional', label: 'FII + DII' },
];

export const ShareholdingTrendPane = memo(function ShareholdingTrendPane({
  peers,
  focalTicker,
  isDark,
  onSelectFocalTicker,
}: ShareholdingTrendPaneProps) {
  const [viewMode, setViewMode] = useState<'trend' | 'composition'>('trend');
  const [category, setCategory] = useState<ShareholdingCategory>('promoters');
  const [isMinimized, setIsMinimized] = useState(false);

  const comparison = useMemo(() => computeShareholdingComparison(peers, 12), [peers]);

  const activeFocalSummary = useMemo(() => {
    const match = comparison.summaries.find((s) => s.ticker === focalTicker && s.hasData);
    return match ?? comparison.summaries.find((s) => s.hasData) ?? null;
  }, [comparison.summaries, focalTicker]);

  const trendSeries = useMemo(
    () => buildPeerShareholdingTrendSeries(comparison.summaries, category, 12),
    [comparison.summaries, category],
  );

  const handleExportCsv = () => {
    if (!comparison.hasAnyData) return;
    const csv = generateShareholdingTrendCsv(comparison.summaries, category);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `equitypeerpace-shareholding-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (peers.length === 0) return null;

  const gridStroke = isDark ? '#1E293B' : '#E2E8F0';
  const tickFill = isDark ? '#94A3B8' : '#64748B';

  return (
    <article
      id="chart-pane-shareholding"
      data-testid="shareholding-trend-pane"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden scroll-mt-28"
    >
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-expanded={!isMinimized}
            aria-label={isMinimized ? 'Expand shareholding pane' : 'Collapse shareholding pane'}
            onClick={() => setIsMinimized((v) => !v)}
            className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {isMinimized ? (
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              Shareholding Pattern · Promoter, FII &amp; DII Trend
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Quarterly Screener.in ownership shifts across the last 12 quarters (YoY in pp)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700"
            role="group"
            aria-label="Shareholding chart mode"
          >
            <button
              type="button"
              data-testid="shareholding-mode-trend"
              aria-pressed={viewMode === 'trend'}
              onClick={() => setViewMode('trend')}
              className={`h-7 sm:h-6 px-2.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                viewMode === 'trend'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Peer Trend
            </button>
            <button
              type="button"
              data-testid="shareholding-mode-composition"
              aria-pressed={viewMode === 'composition'}
              onClick={() => setViewMode('composition')}
              className={`h-7 sm:h-6 px-2.5 text-[11px] font-semibold rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                viewMode === 'composition'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Composition
            </button>
          </div>

          {viewMode === 'trend' && (
            <div
              className="inline-flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700"
              role="group"
              aria-label="Shareholding category"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`shareholding-cat-${opt.id}`}
                  aria-pressed={category === opt.id}
                  onClick={() => setCategory(opt.id)}
                  className={`h-7 sm:h-6 px-2 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    category === opt.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!comparison.hasAnyData}
            data-testid="shareholding-export-csv-btn"
            className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {!isMinimized && (
        <>
          {!comparison.hasAnyData ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No quarterly shareholding data available for the active peer basket yet.
            </div>
          ) : viewMode === 'trend' ? (
            <div className="p-4">
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendSeries} margin={{ top: 10, right: 20, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="periodLabel"
                      tick={{ fontSize: 11, fill: tickFill }}
                      tickLine={false}
                      axisLine={{ stroke: gridStroke }}
                      minTickGap={20}
                    />
                    <YAxis
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fontSize: 11, fill: tickFill }}
                      tickLine={false}
                      axisLine={false}
                      width={46}
                    />
                    <Tooltip
                      content={({ active, payload, label }) => (
                        <ShareholdingPeerTooltip
                          active={active}
                          payload={payload as ReadonlyArray<{ dataKey?: string | number; value?: number | null; color?: string }> | undefined}
                          label={String(label ?? '')}
                          category={category}
                        />
                      )}
                    />
                    {comparison.summaries
                      .filter((s) => s.hasData)
                      .map((s, idx) => {
                        const color = getPeerColor(idx, isDark);
                        const isFocal = s.ticker === focalTicker;
                        return (
                          <Line
                            key={s.ticker}
                            type="monotone"
                            dataKey={s.ticker}
                            name={s.ticker}
                            stroke={color}
                            strokeWidth={isFocal ? 2.6 : 1.75}
                            strokeOpacity={focalTicker && !isFocal ? 0.6 : 1}
                            dot={{ r: isFocal ? 3 : 2, fill: color, strokeWidth: 0 }}
                            activeDot={{ r: 5 }}
                            connectNulls
                            isAnimationActive={false}
                          />
                        );
                      })}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-2">
              {activeFocalSummary && (
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Stacked quarterly ownership for{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {activeFocalSummary.ticker}
                  </strong>{' '}
                  ({activeFocalSummary.companyName}) — click any row below to switch focal stock.
                </div>
              )}
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activeFocalSummary?.quarters ?? []}
                    margin={{ top: 10, right: 20, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="periodLabel"
                      tick={{ fontSize: 11, fill: tickFill }}
                      tickLine={false}
                      axisLine={{ stroke: gridStroke }}
                      minTickGap={16}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fontSize: 11, fill: tickFill }}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                    />
                    <Tooltip
                      content={({ active, payload }) => (
                        <ShareholdingCompositionTooltip
                          active={active}
                          payload={payload as ReadonlyArray<{ payload: ShareholdingQuarterPoint }> | undefined}
                          ticker={activeFocalSummary?.ticker ?? ''}
                        />
                      )}
                    />
                    <Bar dataKey="promoters" stackId="a" fill="#1d4ed8" name="Promoters" isAnimationActive={false} />
                    <Bar dataKey="fii" stackId="a" fill="#0f766e" name="FIIs" isAnimationActive={false} />
                    <Bar dataKey="dii" stackId="a" fill="#7c3aed" name="DIIs" isAnimationActive={false} />
                    <Bar dataKey="govt" stackId="a" fill="#b45309" name="Govt" isAnimationActive={false} />
                    <Bar dataKey="public" stackId="a" fill="#64748b" name="Public" isAnimationActive={false} />
                    <Bar dataKey="others" stackId="a" fill="#94a3b8" name="Others" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {comparison.hasAnyData && (
            <ShareholdingSummaryTable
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
