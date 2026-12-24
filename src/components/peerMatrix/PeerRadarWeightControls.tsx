import { useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  DEFAULT_RADAR_PILLAR_WEIGHTS,
  RADAR_MATRIX_PILLARS,
  RADAR_WEIGHT_PRESETS,
  normalizeWeightShares,
  type RadarMatrixPillarKey,
  type RadarMatrixPillarWeights,
} from '../../utils/peerRadarMatrix.ts';

interface PeerRadarWeightControlsProps {
  weights: RadarMatrixPillarWeights;
  onChangeWeights: (next: RadarMatrixPillarWeights) => void;
}

function isSameWeights(a: RadarMatrixPillarWeights, b: RadarMatrixPillarWeights): boolean {
  return (
    a.valuation === b.valuation &&
    a.capital_return === b.capital_return &&
    a.margin_trend === b.margin_trend &&
    a.guidance === b.guidance
  );
}

export function PeerRadarWeightControls({
  weights,
  onChangeWeights,
}: PeerRadarWeightControlsProps) {
  const [showSliders, setShowSliders] = useState(false);
  const shares = normalizeWeightShares(weights);
  const isDefault = isSameWeights(shares, DEFAULT_RADAR_PILLAR_WEIGHTS);

  const handleSliderChange = (key: RadarMatrixPillarKey, val: number) => {
    const safe = Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 0;
    onChangeWeights({ ...weights, [key]: safe });
  };

  return (
    <div
      data-testid="radar-matrix-weights-bar"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-4 py-2.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
            Composite Weights
          </span>
          <span
            data-testid="radar-matrix-weight-summary"
            className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
          >
            Val {shares.valuation}% · RoCE {shares.capital_return}% · Margin {shares.margin_trend}% · Guid {shares.guidance}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {RADAR_WEIGHT_PRESETS.map((preset) => {
            const active = isSameWeights(shares, preset.weights);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChangeWeights({ ...preset.weights })}
                aria-pressed={active}
                title={preset.description}
                data-testid={`radar-weight-preset-${preset.id}`}
                className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                  active
                    ? 'bg-blue-50/80 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 font-semibold'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowSliders((prev) => !prev)}
            aria-expanded={showSliders}
            data-testid="radar-weight-sliders-toggle"
            className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
              showSliders
                ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 font-semibold'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Custom</span>
          </button>

          {!isDefault && (
            <button
              type="button"
              onClick={() => onChangeWeights({ ...DEFAULT_RADAR_PILLAR_WEIGHTS })}
              data-testid="radar-weight-reset-btn"
              title="Reset to equal 25% pillar weights"
              className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {showSliders && (
        <div
          data-testid="radar-weight-sliders-panel"
          className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"
        >
          {RADAR_MATRIX_PILLARS.map((pillar) => (
            <label key={pillar.key} className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {pillar.label}
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {shares[pillar.key]}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={weights[pillar.key]}
                aria-label={`${pillar.label} weight`}
                data-testid={`radar-weight-slider-${pillar.key}`}
                onChange={(e) => handleSliderChange(pillar.key, Number(e.target.value))}
                className="w-full min-h-[36px] sm:min-h-5 accent-blue-600 dark:accent-blue-500 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
