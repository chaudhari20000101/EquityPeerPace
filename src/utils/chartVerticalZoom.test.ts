import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VERTICAL_WINDOW,
  MIN_VERTICAL_SPAN,
  VERTICAL_PAN_STEP_RATIO,
  VERTICAL_ZOOM_IN_FACTOR,
  VERTICAL_ZOOM_OUT_FACTOR,
  applyVerticalWindowToDomain,
  clampVerticalWindow,
  computeBaseSharedDomain,
  formatZoomAwareAxisTick,
  getVerticalScrollTopRatio,
  getVerticalZoomLevel,
  isDefaultVerticalWindow,
  panVerticalWindow,
  setVerticalWindowFromScrollTop,
  zoomVerticalWindow,
} from './chartVerticalZoom.ts';
import type { AlignedChartRow } from './valuation.ts';

describe('chartVerticalZoom', () => {
  it('recognizes default window and computes 1x zoom level', () => {
    assert.equal(isDefaultVerticalWindow(undefined), true);
    assert.equal(isDefaultVerticalWindow(DEFAULT_VERTICAL_WINDOW), true);
    assert.equal(getVerticalZoomLevel(DEFAULT_VERTICAL_WINDOW), 1);
    assert.equal(getVerticalScrollTopRatio(DEFAULT_VERTICAL_WINDOW), 0);
  });

  it('zooms in around midpoint and zooms back out cleanly to auto-fit', () => {
    const zoomedOnce = zoomVerticalWindow(DEFAULT_VERTICAL_WINDOW, VERTICAL_ZOOM_IN_FACTOR);
    assert.equal(isDefaultVerticalWindow(zoomedOnce), false);
    assert.ok(Math.abs(zoomedOnce.bottom - 0.15) < 1e-4);
    assert.ok(Math.abs(zoomedOnce.top - 0.85) < 1e-4);
    assert.ok(Math.abs(getVerticalZoomLevel(zoomedOnce) - 1 / 0.7) < 1e-3);

    const zoomedOut = zoomVerticalWindow(zoomedOnce, VERTICAL_ZOOM_OUT_FACTOR);
    assert.equal(isDefaultVerticalWindow(zoomedOut), true);
    assert.deepEqual(zoomedOut, DEFAULT_VERTICAL_WINDOW);
  });

  it('clamps deep zoom to MIN_VERTICAL_SPAN without inverting bounds', () => {
    let win = DEFAULT_VERTICAL_WINDOW;
    for (let i = 0; i < 30; i++) {
      win = zoomVerticalWindow(win, 0.5);
    }
    const span = win.top - win.bottom;
    assert.ok(Math.abs(span - MIN_VERTICAL_SPAN) < 1e-4);
    assert.ok(win.bottom >= 0 && win.top <= 1);
    assert.ok(Math.abs(getVerticalZoomLevel(win) - 20) < 0.01);
  });

  it('pans vertically up and down while preserving span and clamping at [0, 1]', () => {
    const zoomed = { bottom: 0.25, top: 0.75 }; // 2x zoom, span = 0.5
    const pannedUp = panVerticalWindow(zoomed, VERTICAL_PAN_STEP_RATIO); // +0.125
    assert.ok(Math.abs(pannedUp.bottom - 0.375) < 1e-4);
    assert.ok(Math.abs(pannedUp.top - 0.875) < 1e-4);

    // Pan further past top -> clamps neatly to [0.5, 1.0]
    const clampedTop = panVerticalWindow(pannedUp, 2);
    assert.ok(Math.abs(clampedTop.bottom - 0.5) < 1e-4);
    assert.ok(Math.abs(clampedTop.top - 1) < 1e-4);

    // Pan past bottom -> clamps neatly to [0, 0.5]
    const clampedBottom = panVerticalWindow(clampedTop, -5);
    assert.ok(Math.abs(clampedBottom.bottom - 0) < 1e-4);
    assert.ok(Math.abs(clampedBottom.top - 0.5) < 1e-4);
  });

  it('maps scrollbar top ratio symmetrically (0 = top highest values, 1 = bottom lowest values)', () => {
    const zoomed = { bottom: 0.3, top: 0.7 }; // span 0.4, scrollable 0.6
    const atTop = setVerticalWindowFromScrollTop(zoomed, 0);
    assert.ok(Math.abs(atTop.top - 1) < 1e-4);
    assert.ok(Math.abs(atTop.bottom - 0.6) < 1e-4);
    assert.ok(Math.abs(getVerticalScrollTopRatio(atTop) - 0) < 1e-4);

    const atMid = setVerticalWindowFromScrollTop(zoomed, 0.5);
    assert.ok(Math.abs(atMid.top - 0.7) < 1e-4);
    assert.ok(Math.abs(atMid.bottom - 0.3) < 1e-4);
    assert.ok(Math.abs(getVerticalScrollTopRatio(atMid) - 0.5) < 1e-4);

    const atBottom = setVerticalWindowFromScrollTop(zoomed, 1);
    assert.ok(Math.abs(atBottom.bottom - 0) < 1e-4);
    assert.ok(Math.abs(atBottom.top - 0.4) < 1e-4);
    assert.ok(Math.abs(getVerticalScrollTopRatio(atBottom) - 1) < 1e-4);
  });

  it('projects vertical window proportionally onto both shared and multi-Y domains', () => {
    const sharedBase: [number, number] = [100, 500];
    const peerBase: [number, number] = [1000, 5000];
    const win = { bottom: 0.25, top: 0.75 };

    assert.deepEqual(applyVerticalWindowToDomain(sharedBase, DEFAULT_VERTICAL_WINDOW), [100, 500]);
    assert.deepEqual(applyVerticalWindowToDomain(sharedBase, win), [200, 400]);
    assert.deepEqual(applyVerticalWindowToDomain(peerBase, win), [2000, 4000]);
  });

  it('computes shared auto-fit domain including visible tickers and guidance overlays', () => {
    const rows: AlignedChartRow[] = [
      { date: '2025-01-03', timestamp: 1, DMART: 3000, TRENT: 4000 },
      {
        date: '2025-01-10',
        timestamp: 2,
        DMART: 3500,
        TRENT: 5000,
        guidHigh__TRENT: 6000,
        guidLow__TRENT: 2500,
      },
    ];

    const domainNoGuid = computeBaseSharedDomain(rows, ['DMART', 'TRENT']);
    assert.ok(domainNoGuid !== null);
    assert.ok(domainNoGuid[0] < 3000 && domainNoGuid[0] >= 0);
    assert.ok(domainNoGuid[1] > 5000 && domainNoGuid[1] < 5500);

    const domainWithGuid = computeBaseSharedDomain(rows, ['DMART', 'TRENT'], ['TRENT']);
    assert.ok(domainWithGuid !== null);
    assert.ok(domainWithGuid[0] < 2500);
    assert.ok(domainWithGuid[1] > 6000);
  });

  it('clamps inverted or out-of-range inputs safely', () => {
    const fixed = clampVerticalWindow({ bottom: 0.9, top: 0.2 });
    assert.ok(fixed.bottom < fixed.top);
    assert.ok(fixed.bottom >= 0 && fixed.top <= 1);
  });

  it('formats zoom-aware axis ticks with decimals when zoomed into a narrow span', () => {
    assert.equal(formatZoomAwareAxisTick(24.5, 'x', false, 100), '25x');
    assert.equal(formatZoomAwareAxisTick(24.5, 'x', false, 5), '24.5x');
    assert.equal(formatZoomAwareAxisTick(12.34, '%', false, 0.5), '12.34%');
    assert.equal(formatZoomAwareAxisTick(12460, 'Cr', false, 2000), '12.5k');
  });
});
