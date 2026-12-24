import { useMemo } from 'react';
import type { CompanyPeerData } from '../types/financial.ts';
import type { TimelineSlot, ZoomWindow } from '../utils/valuation.ts';
import { formatShortDate } from '../utils/formatters.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { TimelineZoomControls } from './charts/TimelineZoomControls.tsx';
import {
  buildFocalSparklinePath,
  computeNextZoomFromHandleKey,
  findLastHistoricalIdx,
  MIN_ZOOM_SPAN,
} from './charts/timelineZoomHelpers.ts';
import { useTimelineZoomDrag } from './charts/useTimelineZoomDrag.ts';

interface TimelineZoomBarProps {
  timeline: TimelineSlot[];
  zoomWindow: ZoomWindow;
  focalPeer: CompanyPeerData | null;
  onZoomChange: (next: ZoomWindow) => void;
  onResetZoom: () => void;
}

export function TimelineZoomBar({
  timeline,
  zoomWindow,
  focalPeer,
  onZoomChange,
  onResetZoom,
}: TimelineZoomBarProps) {
  const { isDark } = useTheme();
  const total = timeline.length;
  const maxIdx = Math.max(1, total - 1);
  const {
    trackRef,
    activeDrag,
    startPointerDrag,
    handlePointerMove,
    endPointerDrag,
    handleTrackClick,
  } = useTimelineZoomDrag({ total, maxIdx, zoomWindow, onZoomChange });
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
  const lastHistoricalIdx = useMemo(() => findLastHistoricalIdx(timeline), [timeline]);

  const hasFutureGuidance = total > 1 && lastHistoricalIdx < total - 1;
  const historicalEndPct = (lastHistoricalIdx / maxIdx) * 100;

  // Subtle background overview sparkline of focal peer's price across historical timeline only
  const sparklinePath = useMemo(
    () => buildFocalSparklinePath(focalPeer, timeline),
    [focalPeer, timeline],
  );

  const panStep = Math.max(6, Math.round((zoomWindow.end - zoomWindow.start) * 0.25));

  return (
    <div
      data-testid="x-axis-zoom-bar"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-4 py-3 space-y-2.5"
    >
      <TimelineZoomControls
        zoomWindow={zoomWindow}
        total={total}
        startDate={startDate}
        endDate={endDate}
        visibleWeeks={visibleWeeks}
        isFullRange={isFullRange}
        canPanLeft={canPanLeft}
        canPanRight={canPanRight}
        canZoomIn={canZoomIn}
        canZoomOut={canZoomOut}
        panStep={panStep}
        onZoomChange={onZoomChange}
        onResetZoom={onResetZoom}
      />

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
              const next = computeNextZoomFromHandleKey({
                side: 'left',
                key: e.key,
                zoomWindow,
                total,
              });
              if (next) {
                e.preventDefault();
                onZoomChange(next);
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
              const next = computeNextZoomFromHandleKey({
                side: 'right',
                key: e.key,
                zoomWindow,
                total,
              });
              if (next) {
                e.preventDefault();
                onZoomChange(next);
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
