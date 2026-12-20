import {
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  MIN_VERTICAL_SPAN,
  VERTICAL_PAN_STEP_RATIO,
  getVerticalScrollTopRatio,
  panVerticalWindow,
  setVerticalWindowFromScrollTop,
  type VerticalWindow,
} from '../../utils/chartVerticalZoom.ts';

interface PaneVerticalScrollbarProps {
  paneIdx: number;
  metricLabel: string;
  window: VerticalWindow;
  onChange: (next: VerticalWindow) => void;
}

export function PaneVerticalScrollbar({
  paneIdx,
  metricLabel,
  window,
  onChange,
}: PaneVerticalScrollbarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ startY: number; startRatio: number } | null>(null);

  const span = Math.max(MIN_VERTICAL_SPAN, window.top - window.bottom);
  const thumbHeightPct = Math.min(90, Math.max(12, span * 100));
  const scrollTopRatio = getVerticalScrollTopRatio(window);
  const thumbTopPct = scrollTopRatio * (100 - thumbHeightPct);

  const applyRatioFromClientY = (clientY: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const thumbPx = (thumbHeightPct / 100) * rect.height;
    const usablePx = Math.max(1, rect.height - thumbPx);
    const ratio = (clientY - rect.top - thumbPx / 2) / usablePx;
    onChange(setVerticalWindowFromScrollTop(window, ratio));
  };

  const handleTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.target as HTMLElement;
    const isThumb = Boolean(target.closest('[data-y-thumb="true"]'));
    if (isThumb) {
      dragStateRef.current = { startY: e.clientY, startRatio: scrollTopRatio };
    } else {
      dragStateRef.current = null;
      applyRatioFromClientY(e.clientY);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleTrackPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const track = trackRef.current;
    if (!track) return;
    if (dragStateRef.current) {
      const rect = track.getBoundingClientRect();
      const thumbPx = (thumbHeightPct / 100) * rect.height;
      const usablePx = Math.max(1, rect.height - thumbPx);
      const deltaRatio = (e.clientY - dragStateRef.current.startY) / usablePx;
      onChange(setVerticalWindowFromScrollTop(window, dragStateRef.current.startRatio + deltaRatio));
    } else {
      applyRatioFromClientY(e.clientY);
    }
  };

  const handleTrackPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current = null;
  };

  const handleRailWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const direction = e.deltaY < 0 ? 1 : -1;
    onChange(panVerticalWindow(window, direction * 0.2));
  };

  const handleRailKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(panVerticalWindow(window, VERTICAL_PAN_STEP_RATIO));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(panVerticalWindow(window, -VERTICAL_PAN_STEP_RATIO));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(setVerticalWindowFromScrollTop(window, 0));
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(setVerticalWindowFromScrollTop(window, 1));
    }
  };

  return (
    <div
      className="flex flex-col items-center justify-center py-4 pr-2.5 pl-0.5 shrink-0"
      title={`Scroll ${metricLabel} Y-axis vertically (drag or wheel over bar)`}
    >
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`Vertical scroll for ${metricLabel} chart`}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((1 - scrollTopRatio) * 100)}
        data-testid={`pane-y-scrollbar-${paneIdx}`}
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={handleTrackPointerUp}
        onPointerCancel={handleTrackPointerUp}
        onWheel={handleRailWheel}
        onKeyDown={handleRailKeyDown}
        className="relative w-3.5 h-full rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 select-none touch-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/40"
      >
        <div
          data-y-thumb="true"
          data-testid={`pane-y-scroll-thumb-${paneIdx}`}
          style={{
            height: `${thumbHeightPct}%`,
            top: `${thumbTopPct}%`,
          }}
          className="absolute inset-x-0.5 rounded-sm bg-blue-700/75 hover:bg-blue-700 dark:bg-blue-400/75 dark:hover:bg-blue-400 transition-colors cursor-grab active:cursor-grabbing flex items-center justify-center"
        >
          <span className="w-1.5 h-0.5 rounded-full bg-white/80 dark:bg-slate-950/70" />
        </div>
      </div>
    </div>
  );
}
