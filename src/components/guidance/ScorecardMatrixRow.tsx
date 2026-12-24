import type { CrossPeerScorecardRow } from '../../types/financial.ts';
import { formatPercent, getPeerColor } from '../../utils/formatters.ts';
import {
  quarterBoxStyle,
  styleTextClass,
  tierBadgeClass,
  type CORE_METRICS,
} from './scorecardStyles.ts';

interface ScorecardMatrixRowProps {
  row: CrossPeerScorecardRow;
  peerIdx: number;
  isFocal: boolean;
  isDark: boolean;
  visibleMetrics: typeof CORE_METRICS;
  onFocusPeer: (ticker: string) => void;
  onOpenGuidanceTrail: (ticker: string, entryId: string) => void;
}

export function ScorecardMatrixRow({
  row,
  peerIdx,
  isFocal,
  isDark,
  visibleMetrics,
  onFocusPeer,
  onOpenGuidanceTrail,
}: ScorecardMatrixRowProps) {
  const hitCount = row.beatCount + row.inRangeCount;

  let fwdSalesText = '—';
  if (row.latestSalesRange) {
    const { low, mid, high } = row.latestSalesRange;
    fwdSalesText =
      Math.abs(high - low) > 0.05
        ? `${formatPercent(low, 1, true)}–${formatPercent(high, 1, true)}`
        : formatPercent(mid, 1, true);
  }

  const revSymbol =
    row.netRevisionTrend === 'raised'
      ? '↑'
      : row.netRevisionTrend === 'lowered'
        ? '↓'
        : row.netRevisionTrend === 'steady'
          ? '→'
          : '';
  const revColor =
    row.netRevisionTrend === 'raised'
      ? 'text-emerald-700 dark:text-emerald-400'
      : row.netRevisionTrend === 'lowered'
        ? 'text-red-700 dark:text-red-400'
        : 'text-slate-500 dark:text-slate-400';

  return (
    <tr
      data-testid={`scorecard-row-${row.ticker}`}
      className={`transition-colors ${
        isFocal
          ? 'bg-blue-50/50 dark:bg-blue-950/35'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
      }`}
    >
      <td
        className={`py-2.5 pl-4 pr-2.5 whitespace-nowrap ${
          isFocal ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => onFocusPeer(row.ticker)}
          className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 text-left cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span
            className="w-2.5 h-2.5 rounded-xs shrink-0"
            style={{ backgroundColor: getPeerColor(peerIdx, isDark) }}
            aria-hidden="true"
          />
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
            {row.ticker}
          </span>
          <span className="text-slate-500 dark:text-slate-400 truncate max-w-[110px]">
            {row.companyName}
          </span>
        </button>
      </td>

      <td className="py-2.5 px-2 text-center whitespace-nowrap">
        <span
          className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded border ${tierBadgeClass(
            row.reliabilityTier,
          )}`}
        >
          {row.reliabilityTier}
        </span>
      </td>

      <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
        {row.hitRatePct !== null ? (
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {row.hitRatePct}%
            <span className="ml-1 text-[10px] font-normal text-slate-500 dark:text-slate-400">
              ({hitCount}/{row.evaluatedCount})
            </span>
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">—</span>
        )}
      </td>

      <td className="py-2.5 px-2 text-center font-mono tabular-nums whitespace-nowrap">
        {row.evaluatedCount > 0 ? (
          <span>
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              {row.beatCount}
            </span>
            <span className="text-slate-400 mx-0.5">/</span>
            <span className="text-blue-700 dark:text-blue-400 font-semibold">
              {row.inRangeCount}
            </span>
            <span className="text-slate-400 mx-0.5">/</span>
            <span className="text-red-700 dark:text-red-400 font-semibold">
              {row.missedCount}
            </span>
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">—</span>
        )}
      </td>

      <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
        {row.avgDriftPct !== null ? (
          <span
            className={`font-semibold ${
              row.avgDriftPct > 0.5
                ? 'text-emerald-700 dark:text-emerald-400'
                : row.avgDriftPct < -0.5
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {formatPercent(row.avgDriftPct, 1, true)}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">—</span>
        )}
      </td>

      <td className={`py-2.5 px-2 text-left font-semibold whitespace-nowrap ${styleTextClass(row.managementStyle)}`}>
        {row.managementStyle}
      </td>

      {visibleMetrics.map((m) => {
        const cell = row.metricVerdicts[m.key];
        if (!cell || cell.evaluated === 0) {
          return (
            <td
              key={m.key}
              className="py-2.5 px-2 text-center font-mono text-slate-400 dark:text-slate-600 whitespace-nowrap"
            >
              {cell?.latestEntryId ? (
                <button
                  type="button"
                  onClick={() => onOpenGuidanceTrail(row.ticker, cell.latestEntryId!)}
                  title={`View forward ${m.label} guidance (${cell.latestPeriodLabel ?? ''})`}
                  className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 text-[10px] font-sans text-slate-500 dark:text-slate-400 hover:underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Fwd
                </button>
              ) : (
                '—'
              )}
            </td>
          );
        }

        const cellColor =
          cell.missed === 0
            ? cell.latestVerdict === 'beat'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
            : cell.hits === 0
              ? 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';

        return (
          <td key={m.key} className="py-2.5 px-2 text-center whitespace-nowrap">
            <button
              type="button"
              disabled={!cell.latestEntryId}
              onClick={() => {
                if (cell.latestEntryId) {
                  onOpenGuidanceTrail(row.ticker, cell.latestEntryId);
                }
              }}
              title={`${row.ticker} ${m.label}: ${cell.hits}/${cell.evaluated} met or beat (click for trail)`}
              className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 px-1.5 py-0.5 font-mono tabular-nums text-[10.5px] font-semibold rounded border transition-opacity hover:opacity-85 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${cellColor}`}
            >
              {cell.hits}/{cell.evaluated}
            </button>
          </td>
        );
      })}

      <td className="py-2.5 px-2 whitespace-nowrap">
        <div className="inline-flex items-center gap-1">
          {row.quarterVerdicts.map((q) => {
            const st = quarterBoxStyle(q.status);
            return (
              <button
                key={q.quarterLabel}
                type="button"
                onClick={() => {
                  if (q.primaryEntryId) {
                    onOpenGuidanceTrail(row.ticker, q.primaryEntryId);
                  } else {
                    onFocusPeer(row.ticker);
                  }
                }}
                title={`${row.ticker} ${q.quarterLabel}: ${st.label}${
                  q.evaluated > 0 ? ` (${q.hits}/${q.evaluated})` : ''
                }`}
                className={`inline-flex items-center min-h-[36px] sm:min-h-0 px-1.5 py-0.5 rounded border text-[10px] leading-tight font-mono cursor-pointer hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${st.className}`}
              >
                <span className="opacity-75 mr-0.5">{q.shortLabel.split(' ')[0]}</span>
                <span className="font-semibold">{st.shortText}</span>
              </button>
            );
          })}
        </div>
      </td>

      <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
        <span className="text-slate-900 dark:text-slate-100">{fwdSalesText}</span>
        {revSymbol && (
          <span className={`ml-1 font-bold ${revColor}`}>{revSymbol}</span>
        )}
      </td>
    </tr>
  );
}
