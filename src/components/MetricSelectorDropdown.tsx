import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Info, Search, X } from 'lucide-react';
import type {
  CustomFormulaMetric,
  MetricDefinition,
  MetricKey,
} from '../types/financial.ts';
import { getMetricDefinition } from '../utils/valuation.ts';
import {
  filterMetricCategories,
  getMetricGuide,
  getNextMetricOptionKey,
  type MetricCategoryGroup,
  type MetricNavDirection,
} from '../utils/metricGuides.ts';

interface MetricSelectorDropdownProps {
  id: string;
  paneNumber: number;
  value: MetricKey;
  availableCategories: MetricCategoryGroup[];
  customMetrics?: CustomFormulaMetric[];
  onChange: (metric: MetricKey) => void;
}

interface FloatingBoxCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

interface PopupCoords {
  top: number;
  left: number;
  width: number;
  side: 'right' | 'left' | 'bottom';
}

const DROPDOWN_WIDTH = 340;
const GUIDE_POPUP_WIDTH = 310;
const VIEWPORT_MARGIN = 10;
const GAP = 8;

function GuideCardContent({
  title,
  category,
  metricKey,
  customMetrics = [],
}: {
  title: string;
  category: string;
  metricKey: MetricKey;
  customMetrics?: CustomFormulaMetric[];
}) {
  const guide = getMetricGuide(metricKey, customMetrics);

  return (
    <div className="space-y-2.5 text-left">
      <div className="pb-1.5 border-b border-slate-100 dark:border-slate-800">
        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
          {title}
        </div>
        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500 mt-0.5">
          {category}
        </div>
      </div>

      <div className="space-y-2 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
        <p>
          <span className="font-semibold text-slate-900 dark:text-slate-100">What: </span>
          {guide.what}
        </p>
        <p>
          <span className="font-semibold text-slate-900 dark:text-slate-100">Peer check: </span>
          {guide.peerCheck}
        </p>
        <p>
          <span className="font-semibold text-slate-900 dark:text-slate-100">Direction: </span>
          {guide.direction}
        </p>
      </div>
    </div>
  );
}

export function MetricSelectorDropdown({
  id,
  paneNumber,
  value,
  availableCategories,
  customMetrics = [],
  onChange,
}: MetricSelectorDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedKey, setHighlightedKey] = useState<MetricKey | null>(null);
  const [dropdownCoords, setDropdownCoords] = useState<FloatingBoxCoords | null>(null);
  const [hoverGuideCoords, setHoverGuideCoords] = useState<PopupCoords | null>(null);
  const [isNarrowViewport, setIsNarrowViewport] = useState(false);

  // Selected-metric (i) info button popover state
  const [infoHoverOpen, setInfoHoverOpen] = useState(false);
  const [infoPinnedOpen, setInfoPinnedOpen] = useState(false);
  const [infoCoords, setInfoCoords] = useState<PopupCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const infoBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const infoPopoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Map<MetricKey, HTMLButtonElement>>(new Map());
  const infoCloseTimerRef = useRef<number | null>(null);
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

  // Synchronously resolve an always-valid highlighted key so pressing Enter right after typing never uses a stale option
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

    const rect = triggerEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const narrow = vw < 680;
    setIsNarrowViewport(narrow);

    const width = Math.min(DROPDOWN_WIDTH, vw - VIEWPORT_MARGIN * 2);
    let left = rect.left;
    if (left + width > vw - VIEWPORT_MARGIN) {
      left = Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN);
    }

    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN - 4;
    const spaceAbove = rect.top - VIEWPORT_MARGIN - 4;
    const desiredHeight = narrow ? 430 : 390;

    let top = rect.bottom + 4;
    let maxHeight = Math.min(desiredHeight, Math.max(220, spaceBelow));

    if (spaceBelow < 260 && spaceAbove > spaceBelow) {
      maxHeight = Math.min(desiredHeight, Math.max(220, spaceAbove));
      top = Math.max(VIEWPORT_MARGIN, rect.top - maxHeight - 4);
    }

    setDropdownCoords({ top, left, width, maxHeight });
  }, []);

  const computeHoverGuidePosition = useCallback(
    (optionKey: MetricKey | null) => {
      if (!optionKey || !dropdownCoords) {
        setHoverGuideCoords(null);
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 680) {
        setHoverGuideCoords(null);
        return;
      }

      const popupWidth = Math.min(GUIDE_POPUP_WIDTH, vw - VIEWPORT_MARGIN * 2);
      const rightSpace = vw - (dropdownCoords.left + dropdownCoords.width + GAP) - VIEWPORT_MARGIN;
      const leftSpace = dropdownCoords.left - GAP - VIEWPORT_MARGIN;

      let side: 'right' | 'left' | 'bottom' = 'right';
      let left = dropdownCoords.left + dropdownCoords.width + GAP;

      if (rightSpace >= popupWidth) {
        side = 'right';
        left = dropdownCoords.left + dropdownCoords.width + GAP;
      } else if (leftSpace >= popupWidth) {
        side = 'left';
        left = dropdownCoords.left - popupWidth - GAP;
      } else {
        side = 'bottom';
        left = Math.max(
          VIEWPORT_MARGIN,
          Math.min(dropdownCoords.left, vw - popupWidth - VIEWPORT_MARGIN),
        );
      }

      const optionEl = optionRefs.current.get(optionKey);
      const optionRect = optionEl?.getBoundingClientRect();
      const estimatedPopupHeight = 225;

      let top = optionRect ? optionRect.top - 12 : dropdownCoords.top;
      if (side === 'bottom') {
        top = Math.min(
          vh - estimatedPopupHeight - VIEWPORT_MARGIN,
          dropdownCoords.top + dropdownCoords.maxHeight + GAP,
        );
      } else {
        top = Math.max(
          VIEWPORT_MARGIN,
          Math.min(top, vh - estimatedPopupHeight - VIEWPORT_MARGIN),
        );
      }

      setHoverGuideCoords({ top, left, width: popupWidth, side });
    },
    [dropdownCoords],
  );

  const computeInfoPopoverPosition = useCallback(() => {
    const btn = infoBtnRef.current;
    if (!btn) return;

    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(GUIDE_POPUP_WIDTH, vw - VIEWPORT_MARGIN * 2);
    const estimatedHeight = 230;

    let left = rect.left;
    if (left + width > vw - VIEWPORT_MARGIN) {
      left = Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN);
    }

    let top = rect.bottom + 6;
    if (top + estimatedHeight > vh - VIEWPORT_MARGIN && rect.top - estimatedHeight - 6 > VIEWPORT_MARGIN) {
      top = rect.top - estimatedHeight - 6;
    } else {
      top = Math.max(VIEWPORT_MARGIN, Math.min(top, vh - estimatedHeight - VIEWPORT_MARGIN));
    }

    setInfoCoords({ top, left, width, side: 'bottom' });
  }, []);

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

    const stickyHeaderBuffer = 32; // Keep highlighted option visible beneath sticky category header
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
      setInfoHoverOpen(false);
      setInfoPinnedOpen(false);
      setSearchQuery('');
      interactionModeRef.current = initialDirection ? 'keyboard' : 'mouse';
      if (initialDirection === 'first') {
        setHighlightedKey(availableCategories[0]?.options[0]?.key ?? value);
      } else if (initialDirection === 'last') {
        const lastGroup = availableCategories[availableCategories.length - 1];
        setHighlightedKey(
          lastGroup?.options[lastGroup.options.length - 1]?.key ?? value,
        );
      } else {
        setHighlightedKey(value);
      }
      setIsOpen(true);
    },
    [availableCategories, value],
  );

  const handleSelectOption = useCallback(
    (key: MetricKey) => {
      onChange(key);
      closeDropdown(true);
    },
    [onChange, closeDropdown],
  );

  // Position & focus when dropdown opens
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
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      computeDropdownPosition();
    };
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
    // Intentionally run once per open session; highlight changes handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, computeDropdownPosition, scrollOptionIntoView]);

  // Keep highlighted key synced in state when search narrows options
  useEffect(() => {
    if (!isOpen) return;
    if (effectiveHighlightedKey !== highlightedKey) {
      setHighlightedKey(effectiveHighlightedKey);
    }
  }, [isOpen, effectiveHighlightedKey, highlightedKey]);

  // Update side hover guide card whenever active highlight or dropdown position changes
  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      computeHoverGuidePosition(effectiveHighlightedKey);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, effectiveHighlightedKey, dropdownCoords, searchQuery, computeHoverGuidePosition]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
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

  // Position & close selected-metric (i) info popover
  const isInfoVisible = !isOpen && (infoHoverOpen || infoPinnedOpen);

  useEffect(() => {
    if (!isInfoVisible) return;
    computeInfoPopoverPosition();
    const handleReposition = () => computeInfoPopoverPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isInfoVisible, computeInfoPopoverPosition]);

  useEffect(() => {
    if (!infoPinnedOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (infoBtnRef.current?.contains(target)) return;
      if (infoPopoverRef.current?.contains(target)) return;
      setInfoPinnedOpen(false);
      setInfoHoverOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInfoPinnedOpen(false);
        setInfoHoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [infoPinnedOpen]);

  useEffect(() => {
    return () => {
      if (infoCloseTimerRef.current !== null) {
        window.clearTimeout(infoCloseTimerRef.current);
      }
    };
  }, []);

  const scheduleInfoHoverClose = () => {
    if (infoCloseTimerRef.current !== null) {
      window.clearTimeout(infoCloseTimerRef.current);
    }
    infoCloseTimerRef.current = window.setTimeout(() => {
      setInfoHoverOpen(false);
    }, 110);
  };

  const cancelInfoHoverClose = () => {
    if (infoCloseTimerRef.current !== null) {
      window.clearTimeout(infoCloseTimerRef.current);
      infoCloseTimerRef.current = null;
    }
  };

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

  return (
    <div
      className="inline-flex items-center gap-1"
      onDragStart={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {/* Searchable Grouped Metric Selector Trigger */}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${id}-listbox-options` : undefined}
        aria-label={`Chart ${paneNumber} metric selector: ${selectedOption.label}`}
        data-testid={`pane-metric-trigger-${paneNumber - 1}`}
        onClick={() => (isOpen ? closeDropdown(false) : openDropdown())}
        onKeyDown={handleTriggerKeyDown}
        className={`h-8 pl-2.5 pr-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border rounded-md transition-colors inline-flex items-center justify-between gap-2 cursor-pointer max-w-[240px] sm:max-w-[300px] focus:outline-none focus:ring-2 focus:ring-blue-600 ${
          isOpen
            ? 'border-blue-600 dark:border-blue-500 ring-2 ring-blue-600/20'
            : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/80'
        }`}
      >
        <span className="truncate">{selectedOption.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Selected-Metric Guide Info Button */}
      <button
        ref={infoBtnRef}
        type="button"
        aria-label={`Metric guide for ${selectedOption.label}`}
        aria-expanded={isInfoVisible}
        data-testid={`pane-metric-info-${paneNumber - 1}`}
        title={`View guide for ${selectedOption.label}`}
        onMouseEnter={() => {
          cancelInfoHoverClose();
          if (!isOpen) setInfoHoverOpen(true);
        }}
        onMouseLeave={scheduleInfoHoverClose}
        onFocus={() => {
          cancelInfoHoverClose();
          if (!isOpen) setInfoHoverOpen(true);
        }}
        onBlur={() => {
          if (!infoPinnedOpen) setInfoHoverOpen(false);
        }}
        onClick={() => {
          if (isOpen) closeDropdown(false);
          setInfoPinnedOpen((prev) => !prev);
          setInfoHoverOpen(false);
        }}
        className={`h-8 w-8 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
          isInfoVisible
            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 dark:border-blue-500 text-blue-700 dark:text-blue-300'
            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 hover:border-blue-300 dark:hover:border-blue-600 hover:bg-slate-50 dark:hover:bg-slate-700/80'
        }`}
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {/* Portaled Searchable Dropdown + Side Hover Guide Popup */}
      {isOpen &&
        dropdownCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              ref={menuRef}
              id={`${id}-menu`}
              role="dialog"
              aria-label={`Chart ${paneNumber} metric picker`}
              data-testid={`pane-metric-menu-${paneNumber - 1}`}
              onKeyDown={handleMenuKeyDown}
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
                    aria-expanded={isOpen}
                    aria-controls={`${id}-listbox-options`}
                    aria-activedescendant={
                      effectiveHighlightedKey ? `${id}-opt-${effectiveHighlightedKey}` : undefined
                    }
                    value={searchQuery}
                    onChange={(e) => {
                      const nextQuery = e.target.value;
                      setSearchQuery(nextQuery);
                      const nextGroups = filterMetricCategories(availableCategories, nextQuery);
                      const nextFlat = nextGroups.flatMap((g) => g.options);
                      const nextKey = nextFlat[0]?.key ?? null;
                      setHighlightedKey(nextKey);
                      if (listScrollRef.current) {
                        listScrollRef.current.scrollTop = 0;
                      }
                    }}
                    placeholder="Search metrics or category..."
                    aria-label="Filter chart metrics"
                    data-testid={`pane-metric-search-${paneNumber - 1}`}
                    className="w-full h-7 pl-8 pr-7 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        setSearchQuery('');
                        setHighlightedKey(value);
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear metric search"
                      className="absolute right-1.5 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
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
                      className={groupIdx > 0 ? 'mt-1 pt-1 border-t border-slate-100 dark:border-slate-800' : ''}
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
                                  interactionModeRef.current = 'mouse';
                                  setHighlightedKey(opt.key);
                                }
                              }}
                              onMouseEnter={() => {
                                if (interactionModeRef.current === 'mouse') {
                                  setHighlightedKey(opt.key);
                                }
                              }}
                              onClick={() => handleSelectOption(opt.key)}
                              className={`w-full pl-7 pr-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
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
        )}

      {/* Portaled Selected-Metric Info Icon Popover */}
      {isInfoVisible &&
        infoCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={infoPopoverRef}
            role="dialog"
            aria-label={`Guide for ${selectedOption.label}`}
            data-testid={`pane-selected-guide-popup-${paneNumber - 1}`}
            onMouseEnter={cancelInfoHoverClose}
            onMouseLeave={scheduleInfoHoverClose}
            style={{
              position: 'fixed',
              top: infoCoords.top,
              left: infoCoords.left,
              width: infoCoords.width,
            }}
            className="z-[95] p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl"
          >
            <GuideCardContent
              title={selectedOption.label}
              category={selectedOption.category}
              metricKey={selectedOption.key}
              customMetrics={customMetrics}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
