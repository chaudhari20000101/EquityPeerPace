import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Download } from 'lucide-react';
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
import { formatMultiple, getPeerColor } from '../utils/formatters.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import {
  computeRelativeValuationSeries,
  generateRelativeRatioCsv,
  RELATIVE_LOOKBACK_OPTIONS,
  RELATIVE_RATIO_METRIC_OPTIONS,
  type RelativeLookback,
  type RelativeRatioMetric,
  type RelativeRatioPoint,
} from '../utils/relativeValuation.ts';
import { useTheme } from '../context/ThemeContext.tsx';

interface RelativeValuationChartProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  reportingLagDays: number;
}

function formatZScore(z: number | null): string {
  if (z === null || !Number.isFinite(z)) return '—';
  return `${z >= 0 ? '+' : ''}${z.toFixed(2)}σ`;
}

function formatPctDelta(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

export function RelativeValuationChart({
  peers,
  focalTicker,
  reportingLagDays,
}: RelativeValuationChartProps) {
  const { isDark } = useTheme();
  const [tickerA, setTickerA] = useState<string>(
    () => (focalTicker && peers.some((p) => p.ticker === focalTicker) ? focalTicker : peers[0]?.ticker ?? ''),
  );
  const [tickerB, setTickerB] = useState<string>(() => {
    const first = focalTicker && peers.some((p) => p.ticker === focalTicker) ? focalTicker : peers[0]?.ticker ?? '';
    return peers.find((p) => p.ticker !== first)?.ticker ?? '';
  });
  const [metric, setMetric] = useState<RelativeRatioMetric>('val_q_pe');
  const [lookback, setLookback] = useState<RelativeLookback>('5y');
  const [csvExported, setCsvExported] = useState(false);

  // Keep selected tickers valid when peer basket changes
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
        : peers.find((p) => p.ticker !== validA)?.ticker ?? '';
    if (validB !== tickerB) setTickerB(validB);
  }, [peers, tickerA, tickerB, focalTicker]);

  const peerA = useMemo(
    () => peers.find((p) => p.ticker === tickerA) ?? peers[0] ?? null,
    [peers, tickerA],
  );
  const peerB = useMemo(
    () => peers.find((p) => p.ticker === tickerB) ?? peers.find((p) => p.ticker !== peerA?.ticker) ?? null,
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
          Plot Stock A&apos;s P/E, EV/EBITDA, P/B, or MCap/Sales divided by Stock B over time with median and ±1σ bands.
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
      {/* Controls Bar */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Stock A selector */}
          <div className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: getPeerColor(Math.max(0, peerAIdx), isDark) }}
              aria-hidden="true"
            />
            <label htmlFor="rel-val-ticker-a" className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              A:
            </label>
            <select
              id="rel-val-ticker-a"
              data-testid="rel-val-ticker-a"
              value={peerA?.ticker ?? ''}
              onChange={(e) => {
                const nextA = e.target.value;
                setTickerA(nextA);
                if (nextA === tickerB && peerA) setTickerB(peerA.ticker);
              }}
              className="h-7 px-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {peers.map((p) => (
                <option key={p.ticker} value={p.ticker}>
                  {p.ticker}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            data-testid="rel-val-swap-btn"
            title="Swap numerator and denominator"
            aria-label="Swap numerator and denominator"
            className="inline-flex items-center justify-center w-7 h-7 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {/* Stock B selector */}
          <div className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: getPeerColor(Math.max(0, peerBIdx), isDark) }}
              aria-hidden="true"
            />
            <label htmlFor="rel-val-ticker-b" className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              B:
            </label>
            <select
              id="rel-val-ticker-b"
              data-testid="rel-val-ticker-b"
              value={peerB?.ticker ?? ''}
              onChange={(e) => {
                const nextB = e.target.value;
                setTickerB(nextB);
                if (nextB === tickerA && peerB) setTickerA(peerB.ticker);
              }}
              className="h-7 px-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {peers.map((p) => (
                <option key={p.ticker} value={p.ticker}>
                  {p.ticker}
                </option>
              ))}
            </select>
          </div>

          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
            |
          </span>

          {/* Metric switcher */}
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
            role="group"
            aria-label="Relative valuation multiple"
          >
            {RELATIVE_RATIO_METRIC_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                data-testid={`rel-val-metric-${opt.value}`}
                onClick={() => setMetric(opt.value)}
                className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  metric === opt.value
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
            role="group"
            aria-label="Lookback period"
          >
            {RELATIVE_LOOKBACK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setLookback(opt.value)}
                className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                  lookback === opt.value
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!result || result.points.length === 0}
            data-testid="export-relative-ratio-csv-btn"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {csvExported ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>CSV</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>CSV</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      {stats && (
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Current ({stats.currentDateLabel})
              </div>
              <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-sm">
                {stats.current.toFixed(2)}x{' '}
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  ({formatMultiple(stats.currentMultipleA, 1)} ÷ {formatMultiple(stats.currentMultipleB, 1)})
                </span>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Median
              </div>
              <div className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                {stats.median.toFixed(2)}x
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                -1σ / +1σ Band
              </div>
              <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {stats.lower1Sd.toFixed(2)}x – {stats.upper1Sd.toFixed(2)}x
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Z-Score
              </div>
              <div className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                {formatZScore(stats.zScore)}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                vs Median
              </div>
              <div
                className={`font-mono tabular-nums font-bold ${
                  stats.pctVsMedian === null
                    ? 'text-slate-500'
                    : stats.pctVsMedian >= 12
                      ? 'text-red-700 dark:text-red-400'
                      : stats.pctVsMedian <= -12
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {formatPctDelta(stats.pctVsMedian)}
              </div>
            </div>
          </div>

          {verdict && (
            <div className={`text-xs font-semibold ${verdict.tone}`}>
              {verdict.label} · {stats.sampleCount}q
            </div>
          )}
        </div>
      )}

      {/* Chart Area */}
      {!result || result.points.length === 0 || !stats ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {result?.unavailableReason ?? 'Insufficient overlapping valuation history for these two stocks.'}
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
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pt = payload[0].payload as RelativeRatioPoint;
                    return (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg px-3 py-2 text-xs">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                          {pt.periodLabel}{' '}
                          <span className="font-mono font-normal text-[10px] text-slate-500">
                            ({pt.dateLabel})
                          </span>
                        </div>
                        <div className="space-y-0.5 font-mono tabular-nums">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-slate-600 dark:text-slate-400">
                              {result.tickerA} {result.metricLabel}:
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {pt.multipleA.toFixed(2)}x
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-slate-600 dark:text-slate-400">
                              {result.tickerB} {result.metricLabel}:
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {pt.multipleB.toFixed(2)}x
                            </span>
                          </div>
                          <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                            <span className="text-blue-700 dark:text-blue-400 font-semibold">
                              Ratio (A ÷ B):
                            </span>
                            <span className="font-bold text-blue-700 dark:text-blue-400">
                              {pt.ratio.toFixed(2)}x
                            </span>
                          </div>
                          {pt.pctVsMedian !== null && (
                            <div className="flex items-center justify-between gap-4 text-[11px]">
                              <span className="text-slate-500">vs Median:</span>
                              <span
                                className={
                                  pt.pctVsMedian >= 0
                                    ? 'text-red-700 dark:text-red-400 font-semibold'
                                    : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                }
                              >
                                {formatPctDelta(pt.pctVsMedian)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />

                {/* Parity line at 1.0x if inside visible domain */}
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
            Values above 1.0x mean <strong className="text-slate-700 dark:text-slate-200">{result.tickerA}</strong> trades at a premium multiple to{' '}
            <strong className="text-slate-700 dark:text-slate-200">{result.tickerB}</strong>. Aligned using quarterly reporting lag (+{reportingLagDays}d).
          </p>
        </div>
      )}
    </div>
  );
}
