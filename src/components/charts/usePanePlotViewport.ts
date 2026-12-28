import { useEffect, useMemo, useRef, useState } from 'react';
import type { AlignedChartRow } from '../../utils/valuation.ts';

export function usePanePlotViewport(params: {
  idx: number;
  data: AlignedChartRow[];
  isStepSeries: boolean;
  hasGuidanceSeries: boolean;
}) {
  const { idx, data, isStepSeries, hasGuidanceSeries } = params;
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [surfaceWidth, setSurfaceWidth] = useState<number>(640);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(
    () => idx < 2 || typeof IntersectionObserver === 'undefined',
  );

  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.round(el.clientWidth / 40) * 40;
      if (next > 0) setSurfaceWidth((prev) => (prev === next ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (idx < 2 || typeof IntersectionObserver === 'undefined') {
      setIsNearViewport(true);
      return;
    }
    const el = surfaceRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsNearViewport(entry.isIntersecting);
      },
      { rootMargin: '360px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [idx]);

  const { tickersWithActualDots, tickersWithGuidMarkers } = useMemo(() => {
    const actual = new Set<string>();
    const guid = new Set<string>();
    if (!isStepSeries && !hasGuidanceSeries) {
      return { tickersWithActualDots: actual, tickersWithGuidMarkers: guid };
    }
    for (const row of data) {
      if (isStepSeries && row.actualDots) {
        for (const ticker of Object.keys(row.actualDots)) {
          if (row.actualDots[ticker]) actual.add(ticker);
        }
      }
      if (hasGuidanceSeries && row.guidMarkers) {
        for (const ticker of Object.keys(row.guidMarkers)) {
          if (row.guidMarkers[ticker]) guid.add(ticker);
        }
      }
    }
    return { tickersWithActualDots: actual, tickersWithGuidMarkers: guid };
  }, [data, isStepSeries, hasGuidanceSeries]);

  return {
    surfaceRef,
    surfaceWidth,
    isNearViewport,
    tickersWithActualDots,
    tickersWithGuidMarkers,
  };
}
