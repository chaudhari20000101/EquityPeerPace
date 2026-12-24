import type {
  KeyboardEvent as ReactKeyboardEvent,
  MutableRefObject,
  RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, Search, X } from 'lucide-react';
import type {
  CustomFormulaMetric,
  MetricDefinition,
  MetricKey,
} from '../../types/financial.ts';
import { filterMetricCategories, type MetricCategoryGroup } from '../../utils/metricGuides.ts';
import { GuideCardContent } from './MetricGuideCard.tsx';
import type { FloatingBoxCoords, PopupCoords } from './metricSelectorPosition.ts';

interface MetricSelectorMenuProps {
  id: string;
  paneNumber: number;
  value: MetricKey;
  searchQuery: string;
  availableCategories: MetricCategoryGroup[];
  filteredCategories: MetricCategoryGroup[];
  effectiveHighlightedKey: MetricKey | null;
  highlightedKey: MetricKey | null;
  activeGuideOption: MetricDefinition | null;
  customMetrics: CustomFormulaMetric[];
  dropdownCoords: FloatingBoxCoords;
  hoverGuideCoords: PopupCoords | null;
  isNarrowViewport: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
  listScrollRef: RefObject<HTMLDivElement | null>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  optionRefs: MutableRefObject<Map<MetricKey, HTMLButtonElement>>;
  interactionModeRef: MutableRefObject<'mouse' | 'keyboard'>;
  onKeyDown: (e: ReactKeyboardEvent) => void;
  onSearchChange: (nextQuery: string, nextHighlight: MetricKey | null) => void;
  onClearSearch: () => void;
  onHighlight: (key: MetricKey, mode: 'mouse' | 'keyboard') => void;
  onSelect: (key: MetricKey) => void;
}

export function MetricSelectorMenu({
  id,
  paneNumber,
  value,
  searchQuery,
  availableCategories,
  filteredCategories,
  effectiveHighlightedKey,
  highlightedKey,
  activeGuideOption,
  customMetrics,
  dropdownCoords,
  hoverGuideCoords,
  isNarrowViewport,
  menuRef,
  listScrollRef,
  searchInputRef,
  optionRefs,
  interactionModeRef,
  onKeyDown,
  onSearchChange,
  onClearSearch,
  onHighlight,
  onSelect,
}: MetricSelectorMenuProps) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div
        ref={menuRef}
        id={`${id}-menu`}
        role="dialog"
        aria-label={`Chart ${paneNumber} metric picker`}
        data-testid={`pane-metric-menu-${paneNumber - 1}`}
        onKeyDown={onKeyDown}
        onWheel={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          top: dropdownCoords.top,
          left: dropdownCoords.left,
          width: dropdownCoords.width,
          maxHeight: dropdownCoords.maxHeight,
        }}
        className="z-[90] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden"
      >
        {/* Quick Search Filter */}
        <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 shrink-0">
          <div className="relative flex items-center">
            <Search
              className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded
              aria-controls={`${id}-listbox-options`}
              aria-activedescendant={
                effectiveHighlightedKey ? `${id}-opt-${effectiveHighlightedKey}` : undefined
              }
              value={searchQuery}
              onChange={(e) => {
                const nextQuery = e.target.value;
                const nextGroups = filterMetricCategories(availableCategories, nextQuery);
                const nextFlat = nextGroups.flatMap((g) => g.options);
                onSearchChange(nextQuery, nextFlat[0]?.key ?? null);
                if (listScrollRef.current) {
                  listScrollRef.current.scrollTop = 0;
                }
              }}
              placeholder="Search metrics or category..."
              aria-label="Filter chart metrics"
              data-testid={`pane-metric-search-${paneNumber - 1}`}
              className="w-full h-9 sm:h-7 pl-8 pr-9 sm:pr-7 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            {searchQuery && (
              <button
                type="button"
                tabIndex={-1}
                onClick={onClearSearch}
                aria-label="Clear metric search"
                className="absolute right-0.5 sm:right-1.5 inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 sm:p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Grouped Metric List */}
        <div
          ref={listScrollRef}
          id={`${id}-listbox-options`}
          role="listbox"
          aria-label={`Chart ${paneNumber} metrics`}
          onMouseMove={() => {
            interactionModeRef.current = 'mouse';
          }}
          className="overflow-y-auto flex-1 py-1"
        >
          {filteredCategories.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No metrics match &ldquo;{searchQuery}&rdquo;
            </div>
          ) : (
            filteredCategories.map(({ category, options }, groupIdx) => (
              <div
                key={category}
                role="group"
                aria-label={category}
                className={
                  groupIdx > 0 ? 'mt-1 pt-1 border-t border-slate-100 dark:border-slate-800' : ''
                }
              >
                <div className="px-3 py-1.5 text-left text-[11px] font-semibold tracking-wide text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 sticky top-0 z-10 select-none">
                  {category}
                </div>
                <div className="py-0.5">
                  {options.map((opt) => {
                    const isSelected = opt.key === value;
                    const isHighlighted = opt.key === effectiveHighlightedKey;
                    return (
                      <button
                        key={opt.key}
                        id={`${id}-opt-${opt.key}`}
                        ref={(el) => {
                          if (el) {
                            optionRefs.current.set(opt.key, el);
                          } else {
                            optionRefs.current.delete(opt.key);
                          }
                        }}
                        type="button"
                        tabIndex={-1}
                        role="option"
                        aria-selected={isSelected}
                        data-highlighted={isHighlighted ? 'true' : 'false'}
                        data-metric-option={opt.key}
                        onMouseMove={() => {
                          if (highlightedKey !== opt.key) {
                            onHighlight(opt.key, 'mouse');
                          }
                        }}
                        onMouseEnter={() => {
                          if (interactionModeRef.current === 'mouse') {
                            onHighlight(opt.key, 'mouse');
                          }
                        }}
                        onClick={() => onSelect(opt.key)}
                        className={`w-full min-h-[36px] sm:min-h-0 pl-7 pr-3 py-2 sm:py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                          isHighlighted
                            ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-blue-200 font-medium'
                            : isSelected
                              ? 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 font-semibold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="flex-1 min-w-0 truncate text-left">{opt.label}</span>
                        <span className="w-3.5 h-3.5 shrink-0 inline-flex items-center justify-center">
                          {isSelected && (
                            <Check
                              className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Compact Keyboard Navigation Hint Bar */}
        {!isNarrowViewport && (
          <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] text-slate-400 dark:text-slate-500 flex items-center justify-between shrink-0 select-none">
            <span>↑↓ Navigate · PgUp/Dn Jump</span>
            <span>↵ Select · Esc Close</span>
          </div>
        )}

        {/* Mobile / Narrow-Viewport Docked Guide Preview */}
        {isNarrowViewport && activeGuideOption && (
          <div
            data-testid="metric-hover-guide-popup"
            className="p-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 shrink-0 max-h-[185px] overflow-y-auto"
          >
            <GuideCardContent
              title={activeGuideOption.label}
              category={activeGuideOption.category}
              metricKey={activeGuideOption.key}
              customMetrics={customMetrics}
            />
          </div>
        )}
      </div>

      {/* Desktop Side Hover Guide Popup */}
      {!isNarrowViewport && activeGuideOption && hoverGuideCoords && (
        <div
          role="tooltip"
          data-testid="metric-hover-guide-popup"
          style={{
            position: 'fixed',
            top: hoverGuideCoords.top,
            left: hoverGuideCoords.left,
            width: hoverGuideCoords.width,
          }}
          className="z-[95] pointer-events-none p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl"
        >
          <GuideCardContent
            title={activeGuideOption.label}
            category={activeGuideOption.category}
            metricKey={activeGuideOption.key}
            customMetrics={customMetrics}
          />
        </div>
      )}
    </>,
    document.body,
  );
}
