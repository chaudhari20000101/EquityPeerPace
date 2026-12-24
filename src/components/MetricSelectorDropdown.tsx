import { createPortal } from 'react-dom';
import { ChevronDown, Info } from 'lucide-react';
import type { CustomFormulaMetric, MetricKey } from '../types/financial.ts';
import type { MetricCategoryGroup } from '../utils/metricGuides.ts';
import { useMetricSelectorController } from '../hooks/useMetricSelectorController.ts';
import { GuideCardContent } from './charts/MetricGuideCard.tsx';
import { MetricSelectorMenu } from './charts/MetricSelectorMenu.tsx';

interface MetricSelectorDropdownProps {
  id: string;
  paneNumber: number;
  value: MetricKey;
  availableCategories: MetricCategoryGroup[];
  customMetrics?: CustomFormulaMetric[];
  onChange: (metric: MetricKey) => void;
}

export function MetricSelectorDropdown({
  id,
  paneNumber,
  value,
  availableCategories,
  customMetrics = [],
  onChange,
}: MetricSelectorDropdownProps) {
  const c = useMetricSelectorController({
    value,
    availableCategories,
    customMetrics,
    onChange,
  });

  return (
    <div
      className="inline-flex items-center gap-1"
      onDragStart={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <button
        ref={c.triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={c.isOpen}
        aria-controls={c.isOpen ? `${id}-listbox-options` : undefined}
        aria-label={`Chart ${paneNumber} metric selector: ${c.selectedOption.label}`}
        data-testid={`pane-metric-trigger-${paneNumber - 1}`}
        onClick={() => (c.isOpen ? c.closeDropdown(false) : c.openDropdown())}
        onKeyDown={c.handleTriggerKeyDown}
        className={`h-9 sm:h-8 pl-2.5 pr-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border rounded-md transition-colors inline-flex items-center justify-between gap-2 cursor-pointer max-w-[230px] sm:max-w-[300px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
          c.isOpen
            ? 'border-blue-600 dark:border-blue-500 ring-2 ring-blue-600/20'
            : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/80'
        }`}
      >
        <span className="truncate">{c.selectedOption.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${
            c.isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <button
        ref={c.infoBtnRef}
        type="button"
        aria-label={`Metric guide for ${c.selectedOption.label}`}
        aria-expanded={c.isInfoVisible}
        data-testid={`pane-metric-info-${paneNumber - 1}`}
        title={`View guide for ${c.selectedOption.label}`}
        onMouseEnter={() => {
          c.cancelInfoHoverClose();
          if (!c.isOpen) c.setInfoHoverOpen(true);
        }}
        onMouseLeave={c.scheduleInfoHoverClose}
        onFocus={() => {
          c.cancelInfoHoverClose();
          if (!c.isOpen) c.setInfoHoverOpen(true);
        }}
        onBlur={() => {
          if (!c.infoPinnedOpen) c.setInfoHoverOpen(false);
        }}
        onClick={() => {
          if (c.isOpen) c.closeDropdown(false);
          c.setInfoPinnedOpen((prev) => !prev);
          c.setInfoHoverOpen(false);
        }}
        className={`h-9 w-9 sm:h-8 sm:w-8 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
          c.isInfoVisible
            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 dark:border-blue-500 text-blue-700 dark:text-blue-300'
            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 hover:border-blue-300 dark:hover:border-blue-600 hover:bg-slate-50 dark:hover:bg-slate-700/80'
        }`}
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {c.isOpen && c.dropdownCoords && (
        <MetricSelectorMenu
          id={id}
          paneNumber={paneNumber}
          value={value}
          searchQuery={c.searchQuery}
          availableCategories={availableCategories}
          filteredCategories={c.filteredCategories}
          effectiveHighlightedKey={c.effectiveHighlightedKey}
          highlightedKey={c.highlightedKey}
          activeGuideOption={c.activeGuideOption}
          customMetrics={customMetrics}
          dropdownCoords={c.dropdownCoords}
          hoverGuideCoords={c.hoverGuideCoords}
          isNarrowViewport={c.isNarrowViewport}
          menuRef={c.menuRef}
          listScrollRef={c.listScrollRef}
          searchInputRef={c.searchInputRef}
          optionRefs={c.optionRefs}
          interactionModeRef={c.interactionModeRef}
          onKeyDown={c.handleMenuKeyDown}
          onSearchChange={(nextQuery, nextHighlight) => {
            c.setSearchQuery(nextQuery);
            c.setHighlightedKey(nextHighlight);
          }}
          onClearSearch={() => {
            c.setSearchQuery('');
            c.setHighlightedKey(value);
            c.searchInputRef.current?.focus();
          }}
          onHighlight={(key, mode) => {
            c.interactionModeRef.current = mode;
            c.setHighlightedKey(key);
          }}
          onSelect={c.handleSelectOption}
        />
      )}

      {c.isInfoVisible &&
        c.infoCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={c.infoPopoverRef}
            role="dialog"
            aria-label={`Guide for ${c.selectedOption.label}`}
            data-testid={`pane-selected-guide-popup-${paneNumber - 1}`}
            onMouseEnter={c.cancelInfoHoverClose}
            onMouseLeave={c.scheduleInfoHoverClose}
            style={{
              position: 'fixed',
              top: c.infoCoords.top,
              left: c.infoCoords.left,
              width: c.infoCoords.width,
            }}
            className="z-[95] p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl"
          >
            <GuideCardContent
              title={c.selectedOption.label}
              category={c.selectedOption.category}
              metricKey={c.selectedOption.key}
              customMetrics={customMetrics}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
