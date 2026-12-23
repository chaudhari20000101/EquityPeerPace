interface CorrelationLegendBarProps {
  isDark: boolean;
}

export function CorrelationLegendBar({ isDark }: CorrelationLegendBarProps) {
  return (
    <div
      data-testid="price-correlation-legend"
      className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] text-slate-600 dark:text-slate-400"
    >
      <div className="flex items-center gap-3 flex-1 max-w-md">
        <div className="flex flex-col leading-tight shrink-0">
          <span className="font-mono font-semibold text-rose-700 dark:text-rose-400">-1.0</span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">Inverse</span>
        </div>
        <div className="flex-1 flex flex-col items-center gap-0.5">
          <div
            className="w-full h-2.5 rounded-full border border-slate-200 dark:border-slate-700"
            style={{
              background: isDark
                ? 'linear-gradient(to right, #BE123C 0%, #881337 25%, #1E293B 50%, #065F46 75%, #10B981 100%)'
                : 'linear-gradient(to right, #DC2626 0%, #FCA5A5 25%, #F1F5F9 50%, #86EFAC 75%, #059669 100%)',
            }}
            aria-hidden="true"
          />
          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
            0.0 Uncorrelated
          </span>
        </div>
        <div className="flex flex-col leading-tight text-right shrink-0">
          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">+1.0</span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">Move Together</span>
        </div>
      </div>

      <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
        Click any ticker label or cell to highlight that company
      </span>
    </div>
  );
}
