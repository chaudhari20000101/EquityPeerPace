import { useCallback, type KeyboardEvent as ReactKeyboardEvent, type MutableRefObject } from 'react';
import type { MetricDefinition, MetricKey } from '../types/financial.ts';
import { getNextMetricOptionKey, type MetricNavDirection } from '../utils/metricGuides.ts';

interface UseMetricSelectorKeyboardParams {
  isOpen: boolean;
  searchQuery: string;
  flatFilteredOptions: MetricDefinition[];
  effectiveHighlightedKey: MetricKey | null;
  interactionModeRef: MutableRefObject<'mouse' | 'keyboard'>;
  setHighlightedKey: (key: MetricKey | null) => void;
  scrollOptionIntoView: (key: MetricKey | null) => void;
  computeHoverGuidePosition: (key: MetricKey | null) => void;
  openDropdown: (initialDirection?: 'first' | 'last') => void;
  closeDropdown: (restoreFocus?: boolean) => void;
  handleSelectOption: (key: MetricKey) => void;
}

export function useMetricSelectorKeyboard({
  isOpen,
  searchQuery,
  flatFilteredOptions,
  effectiveHighlightedKey,
  interactionModeRef,
  setHighlightedKey,
  scrollOptionIntoView,
  computeHoverGuidePosition,
  openDropdown,
  closeDropdown,
  handleSelectOption,
}: UseMetricSelectorKeyboardParams) {
  const navigateHighlighted = useCallback(
    (direction: MetricNavDirection) => {
      const nextKey = getNextMetricOptionKey(
        flatFilteredOptions,
        effectiveHighlightedKey,
        direction,
      );
      if (!nextKey) return;
      interactionModeRef.current = 'keyboard';
      setHighlightedKey(nextKey);
      window.requestAnimationFrame(() => {
        scrollOptionIntoView(nextKey);
        computeHoverGuidePosition(nextKey);
      });
    },
    [
      flatFilteredOptions,
      effectiveHighlightedKey,
      interactionModeRef,
      setHighlightedKey,
      scrollOptionIntoView,
      computeHoverGuidePosition,
    ],
  );

  const handleMenuKeyDown = useCallback(
    (e: ReactKeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeDropdown(true);
        return;
      }
      if (e.key === 'Tab') {
        closeDropdown(false);
        return;
      }
      if (flatFilteredOptions.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        navigateHighlighted('next');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        navigateHighlighted('prev');
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        navigateHighlighted('pageDown');
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        navigateHighlighted('pageUp');
      } else if (e.key === 'Home' && searchQuery.length === 0) {
        e.preventDefault();
        navigateHighlighted('first');
      } else if (e.key === 'End' && searchQuery.length === 0) {
        e.preventDefault();
        navigateHighlighted('last');
      } else if (e.key === 'Enter' && effectiveHighlightedKey) {
        e.preventDefault();
        handleSelectOption(effectiveHighlightedKey);
      }
    },
    [
      closeDropdown,
      flatFilteredOptions.length,
      navigateHighlighted,
      searchQuery.length,
      effectiveHighlightedKey,
      handleSelectOption,
    ],
  );

  const handleTriggerKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (isOpen) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        openDropdown();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        openDropdown('last');
      }
    },
    [isOpen, openDropdown],
  );

  return { handleMenuKeyDown, handleTriggerKeyDown };
}
