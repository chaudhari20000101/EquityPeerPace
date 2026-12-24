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
import { ShareholdingPaneHeader } from './ShareholdingPaneHeader.tsx';

interface ShareholdingTrendPaneProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  isDark: boolean;
  onSelectFocalTicker?: (ticker: string) => void;
}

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
      <ShareholdingPaneHeader
        isMinimized={isMinimized}
        viewMode={viewMode}
        category={category}
        hasAnyData={comparison.hasAnyData}
        onToggleMinimized={() => setIsMinimized((v) => !v)}
        onChangeViewMode={setViewMode}
        onChangeCategory={setCategory}
        onExportCsv={handleExportCsv}
      />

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
