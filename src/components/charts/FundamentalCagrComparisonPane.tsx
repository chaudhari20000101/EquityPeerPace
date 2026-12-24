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
import { FundamentalCagrTable, FundamentalCagrTooltip } from './FundamentalCagrDetails.tsx';
import { FundamentalCagrHeader } from './FundamentalCagrHeader.tsx';

interface FundamentalCagrComparisonPaneProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  isDark: boolean;
  onSelectFocalTicker?: (ticker: string) => void;
}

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
      <FundamentalCagrHeader
        metric={metric}
        metricLabel={metricLabel}
        sortMode={sortMode}
        isMinimized={isMinimized}
        peerCount={peers.length}
        comparison={comparison}
        bar3yColor={bar3yColor}
        bar5yColor={bar5yColor}
        onToggleMinimized={() => setIsMinimized((v) => !v)}
        onMetricChange={setMetric}
        onSortChange={setSortMode}
        onExportCsv={handleExportCsv}
      />

      {!isMinimized && (
        <>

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
