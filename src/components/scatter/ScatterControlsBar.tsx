import { Check, Download } from 'lucide-react';
import {
  SCATTER_METRIC_DEFS,
  SCATTER_PRESETS,
  type ScatterMetricId,
} from '../../utils/valuationScenarios.ts';

interface ScatterControlsBarProps {
  xMetric: ScatterMetricId;
  yMetric: ScatterMetricId;
  hasPoints: boolean;
  exported: boolean;
  onChangeX: (next: ScatterMetricId) => void;
  onChangeY: (next: ScatterMetricId) => void;
  onApplyPreset: (xMetric: ScatterMetricId, yMetric: ScatterMetricId) => void;
  onExportCsv: () => void;
}

export function ScatterControlsBar({
  xMetric,
  yMetric,
  hasPoints,
  exported,
  onChangeX,
  onChangeY,
  onApplyPreset,
  onExportCsv,
}: ScatterControlsBarProps) {
  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5">
          <label
            htmlFor="scatter-x-select"
            className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            X:
          </label>
          <select
            id="scatter-x-select"
            data-testid="scatter-x-select"
            value={xMetric}
            onChange={(e) => onChangeX(e.target.value as ScatterMetricId)}
            className="h-8 sm:h-7 px-2 text-xs font-medium bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {SCATTER_METRIC_DEFS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label
            htmlFor="scatter-y-select"
            className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            Y:
          </label>
          <select
            id="scatter-y-select"
            data-testid="scatter-y-select"
            value={yMetric}
            onChange={(e) => onChangeY(e.target.value as ScatterMetricId)}
            className="h-8 sm:h-7 px-2 text-xs font-medium bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {SCATTER_METRIC_DEFS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="hidden xl:flex items-center gap-1 pl-2 ml-1 border-l border-slate-200 dark:border-slate-700">
          {SCATTER_PRESETS.map((preset) => {
            const active = preset.xMetric === xMetric && preset.yMetric === yMetric;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onApplyPreset(preset.xMetric, preset.yMetric)}
                className={`h-7 px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onExportCsv}
        disabled={!hasPoints}
        data-testid="export-scatter-csv-btn"
        className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
      >
        {exported ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Exported</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>CSV</span>
          </>
        )}
      </button>
    </div>
  );
}

interface ScatterMobilePresetStripProps {
  xMetric: ScatterMetricId;
  yMetric: ScatterMetricId;
  onApplyPreset: (xMetric: ScatterMetricId, yMetric: ScatterMetricId) => void;
}

export function ScatterMobilePresetStrip({
  xMetric,
  yMetric,
  onApplyPreset,
}: ScatterMobilePresetStripProps) {
  return (
    <div className="flex xl:hidden flex-wrap items-center gap-1.5 mb-3">
      {SCATTER_PRESETS.map((preset) => {
        const active = preset.xMetric === xMetric && preset.yMetric === yMetric;
        return (
          <button
            key={preset.id}
            type="button"
            aria-pressed={active}
            onClick={() => onApplyPreset(preset.xMetric, preset.yMetric)}
            className={`h-8 sm:h-7 px-2.5 sm:px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
              active
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );
}
