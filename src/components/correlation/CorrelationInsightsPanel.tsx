import {
  formatCorrelationValue,
  getCorrelationCellStyle,
  type CorrelationCellData,
  type CorrelationWindow,
  type PriceCorrelationMatrixResult,
} from '../../utils/priceCorrelationMatrix.ts';

interface CorrelationInsightsPanelProps {
  matrix: PriceCorrelationMatrixResult;
  windowKey: CorrelationWindow;
  hoveredCell: CorrelationCellData | null;
}

export function CorrelationInsightsPanel({
  matrix,
  windowKey,
  hoveredCell,
}: CorrelationInsightsPanelProps) {
  return (
    <div
      className="lg:col-span-4 p-4 flex flex-col justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40"
      data-testid="price-correlation-insights"
    >
      <div className="space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Basket Co-Movement ({windowKey})
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {matrix.strongestPair && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Most Correlated Pair
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-0.5">
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {matrix.strongestPair.tickerA} ↔ {matrix.strongestPair.tickerB}
                </span>
                <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCorrelationValue(matrix.strongestPair.correlation)}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                {matrix.strongestPair.overlapWeeks} overlapping weeks
              </div>
            </div>
          )}

          {matrix.weakestPair && matrix.validPairCount > 1 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Best Diversifier (Least Correlated)
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-0.5">
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {matrix.weakestPair.tickerA} ↔ {matrix.weakestPair.tickerB}
                </span>
                <span
                  className={`font-mono tabular-nums text-sm font-bold ${
                    matrix.weakestPair.correlation < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {formatCorrelationValue(matrix.weakestPair.correlation)}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                {matrix.weakestPair.overlapWeeks} overlapping weeks
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-3 py-2.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Basket Average Correlation
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-0.5">
              <span className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-100">
                {formatCorrelationValue(matrix.avgCorrelation)}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {matrix.validPairCount}/{matrix.totalPairCount} pairs
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Hovered Cell Readout */}
      <div
        className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 min-h-[38px] flex items-center"
        data-testid="d3-correlation-hover-readout"
        aria-live="polite"
      >
        {hoveredCell ? (
          <div className="flex items-center justify-between gap-2 w-full">
            <div className="min-w-0">
              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                {hoveredCell.rowTicker} × {hoveredCell.colTicker}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {getCorrelationCellStyle(hoveredCell.correlation, hoveredCell.isDiagonal).strengthLabel} ·{' '}
                {hoveredCell.overlapWeeks}w
              </div>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 shrink-0">
              {formatCorrelationValue(hoveredCell.correlation, hoveredCell.isDiagonal)}
            </span>
          </div>
        ) : (
          <span>Hover any matrix cell to inspect exact correlation, strength, and shared weeks.</span>
        )}
      </div>
    </div>
  );
}
