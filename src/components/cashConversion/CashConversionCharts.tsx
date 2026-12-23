import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PeerCashConversionYearPoint } from '../../utils/cashWorkingCapital.ts';

interface BarComparisonDatum {
  ticker: string;
  cfoToPatPct: number | null;
  fcfToPatPct: number | null;
}

interface CashConversionChartsProps {
  barComparisonData: BarComparisonDatum[];
  activeTicker: string | null;
  activeSeries: PeerCashConversionYearPoint[];
  isDark: boolean;
}

export function CashConversionCharts({
  barComparisonData,
  activeTicker,
  activeSeries,
  isDark,
}: CashConversionChartsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-0.5">
          Cash Conversion Benchmark (%)
        </h4>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
          Latest FY CFO/PAT % vs FCF/PAT % (clamped -100% to +250%)
        </p>
        {barComparisonData.length === 0 ? (
          <div className="h-[240px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
            No non-bank peers with positive PAT &amp; CFO data.
          </div>
        ) : (
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barComparisonData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} vertical={false} />
                <XAxis
                  dataKey="ticker"
                  tick={{ fontSize: 11, fill: isDark ? '#cbd5e1' : '#334155' }}
                  tickLine={false}
                  axisLine={{ stroke: isDark ? '#334155' : '#cbd5e1' }}
                />
                <YAxis
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                />
                <ReferenceLine y={100} stroke={isDark ? '#64748b' : '#94a3b8'} strokeDasharray="3 3" />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    typeof value === 'number' ? `${value.toFixed(1)}%` : '—',
                    String(name),
                  ]}
                  contentStyle={{
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    fontSize: '11px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="cfoToPatPct"
                  name="CFO / PAT %"
                  fill={isDark ? '#38bdf8' : '#0284c7'}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="fcfToPatPct"
                  name="FCF / PAT %"
                  fill={isDark ? '#34d399' : '#059669'}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {activeTicker ?? 'Stock'} · Multi-Year Cash Flow &amp; CCC Trend
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Annual CFO, Capex &amp; FCF (₹ Cr, left axis) alongside Cash Conversion Cycle (days, right axis)
            </p>
          </div>
        </div>

        {activeSeries.length === 0 ? (
          <div className="h-[250px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
            No annual cash flow history available for {activeTicker ?? 'this stock'}.
          </div>
        ) : (
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={activeSeries} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} vertical={false} />
                <XAxis
                  dataKey="periodLabel"
                  tick={{ fontSize: 11, fill: isDark ? '#cbd5e1' : '#334155' }}
                  tickLine={false}
                  axisLine={{ stroke: isDark ? '#334155' : '#cbd5e1' }}
                />
                <YAxis
                  yAxisId="left"
                  tickFormatter={(v: number) => `${Math.round(v)}`}
                  tick={{ fontSize: 10, fill: isDark ? '#94a3b8' : '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tickFormatter={(v: number) => `${Math.round(v)}d`}
                  tick={{ fontSize: 10, fill: isDark ? '#fbbf24' : '#b45309' }}
                  tickLine={false}
                  axisLine={false}
                  width={42}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => {
                    const label = String(name);
                    if (typeof value !== 'number') return ['—', label];
                    return label.includes('CCC')
                      ? [`${value.toFixed(0)} days`, label]
                      : [`₹${Math.round(value).toLocaleString('en-IN')} Cr`, label];
                  }}
                  contentStyle={{
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    fontSize: '11px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  yAxisId="left"
                  dataKey="cfoCr"
                  name="CFO (₹ Cr)"
                  fill={isDark ? '#38bdf8' : '#0284c7'}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  yAxisId="left"
                  dataKey="capexCr"
                  name="Capex (₹ Cr)"
                  fill={isDark ? '#94a3b8' : '#64748b'}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  yAxisId="left"
                  dataKey="fcfCr"
                  name="FCF (₹ Cr)"
                  fill={isDark ? '#34d399' : '#059669'}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cashConversionCycle"
                  name="CCC (Days)"
                  stroke={isDark ? '#fbbf24' : '#d97706'}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
