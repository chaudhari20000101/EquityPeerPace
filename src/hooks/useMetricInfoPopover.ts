import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  calcInfoPopoverCoords,
  type PopupCoords,
} from '../components/charts/metricSelectorPosition.ts';

/**
 * Manages hover/pinned info popover positioning, outside-click/Escape dismissal,
 * and close debounce timers for MetricSelectorDropdown.
 */
export function useMetricInfoPopover(isOpen: boolean) {
  const [infoHoverOpen, setInfoHoverOpen] = useState(false);
  const [infoPinnedOpen, setInfoPinnedOpen] = useState(false);
  const [infoCoords, setInfoCoords] = useState<PopupCoords | null>(null);

  const infoBtnRef = useRef<HTMLButtonElement | null>(null);
  const infoPopoverRef = useRef<HTMLDivElement | null>(null);
  const infoCloseTimerRef = useRef<number | null>(null);

  const computeInfoPopoverPosition = useCallback(() => {
    const btn = infoBtnRef.current;
    if (!btn) return;
    setInfoCoords(
      calcInfoPopoverCoords(btn.getBoundingClientRect(), window.innerWidth, window.innerHeight),
    );
  }, []);

  const isInfoVisible = !isOpen && (infoHoverOpen || infoPinnedOpen);

  useEffect(() => {
    if (!isInfoVisible) return;
    computeInfoPopoverPosition();
    window.addEventListener('resize', computeInfoPopoverPosition);
    window.addEventListener('scroll', computeInfoPopoverPosition, true);
    return () => {
      window.removeEventListener('resize', computeInfoPopoverPosition);
      window.removeEventListener('scroll', computeInfoPopoverPosition, true);
    };
  }, [isInfoVisible, computeInfoPopoverPosition]);

  useEffect(() => {
    if (!infoPinnedOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (infoBtnRef.current?.contains(target) || infoPopoverRef.current?.contains(target)) return;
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
      if (infoCloseTimerRef.current !== null) window.clearTimeout(infoCloseTimerRef.current);
    };
  }, []);

  const scheduleInfoHoverClose = useCallback(() => {
    if (infoCloseTimerRef.current !== null) window.clearTimeout(infoCloseTimerRef.current);
    infoCloseTimerRef.current = window.setTimeout(() => setInfoHoverOpen(false), 110);
  }, []);

  const cancelInfoHoverClose = useCallback(() => {
    if (infoCloseTimerRef.current !== null) {
      window.clearTimeout(infoCloseTimerRef.current);
      infoCloseTimerRef.current = null;
    }
  }, []);

  const closeInfoPopover = useCallback(() => {
    setInfoHoverOpen(false);
    setInfoPinnedOpen(false);
  }, []);

  return {
    isInfoVisible,
    infoPinnedOpen,
    setInfoPinnedOpen,
    setInfoHoverOpen,
    infoCoords,
    infoBtnRef: infoBtnRef as RefObject<HTMLButtonElement | null>,
    infoPopoverRef: infoPopoverRef as RefObject<HTMLDivElement | null>,
    scheduleInfoHoverClose,
    cancelInfoHoverClose,
    closeInfoPopover,
  };
}
