import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { panZoomWindow, type ZoomWindow } from '../../utils/valuation.ts';
import { computeNextZoomFromDrag, type ZoomDragMode } from './timelineZoomHelpers.ts';

export function useTimelineZoomDrag(params: {
  total: number;
  maxIdx: number;
  zoomWindow: ZoomWindow;
  onZoomChange: (next: ZoomWindow) => void;
}) {
  const { total, maxIdx, zoomWindow, onZoomChange } = params;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    mode: ZoomDragMode;
    originClientX: number;
    originWindow: ZoomWindow;
  }>({
    mode: null,
    originClientX: 0,
    originWindow: zoomWindow,
  });

  const [activeDrag, setActiveDrag] = useState<ZoomDragMode>(null);

  const startPointerDrag = (mode: ZoomDragMode, e: ReactPointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      mode,
      originClientX: e.clientX,
      originWindow: { ...zoomWindow },
    };
    setActiveDrag(mode);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const state = dragStateRef.current;
    if (!state.mode || !trackRef.current || total <= 1) return;

    const rect = trackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;

    const deltaPx = e.clientX - state.originClientX;
    const deltaIdx = Math.round((deltaPx / rect.width) * maxIdx);
    onZoomChange(
      computeNextZoomFromDrag({
        mode: state.mode,
        originWindow: state.originWindow,
        total,
        deltaIdx,
      }),
    );
  };

  const endPointerDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (dragStateRef.current.mode) {
      dragStateRef.current.mode = null;
      setActiveDrag(null);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleTrackClick = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activeDrag || !trackRef.current || total <= 1) return;
    if (e.target !== trackRef.current && (e.target as HTMLElement).dataset.trackBg !== 'true') {
      return;
    }
    const rect = trackRef.current.getBoundingClientRect();
    const clickRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetCenter = Math.round(clickRatio * maxIdx);
    const halfSpan = Math.floor((zoomWindow.end - zoomWindow.start) / 2);
    const delta = targetCenter - (zoomWindow.start + halfSpan);
    onZoomChange(panZoomWindow(zoomWindow, total, delta));
  };

  return {
    trackRef,
    activeDrag,
    startPointerDrag,
    handlePointerMove,
    endPointerDrag,
    handleTrackClick,
  };
}
