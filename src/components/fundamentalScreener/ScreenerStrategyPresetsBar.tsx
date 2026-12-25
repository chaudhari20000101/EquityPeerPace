import { memo } from 'react';
import {
  SCREENER_STRATEGY_PRESETS,
  type ScreenerStrategyPreset,
} from '../../utils/fundamentalScreenerPresets.ts';

interface ScreenerStrategyPresetsBarProps {
  activePresetId: ScreenerStrategyPreset['id'] | null;
  onApplyPreset: (preset: ScreenerStrategyPreset) => void;
}

export const ScreenerStrategyPresetsBar = memo(function ScreenerStrategyPresetsBar({
  activePresetId,
  onApplyPreset,
}: ScreenerStrategyPresetsBarProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label="Strategy screening presets"
    >
      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 pr-0.5">
        Presets:
      </span>
      {SCREENER_STRATEGY_PRESETS.map((preset) => {
        const active = activePresetId === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            aria-pressed={active}
            title={preset.description}
            data-testid={`fund-screener-preset-${preset.id}`}
            onClick={() => onApplyPreset(preset)}
            className={`min-h-[36px] sm:min-h-0 h-9 sm:h-6 px-2.5 text-[11px] font-semibold rounded border whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
              active
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50'
            }`}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );
});
