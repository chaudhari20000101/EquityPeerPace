import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type {
  CustomFormulaMetric,
  MetricDefinition,
  MetricKey,
} from '../types/financial.ts';
import { getMetricDefinition } from '../utils/valuation.ts';
import {
  filterMetricCategories,
  getNextMetricOptionKey,
  type MetricCategoryGroup,
  type MetricNavDirection,
} from '../utils/metricGuides.ts';
import {
  calcDropdownCoords,
  calcHoverGuideCoords,
  type FloatingBoxCoords,
  type PopupCoords,
} from '../components/charts/metricSelectorPosition.ts';
import { useMetricInfoPopover } from './useMetricInfoPopover.ts';

interface UseMetricSelectorControllerParams {
  value: MetricKey;
  availableCategories: MetricCategoryGroup[];
  customMetrics: CustomFormulaMetric[];
  onChange: (metric: MetricKey) => void;
}

export function useMetricSelectorController({
  value,
  availableCategories,
  customMetrics,
  onChange,
}: UseMetricSelectorControllerParams) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedKey, setHighlightedKey] = useState<MetricKey | null>(null);
  const [dropdownCoords, setDropdownCoords] = useState<FloatingBoxCoords | null>(null);
  const [hoverGuideCoords, setHoverGuideCoords] = useState<PopupCoords | null>(null);
  const [isNarrowViewport, setIsNarrowViewport] = useState(false);

  const infoPopover = useMetricInfoPopover(isOpen);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Map<MetricKey, HTMLButtonElement>>(new Map());
  const interactionModeRef = useRef<'mouse' | 'keyboard'>('mouse');

  const allAvailableOptions = useMemo(() => {
    const map = new Map<MetricKey, MetricDefinition>();
    for (const group of availableCategories) {
      for (const opt of group.options) {
        map.set(opt.key, opt);
      }
    }
    return map;
  }, [availableCategories]);

  const selectedOption =
    allAvailableOptions.get(value) ?? getMetricDefinition(value, customMetrics);

  const filteredCategories = useMemo(
    () => filterMetricCategories(availableCategories, searchQuery),
    [availableCategories, searchQuery],
  );

  const flatFilteredOptions = useMemo(
    () => filteredCategories.flatMap((g) => g.options),
    [filteredCategories],
  );

  const effectiveHighlightedKey = useMemo<MetricKey | null>(() => {
    if (flatFilteredOptions.length === 0) return null;
    if (highlightedKey && flatFilteredOptions.some((o) => o.key === highlightedKey)) {
      return highlightedKey;
    }
    return flatFilteredOptions[0].key;
  }, [flatFilteredOptions, highlightedKey]);

  const activeGuideOption = useMemo(() => {
    if (!effectiveHighlightedKey) return null;
    return (
      flatFilteredOptions.find((o) => o.key === effectiveHighlightedKey) ??
      allAvailableOptions.get(effectiveHighlightedKey) ??
      null
    );
  }, [effectiveHighlightedKey, flatFilteredOptions, allAvailableOptions]);

  const computeDropdownPosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const { coords, narrow } = calcDropdownCoords(
      triggerEl.getBoundingClientRect(),
      window.innerWidth,
      window.innerHeight,
    );
    setIsNarrowViewport(narrow);
    setDropdownCoords(coords);
  }, []);

  const computeHoverGuidePosition = useCallback(
    (optionKey: MetricKey | null) => {
      if (!optionKey || !dropdownCoords) {
        setHoverGuideCoords(null);
        return;
      }
      const optionRect = optionRefs.current.get(optionKey)?.getBoundingClientRect();
      setHoverGuideCoords(
        calcHoverGuideCoords(dropdownCoords, optionRect, window.innerWidth, window.innerHeight),
      );
    },
    [dropdownCoords],
  );

  const closeDropdown = useCallback((restoreFocus = false) => {
    setIsOpen(false);
    setSearchQuery('');
    setHighlightedKey(null);
    setHoverGuideCoords(null);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const scrollOptionIntoView = useCallback((optionKey: MetricKey | null) => {
    if (!optionKey) return;
    const container = listScrollRef.current;
    const optionEl = optionRefs.current.get(optionKey);
    if (!container || !optionEl) return;

    const stickyHeaderBuffer = 32;
    const containerRect = container.getBoundingClientRect();
    const optionRect = optionEl.getBoundingClientRect();

    if (optionRect.top < containerRect.top + stickyHeaderBuffer) {
      container.scrollTop -= containerRect.top + stickyHeaderBuffer - optionRect.top;
    } else if (optionRect.bottom > containerRect.bottom - 4) {
      container.scrollTop += optionRect.bottom - (containerRect.bottom - 4);
    }
  }, []);

  const openDropdown = useCallback(
    (initialDirection?: 'first' | 'last') => {
      infoPopover.closeInfoPopover();
      setSearchQuery('');
      interactionModeRef.current = initialDirection ? 'keyboard' : 'mouse';
      if (initialDirection === 'first') {
        setHighlightedKey(availableCategories[0]?.options[0]?.key ?? value);
      } else if (initialDirection === 'last') {
        const lastGroup = availableCategories[availableCategories.length - 1];
        setHighlightedKey(lastGroup?.options[lastGroup.options.length - 1]?.key ?? value);
      } else {
        setHighlightedKey(value);
      }
      setIsOpen(true);
    },
    [availableCategories, infoPopover, value],
  );

  const handleSelectOption = useCallback(
    (key: MetricKey) => {
      onChange(key);
      closeDropdown(true);
    },
    [onChange, closeDropdown],
  );

  useEffect(() => {
    if (!isOpen) return;
    computeDropdownPosition();
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      scrollOptionIntoView(effectiveHighlightedKey);
      computeHoverGuidePosition(effectiveHighlightedKey);
    });

    const handleReposition = (e?: Event) => {
      const target = e?.target as Node | null | undefined;
      if (target && menuRef.current?.contains(target)) return;
      computeDropdownPosition();
    };
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, computeDropdownPosition, scrollOptionIntoView]);

  useEffect(() => {
    if (!isOpen) return;
    if (effectiveHighlightedKey !== highlightedKey) {
      setHighlightedKey(effectiveHighlightedKey);
    }
  }, [isOpen, effectiveHighlightedKey, highlightedKey]);

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      computeHoverGuidePosition(effectiveHighlightedKey);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, effectiveHighlightedKey, dropdownCoords, searchQuery, computeHoverGuidePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeDropdown(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDropdown(true);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closeDropdown]);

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
    [flatFilteredOptions, effectiveHighlightedKey, scrollOptionIntoView, computeHoverGuidePosition],
  );

  const handleMenuKeyDown = (e: ReactKeyboardEvent) => {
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
  };

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (isOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      openDropdown();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      openDropdown('last');
    }
  };

  return {
    isOpen,
    searchQuery,
    setSearchQuery,
    highlightedKey,
    setHighlightedKey,
    dropdownCoords,
    hoverGuideCoords,
    isNarrowViewport,
    isInfoVisible: infoPopover.isInfoVisible,
    infoPinnedOpen: infoPopover.infoPinnedOpen,
    setInfoPinnedOpen: infoPopover.setInfoPinnedOpen,
    setInfoHoverOpen: infoPopover.setInfoHoverOpen,
    infoCoords: infoPopover.infoCoords,
    triggerRef,
    infoBtnRef: infoPopover.infoBtnRef,
    menuRef,
    listScrollRef,
    infoPopoverRef: infoPopover.infoPopoverRef,
    searchInputRef,
    optionRefs,
    interactionModeRef,
    selectedOption,
    filteredCategories,
    effectiveHighlightedKey,
    activeGuideOption,
    openDropdown,
    closeDropdown,
    handleSelectOption,
    scheduleInfoHoverClose: infoPopover.scheduleInfoHoverClose,
    cancelInfoHoverClose: infoPopover.cancelInfoHoverClose,
    handleMenuKeyDown,
    handleTriggerKeyDown,
  };
}
