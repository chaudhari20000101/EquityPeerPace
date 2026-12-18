import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Download } from 'lucide-react';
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
import type { CompanyPeerData } from '../types/financial.ts';
import { formatCrores, getPeerColor } from '../utils/formatters.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import {
  computePeerCashConversionSeries,
  computePeerCashConversionSummary,
  generateCashWcCsv,
  type PeerCashConversionSummary,
} from '../utils/cashWorkingCapital.ts';
import { useTheme } from '../context/ThemeContext.tsx';

interface CashConversionPanelProps {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}

type SortKey =
  | 'ticker'
  | 'cfoCr'
  | 'capexCr'
  | 'fcfCr'
  | 'cfoToEbitdaPct'
  | 'cfoToPatPct'
  | 'avg3yCfoToPatPct'
  | 'fcfToPatPct'
  | 'debtorDays'
  | 'inventoryDays'
  | 'daysPayable'
  | 'cashConversionCycle'
  | 'workingCapitalDays';

function fmtPct(v: number | null): string {
  return v !== null && Number.isFinite(v) ? `${v.toFixed(0)}%` : '—';
}

function fmtDays(v: number | null): string {
  return v !== null && Number.isFinite(v) ? `${Math.round(v)}d` : '—';
}

function pctTone(v: number | null): string {
  if (v === null) return 'text-slate-400 dark:text-slate-500';
  if (v >= 85) return 'text-emerald-700 dark:text-emerald-400 font-semibold';
  if (v >= 55) return 'text-slate-800 dark:text-slate-200';
  return 'text-amber-700 dark:text-amber-400 font-semibold';
}

export function CashConversionPanel({
  peers,
  focalTicker,
  onFocusPeer,
}: CashConversionPanelProps) {
  const { isDark } = useTheme();
  const [sortKey, setSortKey] = useState<SortKey>('cfoToPatPct');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [csvExported, setCsvExported] = useState(false);

  const summaries = useMemo<PeerCashConversionSummary[]>(
    () => peers.map((p, idx) => computePeerCashConversionSummary(p, idx)),
    [peers],
  );

  const sortedSummaries = useMemo(() => {
    const copy = [...summaries];
    copy.sort((a, b) => {
      if (sortKey === 'ticker') {
        return sortDir === 'asc'
          ? a.ticker.localeCompare(b.ticker)
          : b.ticker.localeCompare(a.ticker);
      }
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return copy;
  }, [summaries, sortKey, sortDir]);

  const activePeer = useMemo(
    () => peers.find((p) => p.ticker === focalTicker) ?? peers[0] ?? null,
    [peers, focalTicker],
  );

  const activeSeries = useMemo(
    () => (activePeer ? computePeerCashConversionSeries(activePeer).slice(-7) : []),
    [activePeer],
  );

  const barComparisonData = useMemo(
    () =>
      summaries
        .filter((s) => !s.isBank && (s.cfoToPatPct !== null || s.fcfToPatPct !== null))
        .map((s) => ({
          ticker: s.ticker,
          cfoToPatPct: s.cfoToPatPct !== null ? Math.max(-100, Math.min(250, s.cfoToPatPct)) : null,
          fcfToPatPct: s.fcfToPatPct !== null ? Math.max(-100, Math.min(250, s.fcfToPatPct)) : null,
        })),
    [summaries],
  );

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'ticker' || key === 'cashConversionCycle' || key === 'workingCapitalDays' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-40" aria-hidden="true" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="w-3 h-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
    ) : (
      <ArrowUp className="w-3 h-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
    );
  };

  const handleExportCsv = () => {
    if (summaries.length === 0) return;
    const csv = generateCashWcCsv(sortedSummaries);
    const slug = peers
      .slice(0, 4)
      .map((p) => p.ticker.toLowerCase())
      .join('-');
    triggerCsvDownload(csv, `equitypeerpace-cash-wc-${slug || 'basket'}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  };

  const bankCount = summaries.filter((s) => s.isBank).length;

  return (
    <div className="space-y-4" data-testid="cash-conversion-panel">
      {/* Peer Comparison Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Cash Conversion &amp; Working Capital Efficiency (Latest FY)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Click any company row to inspect its multi-year CFO, Capex, FCF, and CCC trend below.
              {bankCount > 0 ? ` · ${bankCount} bank/NBFC excluded from WC cycle benchmarks.` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={summaries.length === 0}
            data-testid="export-cash-wc-csv-btn"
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

        <div className="overflow-x-auto screener-scroll">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                {(
                  [
                    ['ticker', 'Company', 'left', 'pl-4 pr-2'],
                    ['cfoCr', 'CFO', 'right', 'px-2'],
                    ['capexCr', 'Capex*', 'right', 'px-2'],
                    ['fcfCr', 'FCF', 'right', 'px-2'],
                    ['cfoToEbitdaPct', 'CFO/EBITDA', 'right', 'px-2 border-l border-slate-200 dark:border-slate-800'],
                    ['cfoToPatPct', 'CFO/PAT', 'right', 'px-2'],
                    ['avg3yCfoToPatPct', '3Y CFO/PAT', 'right', 'px-2'],
                    ['fcfToPatPct', 'FCF/PAT', 'right', 'px-2'],
                    ['debtorDays', 'Debtor', 'right', 'px-2 border-l border-slate-200 dark:border-slate-800'],
                    ['inventoryDays', 'Inventory', 'right', 'px-2'],
                    ['daysPayable', 'Payable', 'right', 'px-2'],
                    ['cashConversionCycle', 'CCC (YoY)', 'right', 'px-2'],
                    ['workingCapitalDays', 'WC Days', 'right', 'pl-2 pr-4'],
                  ] as Array<[SortKey, string, 'left' | 'right', string]>
                ).map(([key, label, align, cls]) => (
                  <th
                    key={key}
                    scope="col"
                    className={`py-2.5 font-semibold whitespace-nowrap ${cls} ${
                      align === 'left' ? 'text-left' : 'text-right'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(key)}
                      className={`inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-slate-100 ${
                        align === 'right' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{label}</span>
                      {renderSortIcon(key)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedSummaries.map((s) => {
                const isSelected = activePeer?.ticker === s.ticker;
                return (
                  <tr
                    key={s.ticker}
                    onClick={() => onFocusPeer(s.ticker)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/50 dark:bg-blue-950/35'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td
                      className={`py-2.5 pl-4 pr-2 whitespace-nowrap ${
                        isSelected ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5' : ''
                      }`}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: getPeerColor(s.peerIndex, isDark) }}
                        />
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {s.ticker}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                        {s.latestPeriodLabel ?? 'N/A'}
                        {s.isBank ? ' · Bank/NBFC' : ''}
                      </div>
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {formatCrores(s.cfoCr, 0)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatCrores(s.capexCr, 0)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        s.fcfCr === null
                          ? 'text-slate-400'
                          : s.fcfCr >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {formatCrores(s.fcfCr, 0)}
                    </td>

                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap border-l border-slate-100 dark:border-slate-800 ${pctTone(
                        s.cfoToEbitdaPct,
                      )}`}
                    >
                      {s.isBank ? '—' : fmtPct(s.cfoToEbitdaPct)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${pctTone(
                        s.cfoToPatPct,
                      )}`}
                    >
                      {fmtPct(s.cfoToPatPct)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${pctTone(
                        s.avg3yCfoToPatPct,
                      )}`}
                    >
                      {fmtPct(s.avg3yCfoToPatPct)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${pctTone(
                        s.fcfToPatPct,
                      )}`}
                    >
                      {s.isBank ? '—' : fmtPct(s.fcfToPatPct)}
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap border-l border-slate-100 dark:border-slate-800">
                      {s.isBank ? '—' : fmtDays(s.debtorDays)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {s.isBank ? '—' : fmtDays(s.inventoryDays)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {s.isBank ? '—' : fmtDays(s.daysPayable)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {s.isBank || s.cashConversionCycle === null ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {Math.round(s.cashConversionCycle)}d
                          </span>
                          {s.cccDeltaYoy !== null && s.cccDeltaYoy !== 0 && (
                            <span
                              className={`ml-1 text-[10px] font-semibold ${
                                s.cccDeltaYoy < 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-700 dark:text-red-400'
                              }`}
                            >
                              {s.cccDeltaYoy > 0 ? `+${Math.round(s.cccDeltaYoy)}` : Math.round(s.cccDeltaYoy)}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums whitespace-nowrap text-slate-800 dark:text-slate-200">
                      {s.isBank ? '—' : fmtDays(s.workingCapitalDays)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-1.5 bg-slate-50/70 dark:bg-slate-800/30 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400">
          *Capex uses reported Cash Flow line if present, otherwise annual change in Fixed Assets + CWIP (floored at 0). Lower CCC delta (green negative) signals improving working capital velocity.
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Peer CFO/PAT vs FCF/PAT Bar Chart */}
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

        {/* Focal Stock Multi-Year Cash & CCC Trend */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {activePeer?.ticker ?? 'Stock'} · Multi-Year Cash Flow &amp; CCC Trend
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Annual CFO, Capex &amp; FCF (₹ Cr, left axis) alongside Cash Conversion Cycle (days, right axis)
              </p>
            </div>
          </div>

          {activeSeries.length === 0 ? (
            <div className="h-[250px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
              No annual cash flow history available for {activePeer?.ticker ?? 'this stock'}.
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
    </div>
  );
}
