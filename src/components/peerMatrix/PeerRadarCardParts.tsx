import type {
  PeerRadarMatrixRow,
  RadarChartAxisDatum,
} from '../../utils/peerRadarMatrix.ts';

export function fmtRadarScore(score: number | null): string {
  return score !== null && Number.isFinite(score) ? `${Math.round(score)}` : '—';
}

export function fmtRadarMultiple(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)}x`;
}

export function fmtRadarPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val.toFixed(1)}%`;
}

export function fmtRadarPp(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1)} pp`;
}

interface CardTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: RadarChartAxisDatum }>;
  row: PeerRadarMatrixRow;
  isSinglePeer: boolean;
  peerColor: string;
  benchmarkColor: string;
}

export function SmallMultipleTooltip({
  active,
  payload,
  row,
  isSinglePeer,
  peerColor,
  benchmarkColor,
}: CardTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const axis = payload[0]?.payload;
  if (!axis) return null;

  const scoreVal = axis[row.ticker];
  const scoreNum = typeof scoreVal === 'number' && Number.isFinite(scoreVal) ? scoreVal : null;
  const benchNum =
    typeof axis.benchmarkScore === 'number' && Number.isFinite(axis.benchmarkScore)
      ? axis.benchmarkScore
      : null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md rounded-md px-2.5 py-2 text-[11px] min-w-[170px]">
      <div className="font-semibold text-slate-900 dark:text-slate-100 pb-1 mb-1 border-b border-slate-100 dark:border-slate-800">
        {axis.label}
      </div>
      <div className="flex items-center justify-between gap-3 font-mono tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-semibold">
          <span
            className="w-2 h-2 rounded-xs shrink-0"
            style={{ backgroundColor: peerColor }}
            aria-hidden="true"
          />
          {row.ticker}
        </span>
        <span className="font-bold text-slate-900 dark:text-slate-100">
          {axis.axisKey === 'guidance' || axis.axisKey === 'guidance_hit'
            ? row.hitRatePct !== null
              ? `${Math.round(row.hitRatePct)}/100`
              : 'Unrated'
            : `${fmtRadarScore(scoreNum)}/100`}
        </span>
      </div>
      {!isSinglePeer && benchNum !== null && (
        <div className="flex items-center justify-between gap-3 font-mono tabular-nums mt-0.5 text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-sans">
            <span
              className="w-2.5 h-0.5 border-t-2 border-dashed shrink-0"
              style={{ borderColor: benchmarkColor }}
              aria-hidden="true"
            />
            Basket Avg
          </span>
          <span>{Math.round(benchNum)}/100</span>
        </div>
      )}
    </div>
  );
}
