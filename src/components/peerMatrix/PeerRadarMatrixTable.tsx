import { memo } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type {
  PeerRadarMatrixRow,
  RadarMatrixPillarWeights,
  RadarMatrixSortKey,
} from '../../utils/peerRadarMatrix.ts';
import { getPeerColor } from '../../utils/formatters.ts';
import {
  RADAR_MATRIX_TABLE_COLUMNS,
  RadarScoreBarCell,
  fmtRadarMult,
  fmtRadarPct,
  fmtRadarPp,
} from './PeerRadarScoreCells.tsx';

interface PeerRadarMatrixTableProps {
  rows: PeerRadarMatrixRow[];
  weightShares: RadarMatrixPillarWeights;
  focalTicker: string | null;
  sortKey: RadarMatrixSortKey;
  sortDir: 'asc' | 'desc';
  isDark: boolean;
  onSort: (key: RadarMatrixSortKey) => void;
  onFocusPeer: (ticker: string) => void;
}

export const PeerRadarMatrixTable = memo(function PeerRadarMatrixTable({
  rows,
  weightShares,
  focalTicker,
  sortKey,
  sortDir,
  isDark,
  onSort,
  onFocusPeer,
}: PeerRadarMatrixTableProps) {
  const renderSortIcon = (key: RadarMatrixSortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-40" aria-hidden="true" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="w-3 h-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
    ) : (
      <ArrowUp className="w-3 h-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
    );
  };

  return (
    <div
      data-testid="radar-matrix-table-card"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
          Side-by-Side Pillar Breakdown Matrix
        </h3>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Weighted composite ({weightShares.valuation}/{weightShares.capital_return}/{weightShares.margin_trend}/{weightShares.guidance}%) · Unrated pillars excluded
        </span>
      </div>

      <div className="overflow-x-auto screener-scroll">
        <table className="w-full text-xs border-collapse">
          <caption className="sr-only">
            Side-by-side peer radar matrix comparing valuation, return on capital, margin trends, and guidance reliability
          </caption>
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              {RADAR_MATRIX_TABLE_COLUMNS.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  title={col.title}
                  aria-sort={
                    sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'
                  }
                  className={`py-2.5 font-semibold whitespace-nowrap ${col.padClass} ${
                    col.align === 'left' ? 'text-left' : 'text-right'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSort(col.key)}
                    className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 cursor-pointer hover:text-slate-900 dark:hover:text-slate-100 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                      col.align === 'right' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <span>{col.label}</span>
                    {renderSortIcon(col.key)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => {
              const isFocal = focalTicker === row.ticker;
              const peerColor = getPeerColor(row.peerIndex, isDark);
              const deltaTone =
                row.opmDeltaYoYPp === null
                  ? 'text-slate-400 dark:text-slate-500'
                  : row.opmDeltaYoYPp > 0.2
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : row.opmDeltaYoYPp < -0.2
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-300';
              const metTotal = row.beatCount + row.inRangeCount;

              return (
                <tr
                  key={row.ticker}
                  data-testid={`radar-matrix-row-${row.ticker}`}
                  className={`transition-colors ${
                    isFocal
                      ? 'bg-blue-50/55 dark:bg-blue-950/35'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-2.5 pl-4 pr-2 align-top whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onFocusPeer(row.ticker)}
                      aria-pressed={isFocal}
                      className="text-left min-h-[36px] sm:min-h-0 flex flex-col justify-center rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: peerColor }}
                          aria-hidden="true"
                        />
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {row.ticker}
                        </span>
                        {isFocal && (
                          <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                            Focal
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                        {row.companyName}
                      </span>
                    </button>
                  </td>

                  <td className="py-2.5 px-2 align-top text-right whitespace-nowrap">
                    <div className="inline-flex flex-col items-end">
                      <RadarScoreBarCell score={row.compositeScore} />
                      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                        {row.ratedPillarCount}/4
                      </span>
                    </div>
                  </td>

                  <td className="py-2.5 px-2 align-top text-right whitespace-nowrap border-l border-slate-100 dark:border-slate-800">
                    <RadarScoreBarCell score={row.valuationScore} />
                  </td>

                  <td className="py-2.5 px-2 align-top text-right font-mono tabular-nums whitespace-nowrap">
                    <div className="text-slate-900 dark:text-slate-100 font-medium">
                      {fmtRadarMult(row.stockPE)} · {fmtRadarMult(row.trailingEvEbitda)}
                    </div>
                    {row.forwardPEMid !== null && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Fwd {fmtRadarMult(row.forwardPEMid)}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-2 align-top text-right whitespace-nowrap border-l border-slate-100 dark:border-slate-800">
                    <RadarScoreBarCell score={row.capitalReturnScore} />
                  </td>

                  <td className="py-2.5 px-2 align-top text-right font-mono tabular-nums whitespace-nowrap">
                    <div className="text-slate-900 dark:text-slate-100 font-medium">
                      {fmtRadarPct(row.rocePct)} / {fmtRadarPct(row.roePct)}
                    </div>
                    {row.roceAvg3y !== null && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        3Y RoCE {fmtRadarPct(row.roceAvg3y)}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-2 align-top text-right whitespace-nowrap border-l border-slate-100 dark:border-slate-800">
                    <RadarScoreBarCell score={row.marginTrendScore} />
                  </td>

                  <td className="py-2.5 px-2 align-top text-right font-mono tabular-nums whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="text-slate-900 dark:text-slate-100 font-medium">
                        {fmtRadarPct(row.ttmOpmPct)}
                      </span>
                      <span className={`font-semibold ${deltaTone}`}>
                        {fmtRadarPp(row.opmDeltaYoYPp)}
                      </span>
                    </div>
                    {row.opmPeriodBasis && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {row.opmPeriodBasis}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-2 align-top text-right whitespace-nowrap border-l border-slate-100 dark:border-slate-800">
                    <RadarScoreBarCell score={row.guidanceScore} fallbackLabel="Unrated" />
                  </td>

                  <td className="py-2.5 pl-2 pr-4 align-top text-right font-mono tabular-nums whitespace-nowrap">
                    {row.evaluatedCount > 0 ? (
                      <>
                        <div className="text-slate-900 dark:text-slate-100 font-medium">
                          {metTotal}/{row.evaluatedCount} met
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {row.managementStyle}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">Unrated</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
});
