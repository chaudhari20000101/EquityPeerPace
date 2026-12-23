import { useCallback, useState, type WheelEvent as ReactWheelEvent } from 'react';
import {
  DEFAULT_VERTICAL_WINDOW,
  VERTICAL_ZOOM_IN_FACTOR,
  VERTICAL_ZOOM_OUT_FACTOR,
  isDefaultVerticalWindow,
  panVerticalWindow,
  zoomVerticalWindow,
  type VerticalWindow,
} from '../utils/chartVerticalZoom.ts';

export function useChartVerticalZoom() {
  const [collapsedPaneIds, setCollapsedPaneIds] = useState<Set<string>>(() => new Set());
  const [verticalWindowsByPaneId, setVerticalWindowsByPaneId] = useState<
    Record<string, VerticalWindow>
  >({});

  const togglePaneMinimized = useCallback((paneId: string) => {
    setCollapsedPaneIds((prev) => {
      const next = new Set(prev);
      if (next.has(paneId)) next.delete(paneId);
      else next.add(paneId);
      return next;
    });
  }, []);

  const updatePaneVerticalWindow = useCallback(
    (paneId: string, updater: (prev: VerticalWindow) => VerticalWindow) => {
      setVerticalWindowsByPaneId((prevMap) => {
        const current = prevMap[paneId] ?? DEFAULT_VERTICAL_WINDOW;
        const next = updater(current);
        if (isDefaultVerticalWindow(next)) {
          if (!(paneId in prevMap)) return prevMap;
          const nextMap = { ...prevMap };
          delete nextMap[paneId];
          return nextMap;
        }
        return { ...prevMap, [paneId]: next };
      });
    },
    [],
  );

  const resetPaneVerticalWindow = useCallback((paneId: string) => {
    setVerticalWindowsByPaneId((prevMap) => {
      if (!(paneId in prevMap)) return prevMap;
      const nextMap = { ...prevMap };
      delete nextMap[paneId];
      return nextMap;
    });
  }, []);

  const handlePaneWheel = useCallback(
    (paneId: string, e: ReactWheelEvent<HTMLDivElement>) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.shiftKey) {
        const direction = e.deltaY < 0 ? 1 : -1;
        updatePaneVerticalWindow(paneId, (prev) => panVerticalWindow(prev, direction * 0.2));
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const anchorRatio =
        rect.height > 0 ? 1 - (e.clientY - rect.top) / rect.height : 0.5;
      const factor = e.deltaY < 0 ? VERTICAL_ZOOM_IN_FACTOR : VERTICAL_ZOOM_OUT_FACTOR;
      updatePaneVerticalWindow(paneId, (prev) => zoomVerticalWindow(prev, factor, anchorRatio));
    },
    [updatePaneVerticalWindow],
  );

  return {
    collapsedPaneIds,
    verticalWindowsByPaneId,
    togglePaneMinimized,
    updatePaneVerticalWindow,
    resetPaneVerticalWindow,
    handlePaneWheel,
  };
}
