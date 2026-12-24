import { useEffect, useRef, useState } from 'react';
import { Bookmark, ChevronDown, Trash2 } from 'lucide-react';
import type { SavedChartLayout } from '../../types/financial.ts';
import { BUILT_IN_CHART_LAYOUTS } from '../../utils/chartEnhancements.ts';

interface ChartLayoutsPopoverProps {
  savedLayouts: SavedChartLayout[];
  onApplyLayout: (layout: SavedChartLayout) => void;
  onSaveLayout?: (name: string) => void;
  onDeleteLayout?: (id: string) => void;
}

export function ChartLayoutsPopover({
  savedLayouts,
  onApplyLayout,
  onSaveLayout,
  onDeleteLayout,
}: ChartLayoutsPopoverProps) {
  const [isLayoutsOpen, setIsLayoutsOpen] = useState(false);
  const [newLayoutName, setNewLayoutName] = useState('');
  const layoutsPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isLayoutsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (layoutsPopoverRef.current && !layoutsPopoverRef.current.contains(e.target as Node)) {
        setIsLayoutsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isLayoutsOpen]);

  return (
    <div ref={layoutsPopoverRef} className="relative">
      <button
        type="button"
        data-testid="chart-layouts-menu-btn"
        aria-expanded={isLayoutsOpen}
        onClick={() => setIsLayoutsOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <Bookmark className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
        <span>Layouts</span>
        <ChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
      </button>

      {isLayoutsOpen && (
        <div
          data-testid="chart-layouts-popover"
          className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-[min(20rem,calc(100vw-2rem))] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl z-50 p-3 space-y-3"
        >
          {onSaveLayout && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = newLayoutName.trim();
                if (!trimmed) return;
                onSaveLayout(trimmed);
                setNewLayoutName('');
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                data-testid="save-chart-layout-input"
                value={newLayoutName}
                onChange={(e) => setNewLayoutName(e.target.value)}
                placeholder="Save current panes as..."
                className="flex-1 min-w-0 h-9 sm:h-7 px-2 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
              <button
                type="submit"
                data-testid="save-chart-layout-btn"
                disabled={!newLayoutName.trim()}
                className="h-9 sm:h-7 px-3 sm:px-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-45 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
              >
                Save
              </button>
            </form>
          )}

          {savedLayouts.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Your Saved Layouts
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {savedLayouts.map((layout) => (
                  <div
                    key={layout.id}
                    className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onApplyLayout(layout);
                        setIsLayoutsOpen(false);
                      }}
                      className="flex-1 min-w-0 min-h-[36px] sm:min-h-0 text-left rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {layout.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {layout.metrics.length} panes
                      </div>
                    </button>
                    {onDeleteLayout && (
                      <button
                        type="button"
                        onClick={() => onDeleteLayout(layout.id)}
                        aria-label={`Delete layout ${layout.name}`}
                        className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Institutional Presets
            </div>
            <div className="space-y-1">
              {BUILT_IN_CHART_LAYOUTS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`apply-layout-${preset.id}`}
                  onClick={() => {
                    onApplyLayout(preset);
                    setIsLayoutsOpen(false);
                  }}
                  className="w-full min-h-[36px] sm:min-h-0 text-left px-2 py-1.5 rounded hover:bg-blue-50/70 dark:hover:bg-blue-950/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {preset.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {preset.metrics.length} panes
                    </span>
                  </div>
                  {preset.description && (
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {preset.description}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
