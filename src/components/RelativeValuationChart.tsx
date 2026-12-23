import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CompanyPeerData } from '../types/financial.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import {
  computeRelativeValuationSeries,
  generateRelativeRatioCsv,
  type RelativeLookback,
  type RelativeRatioMetric,
  type RelativeRatioPoint,
} from '../utils/relativeValuation.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import {
  RelativeValuationKpiStrip,
  RelativeValuationToolbar,
  RelativeValuationTooltip,
} from './relativeValuation/RelativeValuationParts.tsx';

interface RelativeValuationChartProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  reportingLagDays: number;
}

export function RelativeValuationChart({
  peers,
  focalTicker,
  reportingLagDays,
}: RelativeValuationChartProps) {
  const { isDark } = useTheme();
  const [tickerA, setTickerA] = useState<string>(() =>
    focalTicker && peers.some((p) => p.ticker === focalTicker)
      ? focalTicker
      : (peers[0]?.ticker ?? ''),
  );
  const [tickerB, setTickerB] = useState<string>(() => {
    const first =
      focalTicker && peers.some((p) => p.ticker === focalTicker)
        ? focalTicker
        : (peers[0]?.ticker ?? '');
    return peers.find((p) => p.ticker !== first)?.ticker ?? '';
  });
  const [metric, setMetric] = useState<RelativeRatioMetric>('val_q_pe');
  const [lookback, setLookback] = useState<RelativeLookback>('5y');
  const [csvExported, setCsvExported] = useState(false);

  useEffect(() => {
    if (peers.length === 0) return;
    const validA = peers.some((p) => p.ticker === tickerA)
      ? tickerA
      : focalTicker && peers.some((p) => p.ticker === focalTicker)
        ? focalTicker
        : peers[0].ticker;
    if (validA !== tickerA) setTickerA(validA);

    const validB =
      peers.some((p) => p.ticker === tickerB) && tickerB !== validA
        ? tickerB
        : (peers.find((p) => p.ticker !== validA)?.ticker ?? '');
    if (validB !== tickerB) setTickerB(validB);
  }, [peers, tickerA, tickerB, focalTicker]);

  const peerA = useMemo(
    () => peers.find((p) => p.ticker === tickerA) ?? peers[0] ?? null,
    [peers, tickerA],
  );
  const peerB = useMemo(
    () =>
      peers.find((p) => p.ticker === tickerB) ??
      peers.find((p) => p.ticker !== peerA?.ticker) ??
      null,
    [peers, tickerB, peerA],
  );

  const peerAIdx = peerA ? peers.findIndex((p) => p.ticker === peerA.ticker) : 0;
  const peerBIdx = peerB ? peers.findIndex((p) => p.ticker === peerB.ticker) : 1;

  const result = useMemo(() => {
    if (!peerA || !peerB) return null;
    return computeRelativeValuationSeries(peerA, peerB, metric, reportingLagDays, lookback);
  }, [peerA, peerB, metric, reportingLagDays, lookback]);

  const stats = result?.stats ?? null;
  const yDomain = useMemo<[number, number]>(() => {
    if (!result || result.points.length === 0 || !stats) return [0, 2];
    const values = [
      ...result.points.map((p) => p.ratio),
      stats.upper1Sd,
      stats.lower1Sd,
      stats.median,
    ];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(0.08, (max - min) * 0.14);
    return [Math.max(0, Number((min - pad).toFixed(2))), Number((max + pad).toFixed(2))];
  }, [result, stats]);

  const handleSwap = () => {
    if (!peerA || !peerB) return;
    setTickerA(peerB.ticker);
    setTickerB(peerA.ticker);
  };

  const handleExportCsv = () => {
    if (!result || result.points.length === 0) return;
    const csv = generateRelativeRatioCsv(result);
    const shortMetric = metric.replace('val_q_', '');
    triggerCsvDownload(
      csv,
      `equitypeerpace-relative-${shortMetric}-${result.tickerA.toLowerCase()}-vs-${result.tickerB.toLowerCase()}.csv`,
    );
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  };

  if (peers.length < 2) {
    return (
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-8 text-center"
        data-testid="relative-valuation-panel"
      >
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          Add at least 2 peers to compare relative valuation ratios.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Plot Stock A&apos;s P/E, EV/EBITDA, P/B, or MCap/Sales divided by Stock B over time with
          median and ±1σ bands.
        </p>
      </div>
    );
  }

  const verdict =
    stats?.pctVsMedian == null
      ? null
      : stats.pctVsMedian >= 12
        ? {
            label: `${peerA?.ticker} rich vs ${peerB?.ticker}`,
            tone: 'text-red-700 dark:text-red-400',
          }
        : stats.pctVsMedian <= -12
          ? {
              label: `${peerA?.ticker} cheap vs ${peerB?.ticker}`,
              tone: 'text-emerald-700 dark:text-emerald-400',
            }
          : {
              label: 'Near historical median',
              tone: 'text-slate-600 dark:text-slate-300',
            };

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
      data-testid="relative-valuation-panel"
    >
      <RelativeValuationToolbar
        peers={peers}
        peerA={peerA}
        peerB={peerB}
        peerAIdx={peerAIdx}
        peerBIdx={peerBIdx}
        metric={metric}
        lookback={lookback}
        isDark={isDark}
        csvExported={csvExported}
        canExport={Boolean(result && result.points.length > 0)}
        onSelectTickerA={(nextA) => {
          setTickerA(nextA);
          if (nextA === tickerB && peerA) setTickerB(peerA.ticker);
        }}
        onSelectTickerB={(nextB) => {
          setTickerB(nextB);
          if (nextB === tickerA && peerB) setTickerA(peerB.ticker);
        }}
        onSwap={handleSwap}
        onMetricChange={setMetric}
        onLookbackChange={setLookback}
        onExportCsv={handleExportCsv}
      />

      {stats && <RelativeValuationKpiStrip stats={stats} verdict={verdict} />}

      {!result || result.points.length === 0 || !stats ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {result?.unavailableReason ??
            'Insufficient overlapping valuation history for these two stocks.'}
        </div>
      ) : (
        <div className="p-4">
          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.points} margin={{ top: 12, right: 56, left: 4, bottom: 4 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? '#1e293b' : '#e2e8f0'}
                  vertical={false}
                />
                <XAxis
                  dataKey="periodLabel"
                  tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: isDark ? '#334155' : '#cbd5e1' }}
                  minTickGap={24}
                />
                <YAxis
                  domain={yDomain}
                  tickFormatter={(v: number) => `${v.toFixed(2)}x`}
                  tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                  width={56}
                />
                <Tooltip
                  content={({ active, payload }) => (
                    <RelativeValuationTooltip
                      active={active}
                      payload={
                        payload as ReadonlyArray<{ payload: RelativeRatioPoint }> | undefined
                      }
                      tickerA={result.tickerA}
                      tickerB={result.tickerB}
                      metricLabel={result.metricLabel}
                    />
                  )}
                />

                {yDomain[0] <= 1 && yDomain[1] >= 1 && (
                  <ReferenceLine
                    y={1}
                    stroke={isDark ? '#64748b' : '#94a3b8'}
                    strokeDasharray="2 4"
                    label={{
                      value: '1.0x',
                      position: 'right',
                      fill: isDark ? '#94a3b8' : '#64748b',
                      fontSize: 10,
                    }}
                  />
                )}

                <ReferenceLine
                  y={stats.upper1Sd}
                  stroke={isDark ? '#f87171' : '#dc2626'}
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                  label={{
                    value: `+1σ ${stats.upper1Sd.toFixed(2)}`,
                    position: 'right',
                    fill: isDark ? '#fca5a5' : '#b91c1c',
                    fontSize: 10,
                  }}
                />
                <ReferenceLine
                  y={stats.median}
                  stroke={isDark ? '#38bdf8' : '#0284c7'}
                  strokeDasharray="6 3"
                  label={{
                    value: `Med ${stats.median.toFixed(2)}`,
                    position: 'right',
                    fill: isDark ? '#7dd3fc' : '#0369a1',
                    fontSize: 10,
                  }}
                />
                <ReferenceLine
                  y={stats.lower1Sd}
                  stroke={isDark ? '#34d399' : '#059669'}
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                  label={{
                    value: `-1σ ${stats.lower1Sd.toFixed(2)}`,
                    position: 'right',
                    fill: isDark ? '#6ee7b7' : '#047857',
                    fontSize: 10,
                  }}
                />

                <Line
                  type="monotone"
                  dataKey="ratio"
                  name={`${result.tickerA} / ${result.tickerB} ${result.metricLabel}`}
                  stroke={isDark ? '#60a5fa' : '#1d4ed8'}
                  strokeWidth={2.25}
                  dot={{ r: 2.5, fill: isDark ? '#60a5fa' : '#1d4ed8', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
            Values above 1.0x mean{' '}
            <strong className="text-slate-700 dark:text-slate-200">{result.tickerA}</strong> trades
            at a premium multiple to{' '}
            <strong className="text-slate-700 dark:text-slate-200">{result.tickerB}</strong>.
            Aligned using quarterly reporting lag (+{reportingLagDays}d).
          </p>
        </div>
      )}
    </div>
  );
}
