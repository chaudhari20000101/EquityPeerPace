import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { CompanyPeerData } from '../types/financial.ts';
import type { TimelineSlot, ZoomWindow } from '../utils/valuation.ts';
import {
  clampZoomWindow,
  panZoomWindow,
  zoomWindowAroundCenter,
} from '../utils/valuation.ts';
import { formatShortDate } from '../utils/formatters.ts';
import { useTheme } from '../context/ThemeContext.tsx';

interface TimelineZoomBarProps {
  timeline: TimelineSlot[];
  zoomWindow: ZoomWindow;
  focalPeer: CompanyPeerData | null;
  onZoomChange: (next: ZoomWindow) => void;
  onResetZoom: () => void;
}

const MIN_ZOOM_SPAN = 12;
type DragMode = 'move' | 'left' | 'right' | null;

export function TimelineZoomBar({
  timeline,
  zoomWindow,
  focalPeer,
  onZoomChange,
  onResetZoom,
}: TimelineZoomBarProps) {
  const { isDark } = useTheme();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    mode: DragMode;
    originClientX: number;
    originWindow: ZoomWindow;
  }>({
    mode: null,
    originClientX: 0,
    originWindow: zoomWindow,
  });

  const [activeDrag, setActiveDrag] = useState<DragMode>(null);

  const total = timeline.length;
  const maxIdx = Math.max(1, total - 1);
  const startPct = (zoomWindow.start / maxIdx) * 100;
  const endPct = (zoomWindow.end / maxIdx) * 100;
  const widthPct = Math.max(2, endPct - startPct);

  const startDate = timeline[zoomWindow.start]?.date ?? '';
  const endDate = timeline[zoomWindow.end]?.date ?? '';
  const visibleWeeks = zoomWindow.end - zoomWindow.start + 1;
  const isFullRange = zoomWindow.start === 0 && zoomWindow.end === total - 1;
  const canPanLeft = zoomWindow.start > 0;
  const canPanRight = zoomWindow.end < total - 1;
  const canZoomIn = zoomWindow.end - zoomWindow.start > MIN_ZOOM_SPAN;
  const canZoomOut = !isFullRange;

  // Detect whether forward guided weekly slots are appended after the latest historical slot
  const lastHistoricalIdx = useMemo(() => {
    for (let i = total - 1; i >= 0; i--) {
      if (!timeline[i].isFuture) return i;
    }
    return total - 1;
  }, [timeline, total]);

  const hasFutureGuidance = total > 1 && lastHistoricalIdx < total - 1;
  const historicalEndPct = (lastHistoricalIdx / maxIdx) * 100;

  // Subtle background overview sparkline of focal peer's price across historical timeline only
  const sparklinePath = useMemo(() => {
    if (!focalPeer || total < 2) return '';
    const priceByDate = new Map(focalPeer.weeklyPrices.map((p) => [p.date, p.close]));
    const pts: { x: number; y: number }[] = [];
    let minVal = Infinity;
    let maxVal = -Infinity;

    for (let i = 0; i < total; i++) {
      if (timeline[i].isFuture) continue;
      const close = priceByDate.get(timeline[i].date);
      if (typeof close === 'number' && Number.isFinite(close)) {
        if (close < minVal) minVal = close;
        if (close > maxVal) maxVal = close;
        pts.push({ x: (i / maxIdx) * 1000, y: close });
      }
    }
    if (pts.length < 2 || maxVal <= minVal) return '';

    return pts
      .map((pt, idx) => {
        const yNorm = 30 - ((pt.y - minVal) / (maxVal - minVal)) * 24;
        return `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${yNorm.toFixed(1)}`;
      })
      .join(' ');
  }, [focalPeer, timeline, total, maxIdx]);

  const startPointerDrag = (mode: DragMode, e: ReactPointerEvent<HTMLElement>) => {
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

    if (state.mode === 'move') {
      onZoomChange(panZoomWindow(state.originWindow, total, deltaIdx));
    } else if (state.mode === 'left') {
      const nextStart = Math.min(
        state.originWindow.end - MIN_ZOOM_SPAN,
        state.originWindow.start + deltaIdx,
      );
      onZoomChange(
        clampZoomWindow(nextStart, state.originWindow.end, total, MIN_ZOOM_SPAN),
      );
    } else if (state.mode === 'right') {
      const nextEnd = Math.max(
        state.originWindow.start + MIN_ZOOM_SPAN,
        state.originWindow.end + deltaIdx,
      );
      onZoomChange(
        clampZoomWindow(state.originWindow.start, nextEnd, total, MIN_ZOOM_SPAN),
      );
    }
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

  const panStep = Math.max(6, Math.round((zoomWindow.end - zoomWindow.start) * 0.25));

  return (
    <div
      data-testid="x-axis-zoom-bar"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-4 py-3 space-y-2.5"
    >
      {/* Top Row: Label, Visible Date Readout & Zoom/Pan Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-200">X-Axis Zoom &amp; Scroll</span>
          <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
            ·
          </span>
          <span
            data-testid="zoom-date-range"
            className="font-mono tabular-nums font-medium text-blue-700 dark:text-blue-400"
          >
            {startDate ? formatShortDate(startDate) : '—'} – {endDate ? formatShortDate(endDate) : '—'}
          </span>
          <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {visibleWeeks} / {total} wks
          </span>
          <span className="hidden lg:inline text-slate-400 dark:text-slate-500">
            (Syncs all charts · Drag handles or Ctrl/Shift+Wheel over charts)
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onZoomChange(panZoomWindow(zoomWindow, total, -panStep))}
            disabled={!canPanLeft}
            aria-label="Scroll timeline left"
            title="Scroll timeline earlier"
            className="inline-flex items-center justify-center h-7 w-7 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() =>
              onZoomChange(zoomWindowAroundCenter(zoomWindow, total, 0.7))
            }
            disabled={!canZoomIn}
            aria-label="Zoom in X-axis"
            title="Zoom in all panes"
            className="inline-flex items-center gap-1 h-7 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Zoom In</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onZoomChange(zoomWindowAroundCenter(zoomWindow, total, 1.4))
            }
            disabled={!canZoomOut}
            aria-label="Zoom out X-axis"
            title="Zoom out all panes"
            className="inline-flex items-center gap-1 h-7 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Zoom Out</span>
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(panZoomWindow(zoomWindow, total, panStep))}
            disabled={!canPanRight}
            aria-label="Scroll timeline right"
            title="Scroll timeline later"
            className="inline-flex items-center justify-center h-7 w-7 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            disabled={isFullRange}
            aria-label="Reset X-axis zoom"
            title="Reset zoom to full range"
            className="inline-flex items-center gap-1 h-7 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap ml-1"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Interactive Navigator / Scrollbar Track */}
      <div
        ref={trackRef}
        role="group"
        aria-label="Shared X-axis zoom and scroll track"
        onPointerDown={handleTrackClick}
        className="relative h-9 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded select-none overflow-hidden touch-none cursor-pointer"
      >
        {/* Subtle Focal Sparkline Overview */}
        {sparklinePath && (
          <svg
            viewBox="0 0 1000 34"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <path
              d={sparklinePath}
              fill="none"
              stroke={isDark ? '#64748B' : '#94A3B8'}
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}

        {/* Subtle Guided Forward Zone Tint & Divider (strictly when real/custom forward guidance exists) */}
        {hasFutureGuidance && (
          <>
            <div
              data-track-bg="true"
              className="absolute top-0 bottom-0 bg-blue-50/70 dark:bg-blue-950/50 pointer-events-none"
              style={{
                left: `${historicalEndPct}%`,
                width: `${Math.max(0, 100 - historicalEndPct)}%`,
              }}
            />
            <div
              className="absolute top-0 bottom-0 border-l border-dashed border-blue-500/70 dark:border-blue-400/70 pointer-events-none"
              style={{ left: `${historicalEndPct}%` }}
              aria-hidden="true"
            />
          </>
        )}

        {/* Left Dimmed Mask */}
        <div
          data-track-bg="true"
          className="absolute top-0 bottom-0 left-0 bg-slate-900/10 dark:bg-slate-950/45"
          style={{ width: `${startPct}%` }}
        />

        {/* Right Dimmed Mask */}
        <div
          data-track-bg="true"
          className="absolute top-0 bottom-0 right-0 bg-slate-900/10 dark:bg-slate-950/45"
          style={{ width: `${Math.max(0, 100 - endPct)}%` }}
        />

        {/* Active Viewport Scrollbar Thumb */}
        <div
          data-testid="x-axis-scroll-thumb"
          onPointerDown={(e) => startPointerDrag('move', e)}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointerDrag}
          onPointerCancel={endPointerDrag}
          className={`absolute top-0 bottom-0 border-y-2 border-blue-600 dark:border-blue-400 bg-blue-600/12 dark:bg-blue-400/15 transition-colors ${
            activeDrag === 'move'
              ? 'cursor-grabbing bg-blue-600/20 dark:bg-blue-400/25'
              : 'cursor-grab hover:bg-blue-600/18 dark:hover:bg-blue-400/20'
          }`}
          style={{
            left: `${startPct}%`,
            width: `${widthPct}%`,
          }}
        >
          {/* Left Zoom Handle */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Zoom window start date"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, zoomWindow.end - MIN_ZOOM_SPAN)}
            aria-valuenow={zoomWindow.start}
            aria-valuetext={startDate}
            onPointerDown={(e) => startPointerDrag('left', e)}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onZoomChange(
                  clampZoomWindow(zoomWindow.start - 4, zoomWindow.end, total, MIN_ZOOM_SPAN),
                );
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                onZoomChange(
                  clampZoomWindow(zoomWindow.start + 4, zoomWindow.end, total, MIN_ZOOM_SPAN),
                );
              }
            }}
            className="absolute top-0 bottom-0 -left-1.5 w-3.5 bg-blue-700 dark:bg-blue-500 hover:bg-blue-800 dark:hover:bg-blue-400 rounded-l flex items-center justify-center cursor-ew-resize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="w-0.5 h-3.5 bg-white/85 rounded-full" aria-hidden="true" />
          </div>

          {/* Right Zoom Handle */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Zoom window end date"
            aria-valuemin={Math.min(maxIdx, zoomWindow.start + MIN_ZOOM_SPAN)}
            aria-valuemax={maxIdx}
            aria-valuenow={zoomWindow.end}
            aria-valuetext={endDate}
            onPointerDown={(e) => startPointerDrag('right', e)}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onZoomChange(
                  clampZoomWindow(zoomWindow.start, zoomWindow.end - 4, total, MIN_ZOOM_SPAN),
                );
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                onZoomChange(
                  clampZoomWindow(zoomWindow.start, zoomWindow.end + 4, total, MIN_ZOOM_SPAN),
                );
              }
            }}
            className="absolute top-0 bottom-0 -right-1.5 w-3.5 bg-blue-700 dark:bg-blue-500 hover:bg-blue-800 dark:hover:bg-blue-400 rounded-r flex items-center justify-center cursor-ew-resize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="w-0.5 h-3.5 bg-white/85 rounded-full" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Track Axis Boundary Labels */}
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
        <span>{timeline[0]?.date ? formatShortDate(timeline[0].date) : ''}</span>
        {hasFutureGuidance && (
          <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
            Historical ({formatShortDate(timeline[lastHistoricalIdx]?.date ?? '')}) | Guided Forward
          </span>
        )}
        <span>
          {timeline[total - 1]?.date ? formatShortDate(timeline[total - 1].date) : ''}
        </span>
      </div>
    </div>
  );
}
